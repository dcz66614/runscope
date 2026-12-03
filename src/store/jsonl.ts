/**
 * P035 RunScope — append-only JSONL store + atomic config I/O (T004).
 *
 * Owner: T004. Consumes ONLY the frozen contracts from T002:
 * `RunScopeEvent` / `RunScopeFinding` / `FORBIDDEN_PERSISTED_FIELDS` /
 * `findForbiddenPersistedFields` (src/core/types.ts) and `DEFAULT_CONFIG` /
 * `createDefaultConfig()` / `isValidConfig()` (src/store/config.ts).
 * This file never changes contract semantics; it only persists records
 * that already satisfy them.
 *
 * Storage layout (PROJECT_BOOK §7.4, §10):
 *   Linux:   $XDG_STATE_HOME/runscope  (else ~/.local/state/runscope)
 *   Windows: %LOCALAPPDATA%\RunScope
 *   <dir>/
 *     events.jsonl    one RunScopeEvent per line, append-only
 *     findings.jsonl  one RunScopeFinding per line, append-only
 *     config.json     atomic-written RunScopeConfig (tmp file + rename)
 *     index.json      REBUILDABLE CACHE ONLY (counts + last sequence).
 *                     Never authoritative: sequence authority is the
 *                     events file itself (max `sequence` over valid lines).
 *                     A missing / corrupt / stale index is rebuilt from
 *                     a scan; `deleteAll()` removes it with the records.
 *
 * Privacy invariants (PROJECT_BOOK §7.1, §10; PLAN §0.1 rule 5):
 * - A record is checked BEFORE any write, twice: (1) top-level keys via
 *   the frozen `findForbiddenPersistedFields`, (2) a serialized-text scan
 *   for any forbidden key (`"command_text":` etc.) anywhere in the JSON,
 *   so a nested forbidden key cannot slip through either. A violation is
 *   an ERROR: the write is refused, never silently stripped.
 * - Corrupt lines (unparseable JSON, or a JSON value that is not a valid
 *   record of the expected schema) are skipped on read and counted; they
 *   never make the whole store unreadable.
 * - `sequence` is assigned by the store, monotonically, under an
 *   in-process append queue, so concurrent `appendEvent` calls on one
 *   store instance cannot produce duplicate or out-of-order sequences.
 *   (Cross-process appends still produce un-interleaved lines via
 *   O_APPEND, but two processes may race the sequence scan — see
 *   KNOWN_LIMITATIONS in the T004 handoff; single-writer-per-dir is the
 *   supported deployment, matching the hook model where one RunScope
 *   instance owns its store directory.)
 * - `index.json` is updated INCREMENTALLY (T012-FIX-01): each store
 *   instance derives the true counts once — via one full `rebuildIndex()`
 *   scan on `init()` or on its first append — and every later append in
 *   that instance only rewrites the small index file with counts + 1.
 *   The per-append cost is therefore O(1) in store size instead of
 *   O(store size). A failed index write never loses an appended record
 *   and invalidates the in-memory cache, so the next append re-derives
 *   the counts from a full scan. External rewrites of the JSONL files
 *   (prune, hand edits) while an instance is alive are outside the
 *   single-writer assumption, exactly as for the cached `lastSequence`.
 * - Seeding from the on-disk `index.json` (T012-FIX-01b): a fresh
 *   instance first tries to adopt the small `index.json` as its seed
 *   (O(1): one small read + strict validation), and only falls back to
 *   a full `rebuildIndex()` scan when the file is missing, unparseable,
 *   or fails validation. This closes the FIX-01 gap where a hook
 *   process that appends exactly once per invocation (Codex: one
 *   `node dist/adapters/codex.js` call per hook) paid one full scan per
 *   invocation. The seed trusts the index exactly as a live instance
 *   trusts its in-memory cache: an external rewrite of the JSONL files
 *   that does NOT update `index.json` is NOT discovered by the seed
 *   (single-writer assumption, same family as the T004 cross-process
 *   race). The one in-repo writer that rewrites the JSONL files,
 *   `pruneStore` (src/store/retention.ts), rebuilds the index right
 *   after a pruning rewrite, so a post-prune seed is true.
 */

import { appendFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { join, posix as posixPath, win32 as win32Path } from 'node:path';
import {
  EVENT_SCHEMA,
  FINDING_SCHEMA,
  FORBIDDEN_PERSISTED_FIELDS,
  findForbiddenPersistedFields,
} from '../core/types.ts';
import type {
  ForbiddenPersistedField,
  RunScopeEvent,
  RunScopeFinding,
} from '../core/types.ts';
import { createDefaultConfig, isValidConfig } from './config.ts';
import type { RunScopeConfig } from './config.ts';
import { detectPlatform } from '../core/path-normalize.ts';
import type { PathPlatform } from '../core/path-normalize.ts';

// ---------------------------------------------------------------------------
// File names (fixed by the §7.4 layout; do not rename without an ADR)
// ---------------------------------------------------------------------------

export const EVENTS_FILENAME = 'events.jsonl' as const;
export const FINDINGS_FILENAME = 'findings.jsonl' as const;
export const CONFIG_FILENAME = 'config.json' as const;
export const INDEX_FILENAME = 'index.json' as const;

export const eventsPath = (dir: string): string => join(dir, EVENTS_FILENAME);
export const findingsPath = (dir: string): string => join(dir, FINDINGS_FILENAME);
export const configPath = (dir: string): string => join(dir, CONFIG_FILENAME);
export const indexPath = (dir: string): string => join(dir, INDEX_FILENAME);

// ---------------------------------------------------------------------------
// Store directory resolution (PROJECT_BOOK §10)
// ---------------------------------------------------------------------------

export interface ResolveStoreDirOptions {
  /** Override for tests; defaults to `process.platform`. */
  platform?: NodeJS.Platform;
  /** Override for tests; defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** Override for tests; defaults to `os.homedir()`. */
  homeDir?: string;
}

/**
 * Platform-default store directory. Linux prefers `$XDG_STATE_HOME`,
 * otherwise `~/.local/state/runscope`; Windows uses
 * `%LOCALAPPDATA%\RunScope`. An empty `XDG_STATE_HOME` is treated as
 * unset. `LOCALAPPDATA` missing on Windows falls back to
 * `~/AppData/Local/RunScope` (still under the user profile, never shared).
 */
export function resolveStoreDir(options: ResolveStoreDirOptions = {}): string {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const home = options.homeDir ?? homedir();
  // Join with the TARGET platform's separator, not the host's: this
  // function must return a correct Windows path even when evaluated on
  // Linux (and vice versa), e.g. in tests.
  if (platform === 'win32') {
    const localAppData = env['LOCALAPPDATA'];
    if (typeof localAppData === 'string' && localAppData.length > 0) {
      return win32Path.join(localAppData, 'RunScope');
    }
    return win32Path.join(home, 'AppData', 'Local', 'RunScope');
  }
  const pathJoin = platform === 'darwin' || platform === 'linux' ? posixPath.join : join;
  const xdg = env['XDG_STATE_HOME'];
  if (typeof xdg === 'string' && xdg.length > 0) {
    return pathJoin(xdg, 'runscope');
  }
  return pathJoin(home, '.local', 'state', 'runscope');
}

/** Create the store directory (and parents) if it does not exist. */
export async function ensureStoreDir(dir: string): Promise<string> {
  await mkdir(dir, { recursive: true });
  return dir;
}

// ---------------------------------------------------------------------------
// Forbidden-field gate (privacy, fail-closed)
// ---------------------------------------------------------------------------

/** Error thrown when a record must not be persisted. Never silent. */
export class ForbiddenFieldError extends Error {
  readonly fields: readonly ForbiddenPersistedField[];
  constructor(fields: readonly ForbiddenPersistedField[]) {
    super(
      `refusing to persist record containing forbidden field(s): ${fields.join(', ')}`,
    );
    this.name = 'ForbiddenFieldError';
    this.fields = fields;
  }
}

/**
 * Scan serialized JSON text for any forbidden key used as an object key,
 * at any nesting depth: `"command_text":`, `"env":`, … A match on a mere
 * *value* substring (e.g. a cwd that happens to contain the word "env")
 * is NOT a match — only the `"field":` key form counts.
 */
export function scanSerializedForForbiddenFields(
  jsonText: string,
): ForbiddenPersistedField[] {
  const found: ForbiddenPersistedField[] = [];
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    const pattern = new RegExp(`"${field}"\\s*:`, 'g');
    if (pattern.test(jsonText)) found.push(field);
  }
  return found;
}

/**
 * Fail-closed privacy gate for one record, run BEFORE any write.
 * Checks top-level keys (frozen helper) and then the serialized form
 * (catches nested forbidden keys). Throws `ForbiddenFieldError`; the
 * caller must not write, strip, or coerce the record.
 */
export function assertNoForbiddenFields(
  record: Readonly<Record<string, unknown>>,
): void {
  const topLevel = findForbiddenPersistedFields(record);
  if (topLevel.length > 0) throw new ForbiddenFieldError(topLevel);
  const serialized = scanSerializedForForbiddenFields(JSON.stringify(record));
  if (serialized.length > 0) throw new ForbiddenFieldError(serialized);
}

// ---------------------------------------------------------------------------
// Atomic file write (tmp file in the same directory + rename)
// ---------------------------------------------------------------------------

/**
 * Split an atomic-write target into its directory and basename using
 * the `node:path` flavour that matches the path's own separators
 * (T013 F-01). The old hand-rolled `lastIndexOf('/')` computed a
 * wrong directory and tmp name for any Windows (`\`-separated)
 * target: `C:\…\config.json` gave dir `'.'` and a tmp name
 * containing backslashes and a colon. A path containing a backslash
 * or a drive letter is Windows-style; anything else is POSIX.
 * Exported for unit tests.
 */
export function splitAtomicTarget(targetPath: string): {
  dir: string;
  base: string;
} {
  const isWindowsStyle =
    targetPath.includes('\\') || /^[A-Za-z]:/.test(targetPath);
  const pm = isWindowsStyle ? win32Path : posixPath;
  return { dir: pm.dirname(targetPath), base: pm.basename(targetPath) };
}

/** Write `content` to `targetPath` atomically: tmp file + rename. */
export async function writeFileAtomic(
  targetPath: string,
  content: string,
): Promise<void> {
  const { dir, base } = splitAtomicTarget(targetPath);
  const tmpName = `.${base}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`;
  const tmpPath = join(dir, tmpName);
  await writeFile(tmpPath, content, 'utf8');
  try {
    await rename(tmpPath, targetPath);
  } catch (error) {
    await rm(tmpPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Raw JSONL reading — corrupt lines are skipped and counted, never fatal
// ---------------------------------------------------------------------------

export interface JsonlReadResult<T> {
  records: T[];
  /** Lines that were not parseable JSON or not a valid record. */
  skipped: number;
  /** Total non-empty lines seen in the file. */
  totalLines: number;
  /** Verbatim corrupt lines, for diagnostics / prune preservation. */
  corruptLines: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEventRecord(value: unknown): value is RunScopeEvent {
  if (!isRecord(value)) return false;
  return (
    value['schema'] === EVENT_SCHEMA &&
    typeof value['event_id'] === 'string' &&
    typeof value['execution_id'] === 'string' &&
    typeof value['sequence'] === 'number' &&
    Number.isInteger(value['sequence'])
  );
}

function isValidFindingRecord(value: unknown): value is RunScopeFinding {
  if (!isRecord(value)) return false;
  return (
    value['schema'] === FINDING_SCHEMA &&
    typeof value['finding_id'] === 'string' &&
    typeof value['rule_id'] === 'string' &&
    Array.isArray(value['event_ids'])
  );
}

/** Read a JSONL file; missing file reads as zero records (not an error). */
export async function readJsonlFile<T>(
  filePath: string,
  validate: (value: unknown) => value is T,
): Promise<JsonlReadResult<T>> {
  let text: string;
  try {
    text = await readFile(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { records: [], skipped: 0, totalLines: 0, corruptLines: [] };
    }
    throw error;
  }
  const records: T[] = [];
  const corruptLines: string[] = [];
  let totalLines = 0;
  for (const line of text.split('\n')) {
    if (line.length === 0) continue; // trailing newline, not a record
    totalLines += 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch {
      corruptLines.push(line);
      continue;
    }
    if (!validate(parsed)) {
      corruptLines.push(line);
      continue;
    }
    // Defence in depth: a record already on disk must also be clean.
    // (A dirty line is skipped and counted, not re-exported or trusted.)
    if (findForbiddenPersistedFields(parsed as Record<string, unknown>).length > 0) {
      corruptLines.push(line);
      continue;
    }
    records.push(parsed);
  }
  return { records, skipped: corruptLines.length, totalLines, corruptLines };
}

/** Read the events file of a store directory. */
export async function readEventsFile(
  dir: string,
): Promise<JsonlReadResult<RunScopeEvent>> {
  return readJsonlFile(eventsPath(dir), isValidEventRecord);
}

/** Read the findings file of a store directory. */
export async function readFindingsFile(
  dir: string,
): Promise<JsonlReadResult<RunScopeFinding>> {
  return readJsonlFile(findingsPath(dir), isValidFindingRecord);
}

// ---------------------------------------------------------------------------
// Config file I/O — atomic write, validated load with fallback reporting
// ---------------------------------------------------------------------------

export type ConfigLoadSource =
  | 'file'
  | 'default-missing'
  | 'default-corrupt'
  | 'default-invalid';

export interface ConfigLoadResult {
  config: RunScopeConfig;
  /** Where the returned config came from. */
  source: ConfigLoadSource;
  /** Human-readable reason when the default was used; null on `file`. */
  reason: string | null;
}

/**
 * Atomically write a config. Only configs passing the frozen
 * `isValidConfig()` are accepted — a config with any privacy switch
 * `true` is REJECTED (thrown), never silently coerced back to `false`.
 */
export async function saveConfigFile(
  dir: string,
  config: RunScopeConfig,
): Promise<void> {
  if (!isValidConfig(config)) {
    throw new Error(
      'refusing to save invalid config: isValidConfig() failed ' +
        '(privacy switches must be false; see src/store/config.ts)',
    );
  }
  await ensureStoreDir(dir);
  await writeFileAtomic(configPath(dir), `${JSON.stringify(config, null, 2)}\n`);
}

/**
 * Load the config file. Missing / unparseable / invalid files fall back
 * to `createDefaultConfig()` and REPORT why via `source` + `reason`
 * (never throw, never silently substitute — the caller can log it).
 */
export async function loadConfigFile(dir: string): Promise<ConfigLoadResult> {
  let text: string;
  try {
    text = await readFile(configPath(dir), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return {
        config: createDefaultConfig(),
        source: 'default-missing',
        reason: `config file not found at ${configPath(dir)}; using defaults`,
      };
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    return {
      config: createDefaultConfig(),
      source: 'default-corrupt',
      reason: `config file at ${configPath(dir)} is not valid JSON (${(error as Error).message}); using defaults`,
    };
  }
  if (!isValidConfig(parsed)) {
    return {
      config: createDefaultConfig(),
      source: 'default-invalid',
      reason: `config file at ${configPath(dir)} failed isValidConfig() (e.g. a privacy switch is true); using defaults`,
    };
  }
  return { config: parsed, source: 'file', reason: null };
}

// ---------------------------------------------------------------------------
// Index (rebuildable cache only — see header)
// ---------------------------------------------------------------------------

export interface StoreIndex {
  version: 1;
  events: number;
  findings: number;
  lastSequence: number;
  updatedAt: string;
}

function emptyIndex(): StoreIndex {
  return {
    version: 1,
    events: 0,
    findings: 0,
    lastSequence: 0,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Strict shape check for a parsed `index.json` value (T012-FIX-01b).
 * A seed may only adopt an index that is structurally a `StoreIndex`:
 * `version` exactly 1, `events` / `findings` / `lastSequence` all
 * non-negative integers, `updatedAt` a string. Anything else — wrong
 * version, a missing field, a negative or fractional count, a
 * non-string timestamp — is rejected so the caller falls back to a
 * full `rebuildIndex()` scan instead of building on a bad base.
 * Extra unknown fields are tolerated (forward compatibility); they
 * are dropped the next time the index is rewritten.
 */
export function isValidStoreIndex(value: unknown): value is StoreIndex {
  if (!isRecord(value)) return false;
  return (
    value['version'] === 1 &&
    typeof value['events'] === 'number' &&
    Number.isInteger(value['events']) &&
    (value['events'] as number) >= 0 &&
    typeof value['findings'] === 'number' &&
    Number.isInteger(value['findings']) &&
    (value['findings'] as number) >= 0 &&
    typeof value['lastSequence'] === 'number' &&
    Number.isInteger(value['lastSequence']) &&
    (value['lastSequence'] as number) >= 0 &&
    typeof value['updatedAt'] === 'string'
  );
}

/**
 * Try to read the on-disk `index.json` as a seed (T012-FIX-01b, O(1):
 * one small-file read, no JSONL scan). Returns the parsed index when
 * the file exists, parses as JSON, and passes `isValidStoreIndex`;
 * returns `null` on a missing file, unparseable JSON, or a failed
 * validation check. NEVER throws for those cases and NEVER scans the
 * JSONL files — the caller falls back to `rebuildIndex()` on `null`.
 * (Other I/O errors, e.g. a permission failure on the file, are also
 * reported as `null`: the fallback scan either succeeds or fails
 * closed with its own error, exactly as before this change.)
 */
export async function readIndexCacheFile(dir: string): Promise<StoreIndex | null> {
  let text: string;
  try {
    text = await readFile(indexPath(dir), 'utf8');
  } catch {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!isValidStoreIndex(parsed)) return null;
  return {
    version: 1,
    events: parsed.events,
    findings: parsed.findings,
    lastSequence: parsed.lastSequence,
    updatedAt: parsed.updatedAt,
  };
}

/** Rebuild the index from a scan of the two JSONL files.
 *
 * Kept as the authoritative full rebuild: used by `init()` and by a
 * store instance's first append ONLY as the fallback when the on-disk
 * `index.json` cannot be adopted as a seed (missing / unparseable /
 * failing `isValidStoreIndex`), and by `readIndex()` on the same
 * condition. Per-append calls to this function are NOT made any more
 * (T012-FIX-01); see `JsonlStore.writeIndexIncremental` for the O(1)
 * append path, and `readIndexCacheFile` / `seedIndexFromDiskOrScan`
 * for the O(1) seed path (T012-FIX-01b).
 */
export async function rebuildIndex(dir: string): Promise<StoreIndex> {
  const events = await readEventsFile(dir);
  const findings = await readFindingsFile(dir);
  const lastSequence = events.records.reduce(
    (max, event) => Math.max(max, event.sequence),
    0,
  );
  const index: StoreIndex = {
    version: 1,
    events: events.records.length,
    findings: findings.records.length,
    lastSequence,
    updatedAt: new Date().toISOString(),
  };
  await writeFileAtomic(indexPath(dir), `${JSON.stringify(index, null, 2)}\n`);
  return index;
}

/**
 * Read the cached index; a missing, unparseable, or invalid index is
 * rebuilt from a scan (the cache is never trusted over the files when
 * it fails validation — but a VALID cache is adopted as-is, without a
 * scan, per the single-writer assumption; see the header note).
 */
export async function readIndex(dir: string): Promise<StoreIndex> {
  const cached = await readIndexCacheFile(dir);
  if (cached !== null) return cached;
  return rebuildIndex(dir);
}

// ---------------------------------------------------------------------------
// Deletion — all local RunScope records + index/cache, never user data
// ---------------------------------------------------------------------------

export interface DeleteAllOptions {
  /**
   * Also delete `config.json`. Default false: deleting *records* must not
   * silently wipe the user's retention/analysis settings. Pass true only
   * for a full reset (e.g. `runscope data delete --all` with an explicit
   * "including config" confirmation in the CLI layer, T010).
   */
  includeConfig?: boolean;
}

export interface DeleteAllResult {
  deletedFiles: string[];
  /** Config was kept (default) or deleted (includeConfig: true). */
  configDeleted: boolean;
}

/**
 * Delete every RunScope local record in `dir`: events.jsonl,
 * findings.jsonl, index.json, and any stray `.*.tmp-*` files left by an
 * interrupted atomic write. The directory itself is kept. NEVER deletes
 * user source code or an Agent's own history — only files RunScope owns
 * inside its own store directory. Config is kept unless requested.
 */
export async function deleteAllData(
  dir: string,
  options: DeleteAllOptions = {},
): Promise<DeleteAllResult> {
  const deletedFiles: string[] = [];
  for (const file of [eventsPath(dir), findingsPath(dir), indexPath(dir)]) {
    try {
      await rm(file, { force: true });
      deletedFiles.push(file);
    } catch {
      // Best effort per file; a missing file is not an error (rm force).
    }
  }
  // Stray temp files from interrupted atomic writes (config/index/export).
  try {
    for (const entry of await readdir(dir)) {
      if (entry.includes('.tmp-')) {
        const full = join(dir, entry);
        await rm(full, { force: true });
        deletedFiles.push(full);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  let configDeleted = false;
  if (options.includeConfig === true) {
    await rm(configPath(dir), { force: true });
    deletedFiles.push(configPath(dir));
    configDeleted = true;
  }
  return { deletedFiles, configDeleted };
}

// ---------------------------------------------------------------------------
// Redacted export
// ---------------------------------------------------------------------------

export interface ExportOptions {
  /**
   * Replace the user's home-directory prefix in `cwd` / `repo_root`
   * with `~` (PROJECT_BOOK §10.6: paths can leak usernames/project
   * names). Default false: the export is byte-identical to the stored
   * records, which already contain no forbidden fields.
   */
  redactPaths?: boolean;
  /** Override for tests; defaults to `os.homedir()`. */
  homeDir?: string;
  /**
   * Platform whose case rules apply to the home-prefix comparison
   * (T013 F-11). Default: `'win32'` when `homeDir` contains a
   * backslash, else the host platform. Win32 comparison is
   * case-insensitive because `cwd_key` is lowercased by `makeCwdKey`
   * while `homeDir` keeps its display case; without folding, the
   * lowercased `cwd_key` never matches and the username leaks.
   */
  platform?: PathPlatform;
}

export interface ExportResult {
  destPath: string;
  eventsExported: number;
  findingsExported: number;
  /** Valid-looking records skipped because they carried forbidden fields. */
  skippedForbidden: number;
}

function redactPathValue(
  value: string | null,
  homeDir: string | undefined,
  redactPaths: boolean,
  platform: PathPlatform = detectPlatform(),
): string | null {
  if (value === null || !redactPaths || homeDir === undefined || homeDir.length === 0) {
    return value;
  }
  if (platform === 'win32') {
    // Case-fold both sides before comparing (T013 F-11): `cwd_key`
    // is lowercased by makeCwdKey while `homeDir` keeps display
    // case, so a case-sensitive startsWith never matches. The slice
    // uses the original lengths — case folding is length-preserving
    // for the characters that occur in Windows paths.
    const valueLower = value.toLowerCase();
    const homeLower = homeDir.toLowerCase();
    if (valueLower === homeLower) return '~';
    if (
      valueLower.startsWith(`${homeLower}/`) ||
      valueLower.startsWith(`${homeLower}\\`)
    ) {
      return `~${value.slice(homeDir.length)}`;
    }
    return value;
  }
  if (value === homeDir) return '~';
  if (value.startsWith(`${homeDir}/`)) return `~${value.slice(homeDir.length)}`;
  if (value.startsWith(`${homeDir}\\`)) return `~${value.slice(homeDir.length)}`;
  return value;
}

/**
 * Write a redacted export of the store to `destPath` (atomically).
 * Every exported record is re-checked with the forbidden-field gate;
 * a record that fails it is SKIPPED and counted, never written. The
 * export therefore cannot leak `command_text` / `stdout` / `stderr` /
 * `env` / `prompt` / `transcript` even if a record was hand-edited onto
 * disk after the append-time gate.
 */
export async function exportRedacted(
  dir: string,
  destPath: string,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const events = await readEventsFile(dir);
  const findings = await readFindingsFile(dir);
  const redactPaths = options.redactPaths === true;
  const home = options.homeDir ?? homedir();
  const platform =
    options.platform ?? (home.includes('\\') ? 'win32' : detectPlatform());
  const lines: string[] = [];
  let skippedForbidden = 0;
  let eventsExported = 0;
  let findingsExported = 0;

  for (const event of events.records) {
    try {
      assertNoForbiddenFields(event as unknown as Record<string, unknown>);
    } catch {
      skippedForbidden += 1;
      continue;
    }
    const out: RunScopeEvent = redactPaths
      ? {
          ...event,
          cwd: redactPathValue(event.cwd, home, true, platform),
          cwd_key: redactPathValue(event.cwd_key, home, true, platform),
          repo_root: redactPathValue(event.repo_root, home, true, platform),
        }
      : event;
    lines.push(JSON.stringify(out));
    eventsExported += 1;
  }
  for (const finding of findings.records) {
    try {
      assertNoForbiddenFields(finding as unknown as Record<string, unknown>);
    } catch {
      skippedForbidden += 1;
      continue;
    }
    const out: RunScopeFinding = redactPaths
      ? { ...finding, cwd: redactPathValue(finding.cwd, home, true, platform) }
      : finding;
    lines.push(JSON.stringify(out));
    findingsExported += 1;
  }
  await writeFileAtomic(destPath, lines.length > 0 ? `${lines.join('\n')}\n` : '');
  return {
    destPath,
    eventsExported,
    findingsExported,
    skippedForbidden,
  };
}

// ---------------------------------------------------------------------------
// JsonlStore — the owning object adapters / CLI will use (T006, T008–T010)
// ---------------------------------------------------------------------------

export interface StoreReadResult<T> {
  records: T[];
  skipped: number;
  totalLines: number;
}

/**
 * Append-only store bound to one directory. One instance serializes its
 * own appends (in-process mutex) so `sequence` stays monotonic under
 * concurrent `appendEvent` calls. Instances are cheap; create one per
 * store directory and reuse it within a process.
 */
export class JsonlStore {
  readonly dir: string;
  private queue: Promise<void> = Promise.resolve();
  private lastSequence: number | null = null;
  /**
   * In-memory index counts, seeded once per instance — from the
   * on-disk `index.json` when it is valid (O(1), T012-FIX-01b), else
   * via one full `rebuildIndex()` scan — and then advanced by exactly
   * +1 per append. `null` means "not loaded yet" (or "invalidated
   * after a failed index write — re-derive on next append"). The
   * on-disk `index.json` is rewritten atomically on every append, so
   * a fresh instance normally starts from a valid on-disk seed.
   * Boundary (single-writer assumption, unchanged): the seed trusts
   * a valid on-disk index as-is. An external rewrite of the JSONL
   * files that leaves `index.json` untouched is NOT detected here;
   * the in-repo rewriter, `pruneStore`, rebuilds the index after
   * pruning, so that path stays true.
   */
  private indexCache: StoreIndex | null = null;

  constructor(dir: string) {
    this.dir = dir;
  }

  /**
   * Seed the in-memory index for this instance (T012-FIX-01b): adopt
   * the on-disk `index.json` when it parses and passes
   * `isValidStoreIndex` (O(1), no JSONL scan); otherwise fall back
   * to a full `rebuildIndex()` scan, which also rewrites a correct
   * `index.json` for the next instance. The adopted index's
   * `lastSequence` becomes this instance's sequence base, so the
   * next append continues from it. Runs inside `enqueue` when called
   * from `ensureIndexLoaded`; `init()` calls it directly.
   */
  private async seedIndexFromDiskOrScan(): Promise<StoreIndex> {
    const cached = await readIndexCacheFile(this.dir);
    if (cached !== null) {
      this.indexCache = cached;
      this.lastSequence = cached.lastSequence;
      return cached;
    }
    const index = await rebuildIndex(this.dir);
    this.indexCache = index;
    this.lastSequence = index.lastSequence;
    return index;
  }

  /** Create the directory (idempotent) and seed the index cache. */
  async init(): Promise<StoreIndex> {
    await ensureStoreDir(this.dir);
    return this.seedIndexFromDiskOrScan();
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    // Keep the chain alive even if one append rejects.
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Seed (once per instance) the in-memory index counts and
   * `lastSequence`: adopt the valid on-disk `index.json` when present
   * (O(1), T012-FIX-01b), else fall back to a full `rebuildIndex()`
   * scan, which also writes a correct `index.json` back to disk.
   * Later appends in this instance never re-scan; they advance the
   * cached counts by +1 (see `writeIndexIncremental`). Runs inside
   * `enqueue`, so it is serialized with the appends that use it —
   * the seed introduces no new race.
   */
  private async ensureIndexLoaded(): Promise<StoreIndex> {
    if (this.indexCache !== null) return this.indexCache;
    return this.seedIndexFromDiskOrScan();
  }

  /**
   * O(1) incremental index update: atomically rewrite `index.json`
   * with the already-computed counts (no re-read of the JSONL files).
   * The in-memory cache is updated first so later appends build on the
   * new counts. A failed write never loses an appended record (the
   * caller has already appended it) and invalidates the cache, so the
   * next append re-derives the true counts from a full scan instead of
   * building on a possibly stale base.
   */
  private async writeIndexIncremental(updated: StoreIndex): Promise<void> {
    this.indexCache = updated;
    try {
      await writeFileAtomic(indexPath(this.dir), `${JSON.stringify(updated, null, 2)}\n`);
    } catch {
      this.indexCache = null;
    }
  }

  /**
   * Append one event. The store assigns `sequence` (next after the
   * current maximum, starting at 1); a caller-supplied sequence is
   * ignored, so the on-disk sequence is always monotonic. Forbidden
   * fields are rejected BEFORE any write (nothing is appended, the
   * file is untouched). Returns the stored event, with its sequence.
   * The index is updated incrementally (O(1), no full rescan);
   * a failed index write never loses the appended record.
   */
  async appendEvent(event: RunScopeEvent): Promise<RunScopeEvent> {
    return this.enqueue(async () => {
      assertNoForbiddenFields(event as unknown as Record<string, unknown>);
      await ensureStoreDir(this.dir);
      const base = await this.ensureIndexLoaded();
      const next = base.lastSequence + 1;
      const stored: RunScopeEvent = { ...event, sequence: next };
      // Re-check the exact bytes that will hit disk.
      assertNoForbiddenFields(stored as unknown as Record<string, unknown>);
      await appendFile(eventsPath(this.dir), `${JSON.stringify(stored)}\n`, 'utf8');
      this.lastSequence = next;
      // Index is a cache: never let its failure lose an appended record.
      await this.writeIndexIncremental({
        version: 1,
        events: base.events + 1,
        findings: base.findings,
        lastSequence: next,
        updatedAt: new Date().toISOString(),
      });
      return stored;
    });
  }

  /**
   * Append one finding (findings carry no `sequence`). The index is
   * updated incrementally, exactly as for events.
   */
  async appendFinding(finding: RunScopeFinding): Promise<RunScopeFinding> {
    return this.enqueue(async () => {
      assertNoForbiddenFields(finding as unknown as Record<string, unknown>);
      await ensureStoreDir(this.dir);
      const base = await this.ensureIndexLoaded();
      await appendFile(findingsPath(this.dir), `${JSON.stringify(finding)}\n`, 'utf8');
      await this.writeIndexIncremental({
        version: 1,
        events: base.events,
        findings: base.findings + 1,
        lastSequence: base.lastSequence,
        updatedAt: new Date().toISOString(),
      });
      return finding;
    });
  }

  async readEvents(): Promise<StoreReadResult<RunScopeEvent>> {
    const { records, skipped, totalLines } = await readEventsFile(this.dir);
    return { records, skipped, totalLines };
  }

  async readFindings(): Promise<StoreReadResult<RunScopeFinding>> {
    const { records, skipped, totalLines } = await readFindingsFile(this.dir);
    return { records, skipped, totalLines };
  }

  /** Cached counts; rebuilt from a scan when the cache is absent/corrupt. */
  async getIndex(): Promise<StoreIndex> {
    return readIndex(this.dir);
  }

  async saveConfig(config: RunScopeConfig): Promise<void> {
    await saveConfigFile(this.dir, config);
  }

  async loadConfig(): Promise<ConfigLoadResult> {
    return loadConfigFile(this.dir);
  }

  async exportRedacted(
    destPath: string,
    options: ExportOptions = {},
  ): Promise<ExportResult> {
    return exportRedacted(this.dir, destPath, options);
  }

  async deleteAll(options: DeleteAllOptions = {}): Promise<DeleteAllResult> {
    const result = await deleteAllData(this.dir, options);
    this.lastSequence = null; // next append re-scans (file is gone -> 1)
    this.indexCache = null; // next append re-derives counts from a scan
    return result;
  }

  /** True when the events file exists and is non-empty. */
  async hasEvents(): Promise<boolean> {
    try {
      const info = await stat(eventsPath(this.dir));
      return info.size > 0;
    } catch {
      return false;
    }
  }
}
