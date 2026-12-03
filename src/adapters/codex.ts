/**
 * P035 RunScope — Codex CLI Hooks adapter (T008).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.1/§4/§7, IMPLEMENTATION_PLAN.md
 * v1.0.0 §5 (P035-T008). Consumes only the frozen contracts in
 * `../core/types.ts` (`RunScopeEvent`, `AdapterResult`,
 * `FORBIDDEN_PERSISTED_FIELDS`), the classifier in
 * `../core/command-classifier.ts`, the path primitives in
 * `../core/path-normalize.ts`, the repo-root lookup in
 * `../core/repo-root.ts`, and the store in `../store/jsonl.ts`.
 * It does not modify any of them.
 *
 * LIVE-HOOK PATH vs SNAPSHOT PATH (read this first):
 * - Live-hook path (`codexHookToEvent`, `runCodexHookMain`): converts
 *   one Codex `PreToolUse` stdin JSON object into one
 *   `runscope.event/v1`. This is the primary path. It was built and
 *   unit-tested against the documented wire format (T001 spike:
 *   `evidence/environment/ADAPTER_SPIKE.md` §1–§2), but it has NOT
 *   been observed firing on a real Codex agent call on this VM: the
 *   installed Codex 0.164.0-alpha.9 lacks `codex-code-mode-host`, so
 *   every shell tool call fails before any hook fires (T008 live
 *   check: 3 `codex exec` runs, 9 synthetic shell calls, 0 hook
 *   events — see `evidence/adapters/codex-live-check.md`).
 *   LIVE-HOOK PATH MUST BE RE-TESTED on a machine with a working
 *   Codex shell host (T013 review item).
 * - ONE-CALL-ONE-EVENT INVARIANT (P035-T008-FIX, PROJECT_BOOK §3.5,
 *   FR-01): one real tool call yields AT MOST ONE event in the
 *   store. `PreToolUse` creates that call's sole event;
 *   `PostToolUse` NEVER creates a second event — it is a no-op
 *   (parsed and validated, then ignored; `runCodexHookMain` still
 *   exits 0 with empty stdout, and nothing is written to the
 *   store). Pre/Post are associated by `tool_use_id` (FR-01), not
 *   by emitting one event each. The original T008 code emitted one
 *   event per hook invocation, so one real call produced two
 *   events: a `cd` then compared against its own Post (a spurious
 *   `CD_NOT_PERSISTED` self-comparison), and two real `pwd` calls
 *   produced four `PATH_PROBE` events (a spurious
 *   `PATH_PROBE_LOOP`). The analyzer is correct as frozen — it can
 *   only judge the event stream it is given — so the duplication
 *   is fixed here, at the adapter, never by weakening the analyzer.
 * - WHY Post CANNOT enrich the Pre event (no-op, not a TODO to
 *   paper over): the frozen `JsonlStore` (`../store/jsonl.ts`) is
 *   append-only — it exposes `appendEvent` / `appendFinding` /
 *   `readEvents` and NO update-by-`tool_call_id` operation, and
 *   `src/store/*` is frozen for this task. A `PostToolUse` therefore
 *   has nowhere to write `exit_code` / `duration_ms` onto the
 *   already-stored Pre event without a store-schema change (a later
 *   task may add one; until then the Pre event keeps
 *   `exit_code: null`, `duration_ms: null`, and the values parsed
 *   from a Post payload are dropped, never persisted — see
 *   `parseCodexHookInput`). A Post arriving with no corresponding
 *   Pre is likewise a no-op and creates no event.
 * - WHY there is no Pre/Post tracker: every Codex hook invocation
 *   runs as its OWN process, so a Pre and its Post NEVER share a
 *   process — an in-process `CodexCallTracker` could never pair
 *   anything on the real hook path (it only ever paired events
 *   inside one test process). The tracker existed only to pair two
 *   events that must not both exist, so it was DELETED in
 *   P035-T008-FIX rather than kept as a same-process helper; do not
 *   reintroduce in-process pairing for the hook path. If a future
 *   store update is added, pairing must be done by
 *   `tool_call_id` lookup in the STORE, across processes.
 * - Snapshot path (`collectWorkspaceSnapshot`,
 *   `listWorkspaceDirectories`): the documented failback (PLAN §5
 *   T008 / PROJECT_BOOK §11). It reads a list of workspace
 *   directories at snapshot time and emits workspace-level events
 *   (`session_id: null`, `session_quality: 'workspace'`,
 *   `tool_call_id: null`, `command_kind: 'UNKNOWN'`). A snapshot
 *   event records that a directory existed in the workspace at that
 *   time — it is NOT an observed shell call, and it never fabricates
 *   a session or a call id.
 *
 * Read-only invariant (PROJECT_BOOK §2.2, §10.8–§10.9):
 * - This module never returns `permissionDecision: "deny"`,
 *   `updatedInput`, or a non-zero exit from a hook, never writes to
 *   the hook input object, never changes cwd / env / sandbox /
 *   approval, and never touches `tool_response` beyond reading an
 *   exit code. `runCodexHookMain` exits 0 with empty stdout on both
 *   success and on ignored input, so Codex always continues the tool
 *   call unchanged. The only write this module ever performs is
 *   appending its own RunScopeEvent to RunScope's own JSONL store.
 *
 * Privacy invariant (PROJECT_BOOK §7.1, §10):
 * - The raw command string is passed to `classifyCommand` in memory
 *   only and dropped immediately afterwards. `stdout`, `stderr`,
 *   `env`, `prompt` and `transcript` are never read into an event.
 *   The produced event contains only the frozen `runscope.event/v1`
 *   fields; `findForbiddenPersistedFields` must return `[]` for it
 *   (asserted in tests).
 *
 * `tool_use_id` missing (PLAN §5 T008 failback): the hook may omit
 * `tool_use_id`. The event then carries `tool_call_id: null`; the
 * session quality stays `'exact'` when a `session_id` is present —
 * quality describes the session id's provenance, and Codex supplies
 * the id directly, so a missing tool-call link does not downgrade it
 * (P035-T013-FIX-05 / F-09; `'inferred'` is reserved for a session
 * id derived from a documented, deterministic link, per types.ts).
 * No pairing is attempted for a missing id: the Pre event stands
 * alone, and a Post with no id is a no-op like any other Post (see
 * the ONE-CALL-ONE-EVENT invariant above). The missing id is never
 * invented.
 */

import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { classifyCommand } from '../core/command-classifier.ts';
import { resolveCwd } from '../core/path-normalize.ts';
import type { PathPlatform } from '../core/path-normalize.ts';
import { findRepoRoot } from '../core/repo-root.ts';
import {
  EVENT_SCHEMA,
  findForbiddenPersistedFields,
} from '../core/types.ts';
import type {
  AdapterResult,
  RunScopeEvent,
} from '../core/types.ts';
import { JsonlStore } from '../store/jsonl.ts';

// ---------------------------------------------------------------------------
// Input shape (loose on purpose: the frozen `CodexHookInput` in types.ts
// requires `session_id` / `tool_use_id` as strings, but a real hook may
// omit `tool_use_id` — and may carry extra fields. This adapter reads
// the wire JSON defensively and never trusts a field's presence.)
// ---------------------------------------------------------------------------

/** Hook event names this adapter handles. Anything else is ignored. */
export const CODEX_HOOK_EVENTS = ['PreToolUse', 'PostToolUse'] as const;

/** Shell tool names this adapter observes. Other tools are ignored. */
export const CODEX_SHELL_TOOLS = ['Bash', 'exec_command'] as const;

export type CodexHookEventName = (typeof CODEX_HOOK_EVENTS)[number];

/**
 * Options for one hook conversion. All optional; defaults are the
 * fail-closed choices (no workspace id guessed, host platform).
 */
export interface CodexAdapterOptions {
  /** Workspace / project id to stamp on events; null when unknown. */
  workspaceId?: string | null;
  /** Base directory relative cwds resolve against. */
  workspaceRoot?: string;
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** Clock override (tests); default `() => new Date()`. */
  now?: () => Date;
}

/** What `parseCodexHookInput` found in one stdin payload. */
export interface CodexHookParsed {
  hookEventName: CodexHookEventName;
  sessionId: string | null;
  toolUseId: string | null;
  toolName: string;
  cwd: unknown;
  command: string | null;
  exitCode: number | null;
  durationMs: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Extract the Bash command string from `tool_input`, in memory only.
 * Codex sends `tool_input: { command: "<shell>" }`; a bare-string
 * `tool_input` is also accepted. Anything else yields null (the event
 * is still produced, classified UNKNOWN — the call happened, only its
 * command form is unknowable). The returned string is never stored.
 */
export function extractCodexCommand(toolInput: unknown): string | null {
  if (typeof toolInput === 'string') return toolInput;
  if (isRecord(toolInput)) {
    const command = toolInput['command'];
    return typeof command === 'string' ? command : null;
  }
  return null;
}

/**
 * Extract an exit code from a PostToolUse payload, if one is present.
 * Checked, in order: top-level `exit_code`, then `tool_response`
 * as an object carrying a numeric `exit_code`. A string
 * `tool_response` is never parsed (its content is output, not a
 * code). Returns null when no numeric code is observable.
 * NOTE (P035-T008-FIX): the extracted value is parsed, never
 * persisted — Post is a no-op (one-call-one-event) and the
 * append-only store offers no update-by-`tool_call_id`; see the
 * module header. This helper stays exported so the wire format
 * remains testable for a future store-update design.
 */
export function extractCodexExitCode(payload: Record<string, unknown>): number | null {
  const top = finiteNumber(payload['exit_code']);
  if (top !== null) return top;
  const response = payload['tool_response'];
  if (isRecord(response)) return finiteNumber(response['exit_code']);
  return null;
}

/**
 * Parse one hook stdin payload (already JSON-parsed) into the fields
 * RunScope reads. Returns `{ kind: 'ignored', reason }` for payloads
 * this adapter must not turn into an event: not an object, not a
 * Pre/Post hook, not a shell tool. Missing `session_id` /
 * `tool_use_id` / `cwd` / command are NOT ignore reasons — they are
 * recorded as null / UNKNOWN (fail-closed, never guessed).
 *
 * NOTE (P035-T008-FIX): a `PostToolUse` payload IS parsed here —
 * `exitCode` / `durationMs` are extracted so the wire format stays
 * documented and testable — but the values are NOT persisted:
 * `codexHookToEvent` ignores every Post (one-call-one-event), and
 * the append-only store offers no update-by-`tool_call_id` to merge
 * them into the Pre event. Parsing without persisting is deliberate.
 */
export function parseCodexHookInput(
  value: unknown,
): { kind: 'parsed'; parsed: CodexHookParsed } | { kind: 'ignored'; reason: string } {
  if (!isRecord(value)) {
    return { kind: 'ignored', reason: 'hook payload is not a JSON object' };
  }
  const hookEventName = value['hook_event_name'];
  if (hookEventName !== 'PreToolUse' && hookEventName !== 'PostToolUse') {
    return {
      kind: 'ignored',
      reason: `unsupported hook_event_name: ${String(hookEventName ?? 'missing')}`,
    };
  }
  const toolName = nonEmptyString(value['tool_name']);
  if (toolName === null) {
    return { kind: 'ignored', reason: 'missing tool_name' };
  }
  if (!(CODEX_SHELL_TOOLS as readonly string[]).includes(toolName)) {
    return { kind: 'ignored', reason: `non-shell tool ignored: ${toolName}` };
  }
  const command = extractCodexCommand(value['tool_input']);
  return {
    kind: 'parsed',
    parsed: {
      hookEventName,
      sessionId: nonEmptyString(value['session_id']),
      toolUseId: nonEmptyString(value['tool_use_id']),
      toolName,
      cwd: value['cwd'],
      command,
      exitCode:
        hookEventName === 'PostToolUse' ? extractCodexExitCode(value) : null,
      durationMs:
        hookEventName === 'PostToolUse'
          ? finiteNumber(value['duration_ms'])
          : null,
    },
  };
}

// ---------------------------------------------------------------------------
// Live-hook path: one PreToolUse payload -> one RunScopeEvent;
// one PostToolUse payload -> ignored (no-op, never a second event).
// One real tool call therefore yields at most one event (P035-T008-FIX).
// ---------------------------------------------------------------------------

/**
 * Convert one Codex hook payload into a `runscope.event/v1` (or
 * `ignored`). Pure except for id/timestamp generation; the input
 * object is only read, never written (asserted in tests).
 *
 * ONE-CALL-ONE-EVENT (P035-T008-FIX): only `PreToolUse` creates an
 * event — the call's sole event. `PostToolUse` is parsed and
 * validated by `parseCodexHookInput` (so a malformed Post is still
 * `ignored` for a stated reason) and then returned as `ignored`
 * with reason `POST_TOOL_USE_NO_EVENT`: it never creates a second
 * event, never writes to the store, and a Post arriving with no
 * corresponding Pre creates nothing either. Its `exit_code` /
 * `duration_ms` are NOT persisted: the frozen store is append-only
 * with no update-by-`tool_call_id` (see module header), so there is
 * nowhere to merge them onto the Pre event; the Pre event keeps
 * `exit_code: null`, `duration_ms: null`.
 *
 * Field mapping (Pre only):
 * - `session_id` present -> `session_quality: 'exact'`; absent ->
 *   null with `'workspace'` (workspace id known) or `'unknown'`.
 *   A missing `tool_use_id` does NOT downgrade this to `'inferred'`
 *   (F-09): quality tracks the session id's provenance, and the id
 *   here is adapter-supplied.
 * - `tool_use_id` present -> `tool_call_id`; absent -> null (no
 *   pairing is attempted — see module header).
 * - `cwd` -> `resolveCwd` + `findRepoRoot`; unresolvable cwd yields
 *   nulls + status, never a guessed path.
 * - command -> `classifyCommand` in memory only; only `command_kind`
 *   / `command_family` are persisted. No command text, output, env,
 *   prompt or transcript ever enters the event.
 * - `os_pid` is always null: hooks do not expose the shell child PID,
 *   and the hook process PID must never be written here.
 * - `sequence` is 0 here; the store assigns the real sequence on
 *   append (`JsonlStore.appendEvent`).
 */
export function codexHookToEvent(
  value: unknown,
  options: CodexAdapterOptions = {},
): AdapterResult {
  const parsed = parseCodexHookInput(value);
  if (parsed.kind === 'ignored') {
    return { kind: 'ignored', reason: parsed.reason };
  }
  const input = parsed.parsed;
  if (input.hookEventName === 'PostToolUse') {
    return {
      kind: 'ignored',
      reason:
        'PostToolUse does not create an event: one tool call yields at most one event, created by its PreToolUse (Post exit_code/duration_ms cannot be merged — the store is append-only with no update-by-tool_call_id)',
    };
  }
  const now = options.now ?? (() => new Date());
  const classification =
    input.command === null
      ? { kind: 'UNKNOWN' as const, family: 'unknown' as const }
      : classifyCommand(input.command);
  const normalized = resolveCwd(input.cwd, {
    ...(options.workspaceRoot !== undefined
      ? { baseDir: options.workspaceRoot }
      : {}),
    ...(options.platform !== undefined ? { platform: options.platform } : {}),
  });
  const repo =
    normalized.cwd === null
      ? { repo_root: null, repo_root_status: 'unavailable' as const }
      : findRepoRoot(
          normalized.cwd,
          options.platform !== undefined ? { platform: options.platform } : {},
        );
  const workspaceId = options.workspaceId ?? null;
  // F-09 (P035-T013-FIX-05): session quality describes the provenance
  // of the *session id*, not the tool-call link. Codex supplies
  // `session_id` directly, so a present session id is always `exact`
  // (types.ts: `exact` = adapter supplied a session id it owns). A
  // missing `tool_use_id` only degrades `tool_call_id` to null; it
  // says nothing about the session binding, so it must not downgrade
  // the session quality to `inferred` (reserved for a session id
  // derived from a documented, deterministic link).
  let sessionQuality: RunScopeEvent['session_quality'];
  if (input.sessionId !== null) {
    sessionQuality = 'exact';
  } else {
    sessionQuality = workspaceId !== null ? 'workspace' : 'unknown';
  }
  const event: RunScopeEvent = {
    schema: EVENT_SCHEMA,
    event_id: randomUUID(),
    timestamp: now().toISOString(),
    adapter: 'codex',
    workspace_id: workspaceId,
    session_id: input.sessionId,
    session_quality: sessionQuality,
    tool_call_id: input.toolUseId,
    execution_id: randomUUID(),
    os_pid: null,
    cwd: normalized.cwd,
    cwd_key: normalized.cwd_key,
    cwd_status: normalized.cwd_status,
    repo_root: repo.repo_root,
    repo_root_status: repo.repo_root_status,
    command_kind: classification.kind,
    command_family: classification.family,
    exit_code: input.exitCode,
    duration_ms: input.durationMs,
    sequence: 0,
  };
  // Defence in depth: never let a forbidden field reach the store,
  // even if a future edit adds one by mistake.
  const forbidden = findForbiddenPersistedFields(
    event as unknown as Record<string, unknown>,
  );
  if (forbidden.length > 0) {
    return {
      kind: 'ignored',
      reason: `event carries forbidden field(s): ${forbidden.join(', ')}`,
    };
  }
  return { kind: 'event', event };
}

/**
 * Parse hook stdin text (one JSON object) and convert it, as
 * `codexHookToEvent` does. Invalid JSON is `ignored`, never fatal:
 * a hook must never block Codex because its input was malformed.
 */
export function codexHookStdinToEvent(
  stdinText: string,
  options: CodexAdapterOptions = {},
): AdapterResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdinText) as unknown;
  } catch {
    return { kind: 'ignored', reason: 'hook stdin is not valid JSON' };
  }
  return codexHookToEvent(parsed, options);
}

// ---------------------------------------------------------------------------
// Snapshot path (failback): workspace-level timeline, no session faked.
// ---------------------------------------------------------------------------

export interface SnapshotOptions {
  /** Workspace / project id to stamp; null when unknown. */
  workspaceId?: string | null;
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** Clock override (tests); default `() => new Date()`. */
  now?: () => Date;
}

/**
 * Build one workspace-level event per directory in `directories`.
 * Every event has `session_id: null`, `session_quality: 'workspace'`,
 * `tool_call_id: null`, `os_pid: null`, `command_kind: 'UNKNOWN'`,
 * `command_family: 'unknown'`, `exit_code: null`, `duration_ms: null`
 * — a snapshot observes that a directory exists, not a shell call.
 * Unresolvable entries still produce an event with `cwd: null` and
 * the resolution status, so a missing workspace directory is visible
 * instead of silently dropped. `sequence` is 0; the store assigns
 * the real sequence on append. The input array is never mutated.
 */
export function collectWorkspaceSnapshot(
  directories: readonly string[],
  options: SnapshotOptions = {},
): RunScopeEvent[] {
  const now = options.now ?? (() => new Date());
  const timestamp = now().toISOString();
  const workspaceId = options.workspaceId ?? null;
  return directories.map((dir) => {
    const normalized = resolveCwd(
      dir,
      options.platform !== undefined ? { platform: options.platform } : {},
    );
    const repo =
      normalized.cwd === null
        ? { repo_root: null, repo_root_status: 'unavailable' as const }
        : findRepoRoot(
            normalized.cwd,
            options.platform !== undefined ? { platform: options.platform } : {},
          );
    return {
      schema: EVENT_SCHEMA,
      event_id: randomUUID(),
      timestamp,
      adapter: 'codex',
      workspace_id: workspaceId,
      session_id: null,
      session_quality: 'workspace',
      tool_call_id: null,
      execution_id: randomUUID(),
      os_pid: null,
      cwd: normalized.cwd,
      cwd_key: normalized.cwd_key,
      cwd_status: normalized.cwd_status,
      repo_root: repo.repo_root,
      repo_root_status: repo.repo_root_status,
      command_kind: 'UNKNOWN',
      command_family: 'unknown',
      exit_code: null,
      duration_ms: null,
      sequence: 0,
    } satisfies RunScopeEvent;
  });
}

/**
 * List the directories a snapshot covers: the workspace root itself
 * plus its immediate subdirectories (at most `maxEntries`, default
 * 64, root first). This is a directory listing, not a session — it
 * answers "which cwds exist in this workspace right now", which is
 * all the snapshot path can truthfully claim. Throws only on an
 * unreadable root (the caller reports it; a snapshot must not invent
 * entries for a root it cannot read).
 */
export function listWorkspaceDirectories(
  workspaceRoot: string,
  options: { maxEntries?: number } = {},
): string[] {
  const maxEntries = options.maxEntries ?? 64;
  const entries = readdirSync(workspaceRoot, { withFileTypes: true });
  // Sorted by name: deterministic order regardless of filesystem order.
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const dirs: string[] = [workspaceRoot];
  for (const entry of entries) {
    if (dirs.length >= maxEntries) break;
    // `.git` is repository metadata, not a working directory.
    if (entry.name === '.git') continue;
    if (entry.isDirectory()) dirs.push(join(workspaceRoot, entry.name));
  }
  return dirs;
}

// ---------------------------------------------------------------------------
// Hook entrypoint: what Codex actually invokes.
// ---------------------------------------------------------------------------

export interface RunCodexHookOptions extends CodexAdapterOptions {
  /**
   * Directory of the RunScope JSONL store. When omitted, the event
   * is built and validated but not persisted (dry-run / test mode).
   */
  storeDir?: string;
}

export interface RunCodexHookResult {
  status: 'event' | 'ignored';
  reason?: string;
  /** The stored event (with store-assigned sequence) when persisted. */
  storedEvent?: RunScopeEvent;
}

/**
 * Run one hook invocation from its stdin text. Reads nothing else,
 * writes nothing except (when `storeDir` is set and the payload is a
 * `PreToolUse`) one RunScope event to RunScope's own store. A
 * `PostToolUse` is a no-op by design (one-call-one-event; see module
 * header): it returns `{ status: 'ignored' }` and writes nothing,
 * whether or not a corresponding Pre was ever seen. Never throws for
 * bad input: malformed or ignored payloads return
 * `{ status: 'ignored' }` so the caller can exit 0 silently and
 * Codex continues the tool call unchanged.
 * The caller (the `import.meta.url` guard below) is responsible for
 * the process exit code and for keeping stdout empty.
 */
export async function runCodexHookMain(
  stdinText: string,
  options: RunCodexHookOptions = {},
): Promise<RunCodexHookResult> {
  const result = codexHookStdinToEvent(stdinText, options);
  if (result.kind === 'ignored') {
    return { status: 'ignored', reason: result.reason };
  }
  if (options.storeDir === undefined) {
    return { status: 'event', storedEvent: result.event };
  }
  const store = new JsonlStore(options.storeDir);
  const stored = await store.appendEvent(result.event);
  return { status: 'event', storedEvent: stored };
}

// ---------------------------------------------------------------------------
// Executable guard: `node src/adapters/codex.ts` IS the hook command.
// Codex invokes it with the hook JSON on stdin; the store directory
// comes from `RUNSCOPE_STORE_DIR` (unset = validate-only, no write).
// Stdout stays empty and the process exits 0 in all cases, so the
// hook can never block, rewrite, or add context to a tool call.
// A failure to persist the event is reported on stderr (F-13) so the
// lost event leaves a diagnostic instead of vanishing silently.
// ---------------------------------------------------------------------------

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let stdinText = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    stdinText += chunk;
  });
  process.stdin.on('end', () => {
    const storeDir = process.env['RUNSCOPE_STORE_DIR'];
    const workspaceRoot = process.env['RUNSCOPE_WORKSPACE_ROOT'];
    const workspaceId = process.env['RUNSCOPE_WORKSPACE_ID'];
    runCodexHookMain(stdinText, {
      ...(storeDir !== undefined ? { storeDir } : {}),
      ...(workspaceRoot !== undefined ? { workspaceRoot } : {}),
      ...(workspaceId !== undefined ? { workspaceId } : {}),
    })
      .then(() => process.exit(0))
      .catch((error: unknown) => {
        // F-13: the hook must never block Codex (exit 0, stdout empty),
        // but a lost event must leave a diagnostic. A store failure
        // (e.g. an unwritable store directory) is reported on stderr
        // only; the hook payload itself is never printed.
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`runscope codex hook: failed to persist event: ${message}\n`);
        process.exit(0);
      });
  });
}
