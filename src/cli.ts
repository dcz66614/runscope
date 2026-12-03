#!/usr/bin/env node
/**
 * P035 RunScope — CLI entrypoint (T010).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §5 (commands §5.2, timeline §5.3,
 * privacy §7, FR-12), IMPLEMENTATION_PLAN.md v1.0.0 §5 (P035-T010).
 * Consumes ONLY frozen APIs: the analyzer (`../core/analyzer.ts`),
 * the classifier (`../core/command-classifier.ts`), path primitives
 * (`../core/path-normalize.ts`, `../core/repo-root.ts`), the store
 * (`../store/jsonl.ts`, `../store/config.ts`, `../store/retention.ts`)
 * and the adapters (only by *path* — the Codex hook command points at
 * `src/adapters/codex.ts`; this file never re-implements adapter logic).
 * It does not modify any of them.
 *
 * Notes the caller should know:
 * - CLI parsing uses Node built-in `node:util/parseArgs` only — no CLI
 *   framework (PROJECT_BOOK §5, §8).
 * - No command here networks, and no command writes raw command text,
 *   stdout, stderr, env, prompt or transcript anywhere outside the
 *   store (the store itself refuses forbidden fields; `exec` classifies
 *   the command in memory only and drops the raw text).
 * - `report` belongs to T011 and is implemented in `src/report/html.ts`:
 *   invoking it reads the store, runs the frozen analyzer and writes a
 *   static offline HTML report (default `./runscope-report.html`).
 * - Windows: only the pure path-key logic is exercised in tests
 *   (platform option); filesystem behaviour on Windows is
 *   WINDOWS_NOT_TESTED on this VM.
 */

import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { constants as osConstants, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { analyzeEvents, groupKeyForEvent } from './core/analyzer.ts';
import type { AnalysisResult, AnalyzerOptions } from './core/analyzer.ts';
import { classifyCommand } from './core/command-classifier.ts';
import { resolveCwd } from './core/path-normalize.ts';
import { findRepoRoot } from './core/repo-root.ts';
import { EVENT_SCHEMA } from './core/types.ts';
import type { RunScopeEvent } from './core/types.ts';
import { createDefaultConfig } from './store/config.ts';
import type { RunScopeConfig } from './store/config.ts';
import {
  JsonlStore,
  configPath,
  eventsPath,
  findingsPath,
  loadConfigFile,
  resolveStoreDir,
  saveConfigFile,
} from './store/jsonl.ts';
import { pruneStore } from './store/retention.ts';
import { groupFirstLabels, renderTimeline } from './report/timeline.ts';
import { generateHtmlReport } from './report/html.ts';

export const CLI_VERSION = '0.1.0';

// ---------------------------------------------------------------------------
// Usage / errors
// ---------------------------------------------------------------------------

export const USAGE = `runscope ${CLI_VERSION} — AI Agent shell-call path-continuity diagnoser (P035)
Usage:
  runscope init
  runscope doctor
  runscope install codex --project
  runscope uninstall [--project] [--restore | --no-restore]
  runscope timeline [--last N]
  runscope report [--out <path>]
  runscope export [--redact] [--out <path>]
  runscope prune [--days N]
  runscope data delete --all [--yes] [--include-config]
  runscope exec --cwd <path> -- <command> [args...]
  runscope --help | --version

Options:
  --store-dir <path>   store directory (default: RUNSCOPE_STORE_DIR or the
                       platform default: $XDG_STATE_HOME/runscope, else
                       ~/.local/state/runscope; Windows %LOCALAPPDATA%\\RunScope)
  --project            install/uninstall against the current directory

Notes:
  'report' writes a static offline HTML report (default ./runscope-report.html).
  No command networks or stores raw command text, output, env or transcripts.
`;

class CliError extends Error {
  readonly exitCode: number;
  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
  }
}

function fail(message: string, exitCode = 1): never {
  throw new CliError(message, exitCode);
}

function usageError(message: string): never {
  throw new CliError(`${message}\n\n${USAGE}`, 2);
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Compact UTC timestamp for backup / export filenames: 20261130T023456Z. */
export function compactTimestamp(date: Date = new Date()): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
}

/** Quote one argv word for embedding in a shell hook command. */
export function quoteArg(value: string): string {
  return `"${value.replace(/(["$`\\])/g, '\\$1')}"`;
}

/** Resolve the store directory: --store-dir > RUNSCOPE_STORE_DIR > platform default. */
export function resolveCliStoreDir(options: {
  storeDir?: string;
  env?: NodeJS.ProcessEnv;
}): string {
  if (options.storeDir !== undefined && options.storeDir.length > 0) {
    return resolve(options.storeDir);
  }
  const envDir = (options.env ?? process.env)['RUNSCOPE_STORE_DIR'];
  if (typeof envDir === 'string' && envDir.length > 0) {
    return resolve(envDir);
  }
  return resolveStoreDir();
}

async function askLine(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise<string>((resolveLine) => {
      let done = false;
      // EOF on stdin (e.g. piped empty input, non-interactive run) must
      // resolve as an empty answer — never leave the prompt pending:
      // otherwise the event loop drains and the process exits 0 as if
      // the (destructive) action had been confirmed.
      rl.once('close', () => {
        if (!done) {
          done = true;
          resolveLine('');
        }
      });
      rl.question(question, (answer) => {
        if (!done) {
          done = true;
          resolveLine(answer);
        }
      });
    });
  } finally {
    rl.close();
  }
}

/** Atomic write (tmp file in the same directory + rename). */
async function writeFileAtomicLocal(
  targetPath: string,
  content: string,
): Promise<void> {
  const dir = dirname(targetPath);
  await mkdir(dir, { recursive: true });
  const tmpPath = join(
    dir,
    `.${targetPath.split(/[\\/]/).pop()}.tmp-${process.pid}-${randomUUID().slice(0, 8)}`,
  );
  await writeFile(tmpPath, content, 'utf8');
  try {
    await rename(tmpPath, targetPath);
  } catch (error) {
    await rm(tmpPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Adapter file location (relative to this file, src/ or dist/)
// ---------------------------------------------------------------------------

/** Absolute path of the Codex hook entrypoint. Prefers the adapter next to
 * the running CLI (dist/adapters/codex.js when built, src/adapters/codex.ts
 * when run from source), so an installed hook always points at the
 * entrypoint of the build it was installed from. */
export function findCodexAdapterPath(): string | null {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const candidate of [
    join(here, 'adapters', 'codex.js'),
    join(here, 'adapters', 'codex.ts'),
    join(here, '..', 'src', 'adapters', 'codex.ts'),
    join(here, '..', 'src', 'adapters', 'codex.js'),
    join(here, '..', 'dist', 'adapters', 'codex.js'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

// ---------------------------------------------------------------------------
// init / doctor
// ---------------------------------------------------------------------------

export async function cmdInit(storeDir: string): Promise<number> {
  const store = new JsonlStore(storeDir);
  const loaded = await store.loadConfig();
  if (loaded.source === 'file') {
    await store.init();
    await ensureEmptyJsonlFiles(storeDir);
    console.log(`RunScope already initialized at ${storeDir}`);
    console.log(`Config: ${configPath(storeDir)} (kept unchanged)`);
    return 0;
  }
  if (loaded.source === 'default-corrupt' || loaded.source === 'default-invalid') {
    // F-06: the config file exists but is unusable — never silently
    // destroy it. Back it up first so the user's (broken) config can
    // be recovered or repaired by hand; only then replace it with
    // defaults. A missing config (default-missing) needs no backup.
    const backupPath = await backupFile(configPath(storeDir));
    console.log(
      `Init: existing config at ${configPath(storeDir)} is ${loaded.source === 'default-corrupt' ? 'not valid JSON' : 'invalid'} (${loaded.reason}); backup saved to ${backupPath} and replaced with defaults.`,
    );
  }
  await saveConfigFile(storeDir, createDefaultConfig());
  await store.init();
  await ensureEmptyJsonlFiles(storeDir);
  console.log(`RunScope initialized at ${storeDir}`);
  console.log(`Config: ${configPath(storeDir)}`);
  console.log('Events: <store>/events.jsonl (append-only JSONL, no raw command text)');
  console.log('Next: run `runscope doctor`, then `runscope install codex --project`.');
  return 0;
}

/** Create empty events.jsonl / findings.jsonl when missing (never truncate existing files). */
async function ensureEmptyJsonlFiles(storeDir: string): Promise<void> {
  for (const file of [eventsPath(storeDir), findingsPath(storeDir)]) {
    try {
      await stat(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        await writeFile(file, '', 'utf8');
      } else {
        throw error;
      }
    }
  }
}

interface DoctorCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export async function runDoctorChecks(storeDir: string): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];

  // 1. Node version (package.json engines: node >= 24).
  const major = Number.parseInt(process.versions.node.split('.')[0] ?? '0', 10);
  checks.push({
    name: 'Node version',
    ok: major >= 24,
    detail: `${process.version} (requires >= 24)`,
  });

  // 2. Store directory writable: create it and write + remove a probe file.
  let storeWritable = false;
  let storeDetail = '';
  try {
    await mkdir(storeDir, { recursive: true });
    const probe = join(storeDir, `.doctor-probe-${process.pid}`);
    await writeFile(probe, 'ok', 'utf8');
    await rm(probe, { force: true });
    storeWritable = true;
    storeDetail = storeDir;
  } catch (error) {
    storeDetail = `${storeDir} (${(error as Error).message})`;
  }
  checks.push({ name: 'Store directory writable', ok: storeWritable, detail: storeDetail });

  // 3. Git available.
  const git = spawnSync('git', ['--version'], { encoding: 'utf8' });
  checks.push({
    name: 'Git available',
    ok: git.status === 0,
    detail: git.status === 0 ? (git.stdout ?? '').trim() : 'git --version failed',
  });

  // 4. Adapter files exist.
  const codexPath = findCodexAdapterPath();
  const missing: string[] = [];
  if (codexPath === null) missing.push('src/adapters/codex.ts');
  checks.push({
    name: 'Adapter files exist',
    ok: missing.length === 0,
    detail:
      missing.length === 0
        ? `codex: ${codexPath}`
        : `missing: ${missing.join(', ')}`,
  });

  // 5. Permissions: store dir writable (access check) and config readable when present.
  let permsOk = true;
  let permsDetail = '';
  try {
    const { access, constants } = await import('node:fs/promises');
    await access(storeDir, constants.W_OK);
    const cfg = configPath(storeDir);
    if (existsSync(cfg)) {
      await access(cfg, constants.R_OK | constants.W_OK);
      permsDetail = `${storeDir} writable; config readable+writable`;
    } else {
      permsDetail = `${storeDir} writable; no config file yet (run \`runscope init\`)`;
    }
  } catch (error) {
    permsOk = false;
    permsDetail = (error as Error).message;
  }
  checks.push({ name: 'Permissions', ok: permsOk, detail: permsDetail });

  return checks;
}

export async function cmdDoctor(storeDir: string): Promise<number> {
  const checks = await runDoctorChecks(storeDir);
  let allOk = true;
  for (const check of checks) {
    console.log(`${check.ok ? 'OK  ' : 'FAIL'} ${check.name}: ${check.detail}`);
    if (!check.ok) allOk = false;
  }
  if (!allOk) {
    console.error('doctor: one or more checks FAILED');
    return 1;
  }
  console.log('doctor: all checks passed');
  return 0;
}

// ---------------------------------------------------------------------------
// Codex hooks.json install / uninstall (FR-12: merge only, never clobber)
// ---------------------------------------------------------------------------

export const CODEX_HOOKS_REL = join('.codex', 'hooks.json');

/** The hook command RunScope installs (env prefix + node + adapter path). */
export function buildCodexHookCommand(
  adapterPath: string,
  storeDir: string,
): string {
  return `RUNSCOPE_STORE_DIR=${quoteArg(storeDir)} node ${quoteArg(adapterPath)}`;
}

/**
 * True when a hook `command` string is one RunScope installed.
 * The generated command always contains both `RUNSCOPE_STORE_DIR` and
 * an `adapters/codex` path; a user hook that merely mentions one of
 * those words is not treated as ours.
 *
 * Separator note (FIX-R2-06): `buildCodexHookCommand` builds the command
 * through `quoteArg`, which doubles every backslash — so a command
 * installed on Windows carries `adapters\\codex.ts` (two backslashes),
 * while a hand-written one may carry one. Collapse every backslash run
 * to `/` before matching, so all three spellings (forward slash, one
 * backslash, two backslashes) resolve to the same canonical form.
 * Without this, `removeRunScopeHooksConfig` cannot remove a
 * Windows-installed entry and `mergeCodexHooksConfig` treats a second
 * install as new (Windows 422/16, failures #2/#3).
 */
export function isRunScopeHookCommand(command: unknown): boolean {
  if (typeof command !== 'string') return false;
  const normalized = command.replace(/\\+/g, '/');
  return (
    command.includes('RUNSCOPE_STORE_DIR') &&
    (normalized.includes('adapters/codex.ts') ||
      normalized.includes('adapters/codex.js'))
  );
}

export interface CodexMergeResult {
  config: Record<string, unknown>;
  /** True when a RunScope entry had to be added (false = already installed). */
  changed: boolean;
  /** True when both PreToolUse and PostToolUse already carried our entry. */
  alreadyInstalled: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Pure merge: return a copy of `existing` (parsed hooks.json) with the
 * RunScope PreToolUse / PostToolUse Bash entries added, preserving every
 * other entry byte-for-byte in structure. Throws `CliError` when the
 * existing config has a shape we cannot merge safely — the caller must
 * then print manual guidance and NOT write anything.
 */
export function mergeCodexHooksConfig(
  existing: unknown,
  hookCommand: string,
): CodexMergeResult {
  const root: Record<string, unknown> =
    existing === undefined ? {} : isRecord(existing) ? { ...existing } : fail('hooks.json root must be a JSON object; refusing to overwrite it — install manually (see `runscope install` guidance)') as never;
  const hooksRaw = root['hooks'];
  const hooks: Record<string, unknown> =
    hooksRaw === undefined ? {} : isRecord(hooksRaw) ? { ...hooksRaw } : fail('hooks.json "hooks" must be an object; refusing to overwrite it — install manually') as never;

  let changed = false;
  for (const eventName of ['PreToolUse', 'PostToolUse'] as const) {
    const groupsRaw = hooks[eventName];
    let groups: unknown[];
    if (groupsRaw === undefined) {
      groups = [];
    } else if (Array.isArray(groupsRaw)) {
      groups = [...groupsRaw];
    } else {
      fail(`hooks.json hooks.${eventName} must be an array; refusing to overwrite it — install manually`);
    }
    let bashGroupIndex = -1;
    for (let i = 0; i < groups.length; i += 1) {
      const group = groups[i];
      if (isRecord(group) && group['matcher'] === 'Bash') {
        bashGroupIndex = i;
        break;
      }
    }
    if (bashGroupIndex === -1) {
      groups.push({
        matcher: 'Bash',
        hooks: [{ command: hookCommand, timeout: 10, type: 'command' }],
      });
      changed = true;
    } else {
      const group = { ...(groups[bashGroupIndex] as Record<string, unknown>) };
      const entriesRaw = group['hooks'];
      if (entriesRaw !== undefined && !Array.isArray(entriesRaw)) {
        fail(`hooks.json hooks.${eventName} Bash group "hooks" must be an array; refusing to overwrite it — install manually`);
      }
      const entries: unknown[] = entriesRaw === undefined ? [] : [...entriesRaw];
      const already = entries.some(
        (entry) =>
          isRecord(entry) && isRunScopeHookCommand(entry['command']),
      );
      if (!already) {
        entries.push({ command: hookCommand, timeout: 10, type: 'command' });
        group['hooks'] = entries;
        groups[bashGroupIndex] = group;
        changed = true;
      }
    }
    hooks[eventName] = groups;
  }
  root['hooks'] = hooks;
  return { config: root, changed, alreadyInstalled: !changed };
}

/**
 * Pure removal: return a copy of `existing` with RunScope hook entries
 * removed. Groups left empty by the removal are dropped; every other
 * entry is preserved. Returns `changed: false` when nothing was ours.
 */
export function removeRunScopeHooksConfig(existing: unknown): {
  config: Record<string, unknown>;
  changed: boolean;
} {
  if (!isRecord(existing)) return { config: {}, changed: false };
  const root: Record<string, unknown> = { ...existing };
  const hooksRaw = root['hooks'];
  if (!isRecord(hooksRaw)) return { config: root, changed: false };
  const hooks: Record<string, unknown> = { ...hooksRaw };
  let changed = false;
  for (const eventName of Object.keys(hooks)) {
    const groupsRaw = hooks[eventName];
    if (!Array.isArray(groupsRaw)) continue;
    const keptGroups: unknown[] = [];
    for (const group of groupsRaw) {
      if (!isRecord(group)) {
        keptGroups.push(group);
        continue;
      }
      const entriesRaw = group['hooks'];
      if (!Array.isArray(entriesRaw)) {
        keptGroups.push(group);
        continue;
      }
      const kept = entriesRaw.filter(
        (entry) => !(isRecord(entry) && isRunScopeHookCommand(entry['command'])),
      );
      if (kept.length !== entriesRaw.length) changed = true;
      if (kept.length === 0) continue; // group held only our entry: drop it
      keptGroups.push({ ...group, hooks: kept });
    }
    hooks[eventName] = keptGroups;
  }
  root['hooks'] = hooks;
  return { config: root, changed };
}

/** Backup `filePath` to `<file>.runscope-bak-<timestamp>`; throws on failure (caller aborts). */
export async function backupFile(filePath: string): Promise<string> {
  const stamp = compactTimestamp();
  let backupPath = `${filePath}.runscope-bak-${stamp}`;
  let suffix = 1;
  while (existsSync(backupPath)) {
    suffix += 1;
    backupPath = `${filePath}.runscope-bak-${stamp}-${suffix}`;
  }
  await copyFile(filePath, backupPath);
  return backupPath;
}

/** Latest RunScope backup for `filePath`, if any. */
export async function findLatestBackup(filePath: string): Promise<string | null> {
  const dir = dirname(filePath);
  // Split on both separators (T013 F-01): a Windows-style path's
  // basename is after the last `\` as well as the last `/`.
  const base = filePath.split(/[\\/]/).pop() ?? '';
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return null;
  }
  const backups = entries
    .filter((name) => name.startsWith(`${base}.runscope-bak-`))
    .sort();
  if (backups.length === 0) return null;
  return join(dir, backups[backups.length - 1] as string);
}

export function manualCodexGuidance(hookCommand: string): string {
  return [
    'Manual Codex hook setup (RunScope did not modify your config):',
    '1. Open <project>/.codex/hooks.json (create it if missing).',
    '2. Add, under "hooks", for both "PreToolUse" and "PostToolUse":',
    `   { "matcher": "Bash", "hooks": [{ "command": ${JSON.stringify(hookCommand)}, "timeout": 10, "type": "command" }] }`,
    '3. Keep your existing entries untouched; RunScope only reads hook input and appends to its own store.',
  ].join('\n');
}

export async function cmdInstallCodex(
  projectDir: string,
  storeDir: string,
): Promise<number> {
  const adapterPath = findCodexAdapterPath();
  if (adapterPath === null) {
    console.error('install codex: adapter file src/adapters/codex.ts not found; cannot install.');
    return 1;
  }
  const hookCommand = buildCodexHookCommand(adapterPath, storeDir);
  const hooksPath = join(projectDir, CODEX_HOOKS_REL);
  let existingText: string | null = null;
  try {
    existingText = await readFile(hooksPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  let existing: unknown;
  if (existingText !== null) {
    try {
      existing = JSON.parse(existingText) as unknown;
    } catch {
      console.error(`install codex: ${hooksPath} is not valid JSON; refusing to overwrite it.`);
      console.error(manualCodexGuidance(hookCommand));
      return 1;
    }
  }
  let merged: CodexMergeResult;
  try {
    merged = mergeCodexHooksConfig(existing, hookCommand);
  } catch (error) {
    if (error instanceof CliError) {
      console.error(`install codex: ${error.message}`);
      console.error(manualCodexGuidance(hookCommand));
      return 1;
    }
    throw error;
  }
  if (!merged.changed) {
    console.log(`Codex hooks already installed in ${hooksPath} (idempotent, nothing changed).`);
    return 0;
  }
  if (existingText !== null) {
    let backupPath: string;
    try {
      backupPath = await backupFile(hooksPath);
    } catch (error) {
      console.error(
        `install codex: backup of ${hooksPath} failed (${(error as Error).message}); aborting install, original untouched.`,
      );
      return 1;
    }
    console.log(`Backed up existing hooks config to ${backupPath}`);
  }
  await mkdir(dirname(hooksPath), { recursive: true });
  await writeFileAtomicLocal(hooksPath, `${JSON.stringify(merged.config, null, 2)}\n`);
  console.log(`Installed RunScope Codex hooks in ${hooksPath}`);
  console.log(`Hook command: ${hookCommand}`);
  return 0;
}

// ---------------------------------------------------------------------------
// uninstall
// ---------------------------------------------------------------------------

export interface UninstallOptions {
  restore?: boolean;
}

export async function cmdUninstall(
  projectDir: string,
  options: UninstallOptions,
): Promise<number> {
  const hooksPath = join(projectDir, CODEX_HOOKS_REL);
  let removedAnything = false;
  // An invalid hooks.json is recorded and reported at the end instead
  // of returning early (F-04 order fix).
  let codexFailed = false;

  if (existsSync(hooksPath)) {
    let existing: unknown = null;
    let parsed = true;
    try {
      existing = JSON.parse(await readFile(hooksPath, 'utf8')) as unknown;
    } catch {
      console.error(`uninstall: ${hooksPath} is not valid JSON; leaving it untouched.`);
      parsed = false;
    }
    if (parsed) {
      const removed = removeRunScopeHooksConfig(existing);
      if (removed.changed) {
        await writeFileAtomicLocal(hooksPath, `${JSON.stringify(removed.config, null, 2)}\n`);
        console.log(`Removed RunScope entries from ${hooksPath} (your other entries kept).`);
        removedAnything = true;
      } else {
        console.log(`No RunScope entries in ${hooksPath}.`);
      }
    } else {
      codexFailed = true;
    }
  } else {
    console.log(`No Codex hooks file at ${hooksPath}.`);
  }

  // Restore: only when a backup exists and the caller asked for it.
  const backup = await findLatestBackup(hooksPath);
  if (backup !== null) {
    let restore: boolean;
    if (options.restore === true) {
      restore = true;
    } else if (options.restore === false) {
      restore = false;
    } else if (process.stdin.isTTY === true) {
      const answer = (await askLine(`Restore Codex hooks backup ${backup}? [y/N] `)).trim().toLowerCase();
      restore = answer === 'y' || answer === 'yes';
    } else {
      restore = false;
      console.log(`Backup kept at ${backup} (not restored; pass --restore to restore it).`);
    }
    if (restore) {
      await copyFile(backup, hooksPath);
      console.log(`Restored Codex hooks config from backup ${backup}.`);
    }
  } else if (existsSync(hooksPath) || removedAnything) {
    console.log('No RunScope backup file found for the Codex hooks config.');
  }
  void removedAnything;
  // Exit 1 only when the Codex branch failed (invalid hooks.json);
  // the plugin branch has already run and reported by this point.
  return codexFailed ? 1 : 0;
}

// ---------------------------------------------------------------------------
// timeline / export / prune / data delete
// ---------------------------------------------------------------------------

async function loadEventsForTimeline(
  storeDir: string,
  last: number,
): Promise<{
  events: RunScopeEvent[];
  analysis: AnalysisResult;
  groupFirstLabels: Map<string, 'SESSION_ANCHOR' | 'WORKSPACE_START'>;
}> {
  const store = new JsonlStore(storeDir);
  const { records } = await store.readEvents();
  const sorted = [...records].sort((a, b) => {
    const aMs = Date.parse(a.timestamp);
    const bMs = Date.parse(b.timestamp);
    if (aMs !== bMs) return (Number.isNaN(aMs) ? 0 : aMs) - (Number.isNaN(bMs) ? 0 : bMs);
    return a.sequence - b.sequence;
  });
  // F-02: analyse the FULL event stream first, then slice only the
  // display. Findings are defined on the session event stream, not on
  // the display slice — slicing before analysing silently dropped
  // findings whose witnesses (or the whole witness window) fell
  // outside the last N events, so `timeline --last N` and `report`
  // disagreed on the same store. The finding list below is therefore
  // the full-store analysis; only the rendered event rows are sliced.
  const config = await loadConfigFile(storeDir);
  const analysis = analyzeEvents(sorted, analyzerOptionsForConfig(config.config));
  const sliced = sorted.slice(-last);
  // FIX-06: anchor labels are derived from the FULL store, not the
  // slice — otherwise the first surviving event of a group whose head
  // was cut off would be mislabelled as the group's anchor.
  return { events: sliced, analysis, groupFirstLabels: groupFirstLabels(sorted) };
}

/**
 * Analyzer options from the stored config (T013 F-08, option (a)):
 * the frozen RULES values are the defaults and `config.analysis.*`
 * overrides them (validated by `isValidConfig` on load/save, so
 * `probe_loop_min_count >= 2` always holds here). `workspace_roots`
 * multi-root semantics: only the FIRST root is used, as the session
 * anchor for every group; additional roots are accepted and stored
 * but currently have no effect on analysis.
 */
function analyzerOptionsForConfig(config: RunScopeConfig): AnalyzerOptions {
  const workspaceRoot =
    config.workspace_roots.length > 0
      ? (config.workspace_roots[0] as string)
      : null;
  return {
    ...(workspaceRoot !== null ? { workspaceRoot } : {}),
    probeLoopMinCount: config.analysis.probe_loop_min_count,
    probeLoopMaxGapSeconds: config.analysis.probe_loop_max_gap_seconds,
    probeLoopConsecutiveOnly: config.analysis.probe_loop_consecutive_only,
  };
}

export async function cmdTimeline(storeDir: string, last: number): Promise<number> {
  if (!Number.isInteger(last) || last <= 0) {
    usageError('--last must be a positive integer');
  }
  const { events, analysis, groupFirstLabels: labels } = await loadEventsForTimeline(storeDir, last);
  if (events.length === 0) {
    console.log('No events recorded yet. Install a hook (runscope install codex --project) or use `runscope exec`, then check again.');
    return 0;
  }
  console.log(renderTimeline(events, analysis, { groupFirstLabels: labels }));
  return 0;
}

export async function cmdReport(storeDir: string, outPath: string): Promise<number> {
  const store = new JsonlStore(storeDir);
  const { records } = await store.readEvents();
  const sorted = [...records].sort((a, b) => {
    const aMs = Date.parse(a.timestamp);
    const bMs = Date.parse(b.timestamp);
    if (aMs !== bMs) return (Number.isNaN(aMs) ? 0 : aMs) - (Number.isNaN(bMs) ? 0 : bMs);
    return a.sequence - b.sequence;
  });
  const config = await loadConfigFile(storeDir);
  const analysis = analyzeEvents(sorted, analyzerOptionsForConfig(config.config));
  const html = generateHtmlReport(sorted, analysis);
  const dest = resolve(outPath);
  try {
    await writeFileAtomicLocal(dest, html);
  } catch (error) {
    console.error(`report: failed to write ${dest} (${(error as Error).message})`);
    return 1;
  }
  const sessions = new Set(
    sorted
      .map((e) => e.session_id)
      .filter((id): id is string => id !== null && id !== ''),
  ).size;
  console.log(
    `Report written to ${dest} (${sorted.length} events, ${sessions} ${sessions === 1 ? 'session' : 'sessions'}, ${analysis.findings.length} findings)`,
  );
  return 0;
}

export async function cmdExport(
  storeDir: string,
  options: { redact: boolean; out?: string },
): Promise<number> {
  const store = new JsonlStore(storeDir);
  await mkdir(storeDir, { recursive: true });
  const dest =
    options.out !== undefined
      ? resolve(options.out)
      : join(storeDir, `runscope-export-${compactTimestamp()}.jsonl`);
  const result = await store.exportRedacted(dest, {
    redactPaths: options.redact,
  });
  console.log(`Exported ${result.eventsExported} events and ${result.findingsExported} findings to ${result.destPath}`);
  if (result.skippedForbidden > 0) {
    console.log(`Skipped ${result.skippedForbidden} record(s) carrying forbidden fields (never exported).`);
  }
  if (options.redact) {
    console.log('Redacted: home-directory prefix replaced with ~; no command_text/stdout/stderr/env/prompt/transcript is ever exported.');
  }
  return 0;
}

export async function cmdPrune(storeDir: string, days?: number): Promise<number> {
  const store = new JsonlStore(storeDir);
  const loaded = await store.loadConfig();
  const retentionDays = days ?? loaded.config.retention_days;
  if (!Number.isInteger(retentionDays) || retentionDays < 0) {
    usageError('--days must be a non-negative integer');
  }
  const result = await pruneStore(storeDir, {
    ...loaded.config,
    retention_days: retentionDays,
  });
  if (retentionDays === 0) {
    console.log(`Retention disabled (retention_days=0): nothing deleted (${result.totalLines} lines kept).`);
    return 0;
  }
  console.log(
    `Pruned ${result.deleted} expired event(s) older than ${retentionDays} day(s); kept ${result.kept} event(s)` +
      (result.keptCorrupt > 0 || result.keptUnparseable > 0
        ? ` (${result.keptCorrupt} corrupt + ${result.keptUnparseable} undatable lines kept verbatim)`
        : '') +
      '. Findings are not pruned by age (they carry no timestamp).',
  );
  return 0;
}

export async function cmdDataDelete(
  storeDir: string,
  options: { all: boolean; yes: boolean; includeConfig: boolean },
): Promise<number> {
  if (!options.all) {
    usageError('`runscope data delete` requires --all');
  }
  if (!options.yes) {
    const answer = (await askLine(
      'Delete ALL RunScope local records and index in ' +
        `${storeDir}? This cannot be undone. Type DELETE to confirm: `,
    )).trim();
    if (answer !== 'DELETE') {
      console.error('data delete: confirmation missing — nothing deleted (pass --yes to confirm).');
      return 1;
    }
  }
  const store = new JsonlStore(storeDir);
  const result = await store.deleteAll({ includeConfig: options.includeConfig });
  console.log(`Deleted ${result.deletedFiles.length} RunScope record file(s) from ${storeDir}.`);
  console.log(
    result.configDeleted
      ? 'Config was also deleted (--include-config).'
      : 'Config was kept (pass --include-config to delete it too).',
  );
  return 0;
}

// ---------------------------------------------------------------------------
// exec — explicit wrapper; records the REAL child PID and exit code
// ---------------------------------------------------------------------------

export async function cmdExec(
  storeDir: string,
  cwd: string,
  command: string[],
): Promise<number> {
  if (command.length === 0) {
    usageError('`runscope exec` requires a command after --');
  }
  const normalized = resolveCwd(cwd);
  const repo =
    normalized.cwd === null
      ? { repo_root: null, repo_root_status: 'unavailable' as const }
      : findRepoRoot(normalized.cwd);
  const classification = classifyCommand(command.join(' '));
  const startedAt = new Date();
  const startMs = Date.now();

  const child = spawn(command[0] as string, command.slice(1), {
    cwd,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  const osPid = child.pid ?? null;
  let spawnFailed = false;
  let killSignal: NodeJS.Signals | null = null;

  const exitCode = await new Promise<number | null>((resolveExit) => {
    child.once('error', () => {
      spawnFailed = true;
      resolveExit(null);
    });
    child.once('close', (code, signal) => {
      killSignal = signal;
      resolveExit(code);
    });
  });
  const durationMs = Date.now() - startMs;

  if (spawnFailed) {
    // The child never ran (e.g. command not found): there is no real
    // PID to record, so no event is written.
    console.error(`exec: failed to start ${command[0]} in ${cwd} (command not found or not executable)`);
    return 127;
  }

  // F-07: `close` with code null means the child STARTED and was then
  // terminated by a signal — that is not "command not found". The
  // written rule is: a started command is recorded (exit_code null,
  // the real PID), the signal is named, and the process exits with
  // the shell convention 128 + signal number (128 when the signal
  // name is unknown to this platform). The event schema is unchanged.
  let signalExit: number | null = null;
  if (exitCode === null) {
    const signalNumber =
      killSignal !== null ? (osConstants.signals[killSignal] ?? null) : null;
    signalExit = 128 + (signalNumber ?? 0);
  }

  const event: RunScopeEvent = {
    schema: EVENT_SCHEMA,
    event_id: randomUUID(),
    timestamp: startedAt.toISOString(),
    adapter: 'exec',
    workspace_id: null,
    session_id: null,
    session_quality: 'unknown',
    tool_call_id: null,
    execution_id: randomUUID(),
    os_pid: osPid,
    cwd: normalized.cwd,
    cwd_key: normalized.cwd_key,
    cwd_status: normalized.cwd_status,
    repo_root: repo.repo_root,
    repo_root_status: repo.repo_root_status,
    command_kind: classification.kind,
    command_family: classification.family,
    exit_code: exitCode,
    duration_ms: durationMs,
    sequence: 0,
  };
  try {
    const store = new JsonlStore(storeDir);
    await store.appendEvent(event);
  } catch (error) {
    console.error(`exec: warning — event could not be recorded (${(error as Error).message}); exit code is still passed through.`);
  }
  if (signalExit !== null) {
    console.error(
      `exec: pid=${osPid ?? 'unknown'} terminated by signal ${killSignal ?? 'unknown'} (exit_code=null, recorded) duration_ms=${durationMs}`,
    );
    return signalExit;
  }
  console.error(`exec: pid=${osPid ?? 'unknown'} exit_code=${exitCode} duration_ms=${durationMs}`);
  return exitCode as number;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

export async function main(argv: string[]): Promise<number> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean' },
        'store-dir': { type: 'string' },
        project: { type: 'boolean' },
        last: { type: 'string' },
        redact: { type: 'boolean' },
        out: { type: 'string' },
        days: { type: 'string' },
        all: { type: 'boolean' },
        yes: { type: 'boolean' },
        'include-config': { type: 'boolean' },
        restore: { type: 'boolean' },
        'no-restore': { type: 'boolean' },
        cwd: { type: 'string' },
      },
    });
  } catch (error) {
    usageError(`bad arguments: ${(error as Error).message}`);
  }
  const { values, positionals } = parsed;
  const optString = (name: string): string | undefined => {
    const v = values[name];
    return typeof v === 'string' ? v : undefined;
  };
  const storeDirOpt = optString('store-dir');
  const storeDir = resolveCliStoreDir({
    ...(storeDirOpt !== undefined ? { storeDir: storeDirOpt } : {}),
  });

  if (values['help'] === true || positionals[0] === 'help') {
    console.log(USAGE);
    return 0;
  }
  if (values['version'] === true) {
    console.log(`runscope ${CLI_VERSION}`);
    return 0;
  }

  const [command, sub, sub2] = positionals;
  if (command === undefined) {
    usageError('no command given');
  }

  switch (command) {
    case 'init':
      return cmdInit(storeDir);
    case 'doctor':
      return cmdDoctor(storeDir);
    case 'install': {
      if (!values['project']) usageError('`runscope install` requires --project');
      if (sub === 'codex') return cmdInstallCodex(process.cwd(), storeDir);
      return usageError('`runscope install` expects `codex`');
    }
    case 'uninstall': {
      // --restore / --no-restore are separate boolean options: Node's
      // parseArgs does not auto-negate --restore into --no-restore.
      const restoreOpt =
        values['restore'] === true
          ? true
          : values['no-restore'] === true
            ? false
            : undefined;
      return cmdUninstall(process.cwd(), {
        ...(restoreOpt !== undefined ? { restore: restoreOpt } : {}),
      });
    }
    case 'timeline': {
      const last = values['last'] === undefined ? 30 : Number.parseInt(optString('last') ?? '', 10);
      if (Number.isNaN(last)) usageError('--last must be an integer');
      return cmdTimeline(storeDir, last);
    }
    case 'report': {
      const outOpt = optString('out');
      return cmdReport(storeDir, outOpt ?? './runscope-report.html');
    }
    case 'export': {
      const outOpt = optString('out');
      return cmdExport(storeDir, {
        redact: values['redact'] === true,
        ...(outOpt !== undefined ? { out: outOpt } : {}),
      });
    }
    case 'prune': {
      const days =
        values['days'] === undefined ? undefined : Number.parseInt(optString('days') ?? '', 10);
      if (days !== undefined && Number.isNaN(days)) usageError('--days must be an integer');
      return cmdPrune(storeDir, days);
    }
    case 'data': {
      if (sub === 'delete') {
        return cmdDataDelete(storeDir, {
          all: values['all'] === true,
          yes: values['yes'] === true,
          includeConfig: values['include-config'] === true,
        });
      }
      return usageError('`runscope data` expects `delete --all`');
    }
    case 'exec': {
      const execCwd = optString('cwd');
      if (execCwd === undefined) {
        usageError('`runscope exec` requires --cwd <path>');
      }
      // Everything after `--` is the command; parseArgs puts it in positionals.
      const execCommand = positionals.slice(1);
      return cmdExec(storeDir, execCwd, execCommand);
    }
    default:
      return usageError(`unknown command: ${command}`);
  }
  void sub2;
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      if (error instanceof CliError) {
        console.error(error.message);
        process.exit(error.exitCode);
      }
      console.error(`runscope: ${(error as Error).message}`);
      process.exit(1);
    });
}
