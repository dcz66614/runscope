# P035 RunScope — 终审源码审查包第 1 部分（REVIEW_PACK_01.md）

> 本文件是终审第 3 轮的真实源码审查包（不是草稿结构）。终审在同一立项对话提交，只有 `FINAL_VERDICT: PASS` 才能发布；每条 GPT 消息末尾按工厂规则附加 Drive 插件尾句。

## 1. 包说明

- 版本：`0.1.0`，状态：`RC`（发布候选），最终冻结 **rc4**；冻结基线 `5f0d924`；内容冻结 commit 与打包 commit 见 `REVIEW_INDEX.md` §1 与 §10。
- 本包覆盖 `RELEASE_MANIFEST.json` 的 30 个源码文件中的 第 1–15 个（另一半见 `REVIEW_PACK_02.md`）；两部分合计 30/30，与 manifest 的 `source_file_count` 一致。
- 每个文件：完整源码 + 路径 + SHA-256 + 字节数，以 `--- START FILE: <path> ---` / `--- END FILE: <path> ---` 标明边界。源码块用 4 反引号围栏（当前 30 个源码文件均不含 3 反引号围栏）。
- 核对方法：按路径取文件算 SHA-256，与本包及 `RELEASE_MANIFEST.json` 所列逐项比对；或解包 `release/runscope-0.1.0-rc4.zip` 后 `sha256sum -c SHA256SUMS`（包内校验和全过）。源码树指纹 `git ls-files -s src tests integrations | sha256sum` = `8dfc39f86b0b1965a2083d96ae9c95e1929998e767851f45d634c618c7980cf5`。
- R2 旧包 `REVIEW_PACK_01.md` / `REVIEW_PACK_02.md`（41 个文件，含已删除的 OpenCode 适配器）已被本文件取代；R2 裁决的 P1-R1-02 与 FIX-R2-03 移出决定的状态见 `REVIEW_INDEX.md` §3 与 §10、`LIMITATIONS.md` §2、规格修订 `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`。

## 2. 文件清单（本部分）

| # | 路径 | SHA-256 | 字节 |
|---|---|---|---|
| 1 | `src/adapters/codex.ts` | `59faa4857d8ff1ce3f73f65792bd464617e58a8f64c3a18446c620df7992cd60` | 25733 |
| 2 | `src/cli.ts` | `46b98f96ab5e51373c3fb9b50342ef611ec037daea213348da7bf4a6b25c7f91` | 40077 |
| 3 | `src/core/analyzer.ts` | `d2fdd162cf177f76ee95fb1074999e47f38cf128dee8a34c7c6dc1d3bf5c6085` | 17252 |
| 4 | `src/core/command-classifier.ts` | `1aa6ec12e63ddc65fa940e74c10e114109e2bdfda3943e8a3295b9ec88103feb` | 10604 |
| 5 | `src/core/path-normalize.ts` | `2be793a672208a0b97be1070c1ad34168246736b2959cd607f0cb83d2286783f` | 9120 |
| 6 | `src/core/repo-root.ts` | `aa47cab9e3e587ee9be2a96a8ddf318d7486bce0fae92a5ce6686ad9fff75295` | 13584 |
| 7 | `src/core/transition.ts` | `ca6c72f135a8019f114fb73456770dc0ed24c3799a62ffdda7b668e8bd8c9150` | 6233 |
| 8 | `src/core/types.ts` | `8ccd23e4b35197f6de731a32c36d8abdc55c5d7310380c74f74e0c396b76e6ac` | 12927 |
| 9 | `src/report/html.ts` | `3c0af31c69db89756db35b88c881ec16dfd0d6279b9eebc148dbad411515cb5d` | 14345 |
| 10 | `src/report/timeline.ts` | `fc0d56ff8025d7d4d37a2ea9bf0ba2dfa3205579c76ced7666a2b26ebbb8b019` | 7538 |
| 11 | `src/store/config.ts` | `fa7b3a000f8c5840272bdefa959bc64934f2c448f23e5d294cd322662cef6b24` | 3528 |
| 12 | `src/store/jsonl.ts` | `693c9922d0ee3881fd7be35f0d927e4a168f5d1cc47c56975d4d1b80a5941435` | 35783 |
| 13 | `src/store/retention.ts` | `a5ec47ea145b2fa044433f84e44a2a6859d4f6e2fe50ab554ed8129988288977` | 8295 |
| 14 | `tests/fixture-loader.ts` | `859b6a882393020af3c4c3f360bdcab776cf3f38d728d3c61f1bf5ac12fa0930` | 3046 |
| 15 | `tests/fixtures/report/events.json` | `eb5201216abc49a7976c625d2bbc32dbd3f9f4ab70cd3c3b67518cc54af7cfd5` | 5681 |

## 3. 完整源码

### 1. `src/adapters/codex.ts`

- SHA-256：`59faa4857d8ff1ce3f73f65792bd464617e58a8f64c3a18446c620df7992cd60`
- 字节：25733

--- START FILE: src/adapters/codex.ts (SHA-256: 59faa4857d8ff1ce3f73f65792bd464617e58a8f64c3a18446c620df7992cd60) ---
````typescript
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
````
--- END FILE: src/adapters/codex.ts ---

### 2. `src/cli.ts`

- SHA-256：`46b98f96ab5e51373c3fb9b50342ef611ec037daea213348da7bf4a6b25c7f91`
- 字节：40077

--- START FILE: src/cli.ts (SHA-256: 46b98f96ab5e51373c3fb9b50342ef611ec037daea213348da7bf4a6b25c7f91) ---
````typescript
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
 */
export function isRunScopeHookCommand(command: unknown): boolean {
  return (
    typeof command === 'string' &&
    command.includes('RUNSCOPE_STORE_DIR') &&
    (command.includes('adapters/codex.ts') ||
      command.includes('adapters/codex.js') ||
      command.includes('adapters\\codex.ts') ||
      command.includes('adapters\\codex.js'))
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
````
--- END FILE: src/cli.ts ---

### 3. `src/core/analyzer.ts`

- SHA-256：`d2fdd162cf177f76ee95fb1074999e47f38cf128dee8a34c7c6dc1d3bf5c6085`
- 字节：17252

--- START FILE: src/core/analyzer.ts (SHA-256: d2fdd162cf177f76ee95fb1074999e47f38cf128dee8a34c7c6dc1d3bf5c6085) ---
````typescript
/**
 * P035 RunScope — path-continuity analyzer (T006).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.4–§3.5, IMPLEMENTATION_PLAN.md
 * v1.0.0 §5 (P035-T006). Consumes only the frozen contract in
 * `./types.ts` (`RULES`, `isReliableSessionQuality`, finding / evidence
 * types), the path primitives in `./path-normalize.ts` (`makeCwdKey`)
 * and the classifier in `./transition.ts`; it does not modify them.
 *
 * The analyzer is a PURE function: input `RunScopeEvent[]`, output
 * `{ transitions, findings }`. No I/O, no shell, no network, no LLM,
 * no probabilistic scoring. Every number it uses comes from `RULES`
 * — the threshold numbers never appear as code literals in this file.
 *
 * Ordering (documented choice): the caller guarantees time order, but
 * the analyzer defensively sorts a COPY of the input by
 * (`timestamp`, `sequence`) before grouping, so an out-of-order batch
 * is analyzed in true call order instead of being rejected. The input
 * array and its events are never mutated. An unparseable timestamp
 * sorts as epoch 0 (the frozen schema guarantees ISO-8601; this is a
 * fail-closed fallback, not a second date parser).
 *
 * Grouping:
 * - Reliable session: `session_quality` is `exact` / `inferred` AND
 *   `session_id` is non-empty → grouped by `session_id`. Only these
 *   groups can produce session-level findings.
 * - Otherwise, when `workspace_id` is non-empty → grouped by
 *   `workspace_id` as a timeline-only group: transitions are computed
 *   (the path trail is still useful), but NO session-level finding is
 *   ever produced — even if a full probe run lines up in one workspace.
 * - Otherwise (no reliable session AND no workspace): the event
 *   participates in NEITHER transition nor finding computation. Its
 *   transition state is UNRESOLVED by definition — no relation can be
 *   computed for an event that belongs to no timeline — and no
 *   `TransitionRecord` is emitted for it. (T006 card wording:
 *   "不参与 transition/finding 计算（transition 记 UNRESOLVED）".)
 *
 * Session anchor (PROJECT_BOOK §3.4): per reliable-session group, the
 * `cwd_key` of the FIRST event with a non-empty `cwd`. When the caller
 * passes an explicit `workspaceRoot`, that root (as a `cwd_key`) is the
 * anchor for EVERY group instead. Returning to the anchor is an
 * `ANCHOR_RETURN` transition (a fact, info-level by nature).
 *
 * Findings — only `CD_NOT_PERSISTED` and `PATH_PROBE_LOOP` are ever
 * emitted, both for reliable sessions only, both with the MINIMAL
 * witness `event_ids` (see each rule). `REPO_SWITCH` / `ANCHOR_RETURN`
 * are transition-only by design (documented decision): PROJECT_BOOK
 * §3.5 C says they are facts, "不自动判为错误"; emitting an `info`
 * finding for every switch would duplicate the transition record and
 * inflate finding counts. Timeline / HTML layers (T010/T011) read the
 * transition records for these facts.
 *
 * CD_NOT_PERSISTED — severity `warning`. Reason: unlike a plain
 * directory change (a fact, never alarmed on), this is a directly
 * observed LOSS of the agent's stated directory intent — the `cd`
 * call's effect did not survive to the next call — which is the exact
 * precondition for follow-on work landing in the wrong directory.
 * It stays `warning`, not an error, because the fact alone is not a
 * fault (PROJECT_BOOK §3.5 A: a single-call `cd` scope may be
 * intentional; only follow-on probe loops escalate it). Rule: in one
 * reliable session, a `CD_INTENT` event whose IMMEDIATELY NEXT event
 * in the same group has the same `cwd_key` as the `cd` event itself
 * (i.e. the next call still starts from the pre-`cd` base cwd).
 * The classifier has already guaranteed only recognized literal
 * syntax is `CD_INTENT`; the analyzer never parses command text.
 * Evidence: `CdNotPersistedEvidence` (`base_cwd` = the `cd` event's
 * cwd, `next_cwd` = the next event's cwd, `recognized_syntax: true`).
 * `event_ids` = [cd event, next event]. A `cd` event with no next
 * event, or with a null cwd / null next cwd, produces no finding
 * (the comparison cannot be made — fail closed).
 *
 * PATH_PROBE_LOOP — severity `warning` (per PROJECT_BOOK §7.2).
 * Rule (PROJECT_BOOK §3.5 B, constants from `RULES`): in one reliable
 * session, a run of CONSECUTIVE `PATH_PROBE` events (no non-probe
 * event in between) containing a window of
 * `RULES.PATH_PROBE_LOOP.min_consecutive_probes` probes, all with the
 * same non-null `cwd_key`, spanning at most
 * `RULES.PATH_PROBE_LOOP.max_window_seconds` seconds from first to
 * last probe. Evidence: `ProbeLoopEvidence` (`probe_count` = probes
 * in the emitted window, `window_seconds` = first-to-last span,
 * `same_cwd: true`). `event_ids` = exactly the probes of the emitted
 * window. A run longer than the minimum produces exactly ONE finding:
 * windows slide forward inside the run and the FIRST window that
 * satisfies the rule is emitted (so a run whose first probes span too
 * long, or change cwd, can still trigger on a later window — but never
 * twice). A run with no satisfying window produces no finding.
 */

import {
  FINDING_SCHEMA,
  RULES,
  isReliableSessionQuality,
} from './types.ts';
import type {
  CdNotPersistedEvidence,
  ProbeLoopEvidence,
  RunScopeEvent,
  RunScopeFinding,
} from './types.ts';
import { detectPlatform, makeCwdKey } from './path-normalize.ts';
import type { PathPlatform } from './path-normalize.ts';
import { classifyTransition } from './transition.ts';
import type { TransitionRecord } from './transition.ts';

/** Caller options for the analyzer. */
export interface AnalyzerOptions {
  /**
   * Explicit workspace root: when set, it is the session anchor for
   * every group, overriding each session's first resolved cwd
   * (PROJECT_BOOK §3.4: "如果配置了显式 workspace root，则以配置为准").
   * Interpreted as an absolute path; compared by `cwd_key`.
   */
  workspaceRoot?: string | null;
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /**
   * Overrides for the frozen PATH_PROBE_LOOP thresholds, taken from
   * the stored config `analysis.*` (T013 F-08; the CLI passes them
   * for timeline/report). Each is honoured only when valid —
   * `probeLoopMinCount`: integer >= 2, `probeLoopMaxGapSeconds`:
   * finite > 0 — and an invalid override falls back to the frozen
   * RULES value (fail-closed: a bad value can never loosen the rule
   * below its floor or disable it). `probeLoopConsecutiveOnly:
   * false` counts probes across intervening non-probe calls; `true`
   * (default) is the frozen consecutive-only run semantics.
   */
  probeLoopMinCount?: number;
  probeLoopMaxGapSeconds?: number;
  probeLoopConsecutiveOnly?: boolean;
}

/** Analyzer output: the full path trail plus the rule findings. */
export interface AnalysisResult {
  transitions: TransitionRecord[];
  findings: RunScopeFinding[];
}

/** Internal: one group of events sharing one timeline. */
interface EventGroup {
  /** Reliable session id, or null for a workspace timeline group. */
  sessionId: string | null;
  workspaceId: string | null;
  /** True only for reliable-session groups (findings allowed). */
  reliable: boolean;
  events: RunScopeEvent[];
}

/**
 * Grouping key for one event, or `null` when the event belongs to no
 * timeline (no reliable session AND no workspace). Exported for the
 * timeline layer and tests; the rule is the one in the module header.
 */
export function groupKeyForEvent(
  event: RunScopeEvent,
): { kind: 'session' | 'workspace'; key: string } | null {
  if (
    isReliableSessionQuality(event.session_quality) &&
    event.session_id !== null &&
    event.session_id !== ''
  ) {
    return { kind: 'session', key: event.session_id };
  }
  if (event.workspace_id !== null && event.workspace_id !== '') {
    return { kind: 'workspace', key: event.workspace_id };
  }
  return null;
}

/** Parse an ISO-8601 timestamp to epoch ms; `null` when unparseable. */
function parseTimestampMs(timestamp: string): number | null {
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * The anchor `cwd_key` for a group: the explicit workspace root when
 * configured, else the `cwd_key` of the group's first event with a
 * non-empty `cwd` (`null` when the group has no resolved cwd at all).
 */
function anchorCwdKeyForGroup(
  group: EventGroup,
  options: AnalyzerOptions,
  platform: PathPlatform,
): string | null {
  if (options.workspaceRoot !== null && options.workspaceRoot !== undefined) {
    return makeCwdKey(options.workspaceRoot, platform);
  }
  for (const event of group.events) {
    if (event.cwd !== null && event.cwd !== '') {
      return event.cwd_key ?? makeCwdKey(event.cwd, platform);
    }
  }
  return null;
}

/** Deterministic finding id: rule + first witness event id. */
function findingId(ruleId: string, firstEventId: string): string {
  return `finding_${ruleId}_${firstEventId}`;
}

/** Resolved PATH_PROBE_LOOP thresholds: config overrides over the frozen RULES. */
interface ProbeLoopThresholds {
  minProbes: number;
  maxWindowSeconds: number;
  consecutiveOnly: boolean;
}

/**
 * Session-level findings for one reliable group. Transitions are
 * computed by the caller for every group; this function is only
 * invoked for reliable groups (workspace groups never reach it).
 */
function findingsForReliableGroup(
  group: EventGroup,
  thresholds: ProbeLoopThresholds,
): RunScopeFinding[] {
  const findings: RunScopeFinding[] = [];
  const { events } = group;

  // --- CD_NOT_PERSISTED: each CD_INTENT vs its immediate successor. --
  for (let i = 0; i < events.length; i += 1) {
    const cdEvent = events[i];
    if (cdEvent === undefined || cdEvent.command_kind !== 'CD_INTENT') {
      continue;
    }
    const nextEvent = events[i + 1];
    if (nextEvent === undefined) {
      continue; // No next call: nothing to compare against.
    }
    // Fail closed: either cwd unknown means the comparison cannot be
    // made, so no finding — never claim persistence failed on a guess.
    if (
      cdEvent.cwd === null ||
      nextEvent.cwd === null ||
      cdEvent.cwd_key === null ||
      nextEvent.cwd_key === null ||
      cdEvent.cwd_key !== nextEvent.cwd_key
    ) {
      continue;
    }
    const evidence: CdNotPersistedEvidence = {
      base_cwd: cdEvent.cwd,
      next_cwd: nextEvent.cwd,
      recognized_syntax: true,
    };
    findings.push({
      schema: FINDING_SCHEMA,
      finding_id: findingId('CD_NOT_PERSISTED', cdEvent.event_id),
      rule_id: 'CD_NOT_PERSISTED',
      severity: 'warning',
      session_id: group.sessionId,
      event_ids: [cdEvent.event_id, nextEvent.event_id],
      cwd: cdEvent.cwd,
      evidence,
      confidence: 'deterministic_rule',
      message:
        '同一可靠 session 中一次 cd 调用未延续到下一次调用：下一次调用仍从 cd 前的目录开始。',
    });
  }

  // --- PATH_PROBE_LOOP: maximal consecutive-probe runs, first window. -
  const { minProbes, maxWindowSeconds, consecutiveOnly } = thresholds;
  const emitForRun = (run: RunScopeEvent[]): void => {
    // Slide a minProbes-wide window through the run; emit for the
    // FIRST window that satisfies the rule, then stop (one finding
    // per run, however long the run is).
    for (let w = 0; w + minProbes <= run.length; w += 1) {
      const window = run.slice(w, w + minProbes);
      const first = window[0];
      const last = window[window.length - 1];
      if (first === undefined || last === undefined) continue;
      const firstKey = first.cwd_key;
      if (firstKey === null) continue;
      let sameCwd = true;
      for (const probe of window) {
        if (probe.cwd_key === null || probe.cwd_key !== firstKey) {
          sameCwd = false;
          break;
        }
      }
      if (!sameCwd) continue;
      const firstMs = parseTimestampMs(first.timestamp);
      const lastMs = parseTimestampMs(last.timestamp);
      if (firstMs === null || lastMs === null) continue;
      const windowSeconds = (lastMs - firstMs) / 1000;
      if (windowSeconds < 0 || windowSeconds > maxWindowSeconds) continue;
      const evidence: ProbeLoopEvidence = {
        probe_count: window.length,
        window_seconds: windowSeconds,
        same_cwd: true,
      };
      findings.push({
        schema: FINDING_SCHEMA,
        finding_id: findingId('PATH_PROBE_LOOP', first.event_id),
        rule_id: 'PATH_PROBE_LOOP',
        severity: 'warning',
        session_id: group.sessionId,
        event_ids: window.map((probe) => probe.event_id),
        cwd: first.cwd,
        evidence,
        confidence: 'deterministic_rule',
        message: `同一可靠 session 在同一目录连续执行了 ${window.length} 次路径探测。`,
      });
      return; // One finding per maximal run.
    }
  };
  // Split the group into probe runs: with consecutiveOnly (the frozen
  // default) a non-probe call ends the run; otherwise the run is every
  // probe in the group, in order (F-08 config override).
  let currentRun: RunScopeEvent[] = [];
  const flushRun = (): void => {
    if (currentRun.length > 0) emitForRun(currentRun);
    currentRun = [];
  };
  for (const event of events) {
    if (event.command_kind === 'PATH_PROBE') {
      currentRun.push(event);
    } else if (consecutiveOnly) {
      flushRun();
    }
  }
  flushRun();

  // Findings are emitted in witness order (by first witness event) so
  // output order is deterministic and follows the timeline.
  const indexOf = new Map(events.map((event, i) => [event.event_id, i]));
  findings.sort((a, b) => {
    const aIndex = indexOf.get(a.event_ids[0] ?? '') ?? 0;
    const bIndex = indexOf.get(b.event_ids[0] ?? '') ?? 0;
    return aIndex - bIndex;
  });
  return findings;
}

/**
 * Analyze one batch of events. Pure function: sorts a copy of the
 * input by (`timestamp`, `sequence`), groups it (reliable session →
 * `session_id`; otherwise `workspace_id`; otherwise excluded), records
 * one transition per adjacent pair inside each group, and emits
 * session-level findings for reliable groups only. The PATH_PROBE_LOOP
 * thresholds come from the frozen RULES unless `options` carries
 * config overrides (see `AnalyzerOptions`; T013 F-08).
 *
 * The input array and its events are never mutated.
 */
export function analyzeEvents(
  events: readonly RunScopeEvent[],
  options: AnalyzerOptions = {},
): AnalysisResult {
  const platform = options.platform ?? detectPlatform();

  // Config thresholds (T013 F-08): honour an override only when it is
  // valid; anything else falls back to the frozen RULES value.
  const thresholds: ProbeLoopThresholds = {
    minProbes:
      options.probeLoopMinCount !== undefined &&
      Number.isInteger(options.probeLoopMinCount) &&
      options.probeLoopMinCount >= 2
        ? options.probeLoopMinCount
        : RULES.PATH_PROBE_LOOP.min_consecutive_probes,
    maxWindowSeconds:
      options.probeLoopMaxGapSeconds !== undefined &&
      Number.isFinite(options.probeLoopMaxGapSeconds) &&
      options.probeLoopMaxGapSeconds > 0
        ? options.probeLoopMaxGapSeconds
        : RULES.PATH_PROBE_LOOP.max_window_seconds,
    consecutiveOnly: options.probeLoopConsecutiveOnly ?? true,
  };

  // Defensive sort on a copy: true call order, stable for full ties.
  const sorted = [...events].sort((a, b) => {
    const aMs = parseTimestampMs(a.timestamp) ?? 0;
    const bMs = parseTimestampMs(b.timestamp) ?? 0;
    if (aMs !== bMs) return aMs - bMs;
    return a.sequence - b.sequence;
  });

  // Group, preserving first-appearance order of groups.
  const groups: EventGroup[] = [];
  const groupByKey = new Map<string, EventGroup>();
  for (const event of sorted) {
    const groupKey = groupKeyForEvent(event);
    if (groupKey === null) continue; // No timeline: no transition/finding.
    const mapKey = `${groupKey.kind}:${groupKey.key}`;
    let group = groupByKey.get(mapKey);
    if (group === undefined) {
      group = {
        sessionId: groupKey.kind === 'session' ? groupKey.key : null,
        workspaceId:
          groupKey.kind === 'workspace' ? groupKey.key : event.workspace_id,
        reliable: groupKey.kind === 'session',
        events: [],
      };
      groupByKey.set(mapKey, group);
      groups.push(group);
    }
    group.events.push(event);
  }

  const transitions: TransitionRecord[] = [];
  const findings: RunScopeFinding[] = [];
  for (const group of groups) {
    const anchor = anchorCwdKeyForGroup(group, options, platform);
    for (let i = 1; i < group.events.length; i += 1) {
      const prev = group.events[i - 1];
      const next = group.events[i];
      if (prev === undefined || next === undefined) continue;
      transitions.push({
        from_event_id: prev.event_id,
        to_event_id: next.event_id,
        transition: classifyTransition(prev, next, anchor, { platform }),
        from_cwd: prev.cwd,
        to_cwd: next.cwd,
        session_id: group.sessionId,
        workspace_id: group.workspaceId,
      });
    }
    if (group.reliable) {
      findings.push(...findingsForReliableGroup(group, thresholds));
    }
  }
  return { transitions, findings };
}
````
--- END FILE: src/core/analyzer.ts ---

### 4. `src/core/command-classifier.ts`

- SHA-256：`1aa6ec12e63ddc65fa940e74c10e114109e2bdfda3943e8a3295b9ec88103feb`
- 字节：10604

--- START FILE: src/core/command-classifier.ts (SHA-256: 1aa6ec12e63ddc65fa940e74c10e114109e2bdfda3943e8a3295b9ec88103feb) ---
````typescript
/**
 * P035 RunScope — command classifier (T005).
 *
 * Classifies one transient command string into `{ kind, family }` using
 * only the restricted syntax of PROJECT_BOOK.md v1.0.0 §3.5. It is NOT a
 * shell parser: there is no AST, no variable expansion, no command
 * substitution, no pipeline / redirection / multi-line handling, and no
 * execution. Anything outside the strict forms below is `UNKNOWN` (could
 * not be determined) or `OTHER` (a simple command that is neither a probe
 * nor a `cd` intent). Fail-closed by design: when in doubt, do not claim
 * `PATH_PROBE` or `CD_INTENT`.
 *
 * Recognized forms (after trimming leading/trailing whitespace):
 *
 * - `PATH_PROBE` — exactly one of, with no arguments:
 *   `pwd`, `pwd -P`, `Get-Location`, `gl`, `ls`, `dir`, `Get-ChildItem`.
 *   Any extra argument (`ls /some/path`, `pwd -L`) is not a probe.
 * - `CD_INTENT` — exactly one of:
 *   POSIX `cd <literal-path>` or `cd -- <literal-path>`;
 *   PowerShell `Set-Location <literal-path>` or
 *   `Push-Location <literal-path>`.
 *
 * A "literal path" is a single whitespace-free token that contains no
 * quote, variable/substitution marker, glob character, comment marker,
 * or leading `~` (tilde expansion). A leading `-` is rejected unless it
 * follows `--` (POSIX `cd` only). A trailing backslash is rejected
 * except on a Windows drive-absolute (`C:\...`) or UNC (`\\server\share`)
 * path, where it is part of the path itself.
 *
 * Case rules (no shell is known from the string alone, so the rules are
 * split by where the name can only mean one thing):
 * - `pwd`, `ls`, `cd`, `dir` match case-SENSITIVELY (POSIX). `PWD`,
 *   `CD`, `LS`, `DIR` are not recognized — the task card pins this for
 *   POSIX. (`dir` is also a POSIX coreutils command, so exact case is
 *   the fail-closed choice.)
 * - `Get-Location`, `gl`, `Get-ChildItem`, `Set-Location`,
 *   `Push-Location` match case-INSENSITIVELY, because PowerShell itself
 *   is case-insensitive and these names have no POSIX counterpart. The
 *   returned family is always the canonical allowlist spelling.
 *
 * Kind / family split for unrecognized input:
 * - Empty, blank, or non-string input -> `UNKNOWN` / `unknown`.
 * - Input containing complex shell syntax (operators, redirections,
 *   pipes, `;`, `&`, `$`, backticks, glob characters, brackets,
 *   braces, parens, a `#` comment token, or an embedded newline/CR)
 *   -> `UNKNOWN`, with the family of the first word when it is a known
 *   command word, else `unknown`.
 * - A simple single command whose first word is known but whose form
 *   does not match a strict probe / cd form (extra arguments, bare
 *   `cd`, `pwd -L`, quoted paths, `~` paths, ...) -> `OTHER` with that
 *   word's family.
 * - A simple single command whose first word is not on the allowlist
 *   (`git status`, `npm test`, ...) -> `OTHER` / `other`.
 *
 * Purity / privacy (PROJECT_BOOK §10; PLAN §0.1 rule 5): this module is
 * a pure in-memory function. It imports no `fs`, `child_process`, or
 * network module, never writes to disk, never spawns a shell, never
 * retains the input, and returns only `{ kind, family }` — the raw
 * command string never appears in the result. Callers (adapters) must
 * drop the raw command after calling this function.
 */

import type { CommandFamily, CommandKind } from './types.ts';

/** In-memory classification result. Only these two fields are persisted. */
export interface CommandClassification {
  kind: CommandKind;
  family: CommandFamily;
}

/**
 * Characters that mark an input as complex shell syntax rather than a
 * single simple command. Their presence forces `UNKNOWN` (see above).
 * Note: `%` is NOT in this set — it is only rejected inside a `cd`
 * path token (CMD-style `%VAR%` expansion); elsewhere it is inert.
 */
const COMPLEX_SYNTAX_CHARS: ReadonlySet<string> = new Set([
  '$', // variable / command-substitution expansion: $HOME, $(...), ${...}
  '`', // legacy command substitution
  ';', // command separator
  '|', // pipe
  '&', // background / logical AND
  '<', // redirection
  '>', // redirection
  '(', // subshell / grouping
  ')', // subshell / grouping
  '{', // brace expansion / script block
  '}', // brace expansion / script block
  '*', // glob
  '?', // glob
  '[', // glob character class
  ']', // glob character class
]);

/** Windows drive-absolute path: `C:\...` or `C:/...`. */
const WINDOWS_DRIVE_ABSOLUTE = /^[A-Za-z]:[\\/]/;

/** UNC path: `\\server\share...`. */
const UNC_PATH = /^\\\\[^\\]+\\[^\\]+/;

/**
 * Maps a command word to its canonical allowlist family, applying the
 * case rules documented above. Returns `null` for words not on the
 * allowlist (including wrongly-cased POSIX words such as `PWD`).
 */
function familyOfWord(word: string): CommandFamily | null {
  // POSIX words: exact case only.
  switch (word) {
    case 'pwd':
      return 'pwd';
    case 'ls':
      return 'ls';
    case 'dir':
      return 'dir';
    case 'cd':
      return 'cd';
    default:
      break;
  }
  // PowerShell cmdlet / alias names: PowerShell is case-insensitive and
  // these names have no POSIX counterpart, so fold case.
  switch (word.toLowerCase()) {
    case 'get-location':
      return 'Get-Location';
    case 'gl':
      return 'gl';
    case 'get-childitem':
      return 'Get-ChildItem';
    case 'set-location':
      return 'Set-Location';
    case 'push-location':
      return 'Push-Location';
    default:
      return null;
  }
}

/**
 * The leading bare command word of `input`, if the input starts with one:
 * the longest leading run of word characters (`Get-Location` included).
 * Returns `''` when the input starts with a metacharacter, quote, or
 * other non-word character (`(pwd)`, `` `pwd` ``, `# comment`). Used only
 * to name the family of an otherwise unrecognized input; the strict
 * probe / cd forms below always work from the whitespace-split tokens.
 */
function leadingWord(input: string): string {
  const match = /^[A-Za-z0-9_][A-Za-z0-9_.-]*/.exec(input);
  return match === null ? '' : match[0];
}

/**
 * Whether `token` is a literal path (see module docs). `afterDoubleDash`
 * is true only for the path following POSIX `cd --`, where a leading `-`
 * is a literal directory name rather than an option.
 */
function isLiteralPathToken(
  token: string,
  afterDoubleDash: boolean,
): boolean {
  if (token.length === 0) {
    return false;
  }
  // An option-looking token is not a literal path — unless `--` ended
  // option parsing (POSIX `cd -- -weird` names a directory `-weird`).
  if (!afterDoubleDash && token.startsWith('-')) {
    return false;
  }
  // Tilde expansion (`~/x`, `~user`) is not a literal path.
  if (token.startsWith('~')) {
    return false;
  }
  // A `#` token starts a shell comment; there is no path at all.
  if (token.startsWith('#')) {
    return false;
  }
  // Quotes mean the shell, not the literal text, decides the path.
  // `%VAR%` is CMD-style variable expansion.
  for (const ch of token) {
    if (ch === '"' || ch === "'" || ch === '%') {
      return false;
    }
  }
  // A trailing backslash is a line continuation / escape outside a
  // Windows absolute path, so it is not a literal path there.
  if (
    token.endsWith('\\') &&
    !WINDOWS_DRIVE_ABSOLUTE.test(token) &&
    !UNC_PATH.test(token)
  ) {
    return false;
  }
  return true;
}

/**
 * Classifies one command string. Pure function: no I/O, no shell, no
 * network, no retained input. Non-string input (possible only from
 * untyped JS callers) is `UNKNOWN` / `unknown`.
 */
export function classifyCommand(command: string): CommandClassification {
  if (typeof command !== 'string') {
    return { kind: 'UNKNOWN', family: 'unknown' };
  }
  const trimmed = command.trim();
  if (trimmed.length === 0) {
    return { kind: 'UNKNOWN', family: 'unknown' };
  }
  // An embedded newline / carriage return is multi-line shell syntax,
  // never a single simple command. (A trailing newline is already gone:
  // `trim()` removed it.)
  const tokens = trimmed.split(/\s+/);
  const word = leadingWord(trimmed);
  const family = familyOfWord(word);
  if (trimmed.includes('\n') || trimmed.includes('\r')) {
    return { kind: 'UNKNOWN', family: family ?? 'unknown' };
  }
  // Complex shell syntax anywhere in the input: cannot determine the
  // form, so UNKNOWN. A `#` token is a comment marker with the same
  // effect. (The command word itself may still be identifiable.)
  let hasComplexSyntax = tokens.some((token) => token.startsWith('#'));
  if (!hasComplexSyntax) {
    for (const ch of trimmed) {
      if (COMPLEX_SYNTAX_CHARS.has(ch)) {
        hasComplexSyntax = true;
        break;
      }
    }
  }
  if (hasComplexSyntax) {
    return { kind: 'UNKNOWN', family: family ?? 'unknown' };
  }

  // --- PATH_PROBE: exact forms only, no arguments. ----------------------
  if (tokens.length === 1) {
    switch (family) {
      case 'pwd':
      case 'ls':
      case 'dir':
      case 'Get-Location':
      case 'gl':
      case 'Get-ChildItem':
        return { kind: 'PATH_PROBE', family };
      default:
        break;
    }
  }
  if (tokens.length === 2 && family === 'pwd' && tokens[1] === '-P') {
    return { kind: 'PATH_PROBE', family: 'pwd' };
  }

  // --- CD_INTENT: POSIX `cd` / `cd --` + literal path. ------------------
  if (family === 'cd') {
    if (tokens.length === 2) {
      const target = tokens[1];
      if (target !== undefined && isLiteralPathToken(target, false)) {
        return { kind: 'CD_INTENT', family: 'cd' };
      }
    }
    if (tokens.length === 3 && tokens[1] === '--') {
      const target = tokens[2];
      if (target !== undefined && isLiteralPathToken(target, true)) {
        return { kind: 'CD_INTENT', family: 'cd' };
      }
    }
  }

  // --- CD_INTENT: PowerShell Set-/Push-Location + literal path. ---------
  // No `--` form: PowerShell has no `--` end-of-parameters convention
  // for these cmdlets, so `Set-Location -- <path>` is not recognized.
  if (family === 'Set-Location' || family === 'Push-Location') {
    if (tokens.length === 2) {
      const target = tokens[1];
      if (target !== undefined && isLiteralPathToken(target, false)) {
        return { kind: 'CD_INTENT', family };
      }
    }
  }

  // Known command word, simple command, but not a strict probe / cd
  // form (extra arguments, bare `cd`, quoted / `~` paths, ...).
  if (family !== null) {
    return { kind: 'OTHER', family };
  }
  // Unknown command word: still a simple command, just not on the list.
  return { kind: 'OTHER', family: 'other' };
}
````
--- END FILE: src/core/command-classifier.ts ---

### 5. `src/core/path-normalize.ts`

- SHA-256：`2be793a672208a0b97be1070c1ad34168246736b2959cd607f0cb83d2286783f`
- 字节：9120

--- START FILE: src/core/path-normalize.ts (SHA-256: 2be793a672208a0b97be1070c1ad34168246736b2959cd607f0cb83d2286783f) ---
````typescript
/**
 * P035 RunScope — absolute path normalization (T003).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.2, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T003). Consumes only the frozen contract in `./types.ts`
 * (`CwdStatus`); it does not modify it.
 *
 * Contract:
 * - Relative inputs are resolved with `path.resolve()` against `baseDir`
 *   (default: the host `process.cwd()`).
 * - Paths that exist are canonicalized with `fs.realpath()` so symlinks
 *   resolve to their target. Paths that do not exist, cannot be read, or
 *   fail to resolve return `cwd: null` plus a `cwd_status` — the path is
 *   never guessed.
 * - The comparison key (`cwd_key`) is case-folded on Windows and
 *   case-sensitive on POSIX. The display path (`cwd`) keeps the original
 *   (canonical) casing.
 * - Directory containment is decided with the platform `path.relative()`,
 *   never with string-prefix checks.
 *
 * Platform notes:
 * - All functions take an explicit `platform` (`'posix' | 'win32'`) and
 *   default to the host platform. Pure string logic (key, containment,
 *   UNC handling) is fully testable for Windows on a POSIX host via
 *   `node:path/win32`. The `fs` calls in `resolveCwd` run against the
 *   host filesystem: on this Linux VM a literal Windows path cannot be
 *   `realpath()`-ed, so Windows *filesystem* behaviour is marked
 *   WINDOWS_NOT_TESTED (see KNOWN_LIMITATIONS in the T003 receipt);
 *   Windows key/containment logic is tested with an injected fake fs.
 * - `resolveCwd` accepts an injectable minimal `fs` seam (`PathFs`) so
 *   error mapping (ENOENT/EACCES/ELOOP/...) is testable deterministically.
 *   The VM runs as root, where `chmod 000` does not deny access, so
 *   permission-denied behaviour is verified through that seam, not chmod.
 * - Cross-platform relative resolution needs an explicit `baseDir`: a
 *   relative Windows path cannot be resolved against a POSIX host cwd.
 *   That input returns `invalid` instead of a guessed absolute path.
 */

import { realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import * as posixPath from 'node:path/posix';
import * as win32Path from 'node:path/win32';
import type { CwdStatus } from './types.ts';

/** Platforms RunScope normalizes for. `'win32'` covers Windows + UNC. */
export type PathPlatform = 'posix' | 'win32';

/** Minimal synchronous `fs` surface `resolveCwd` needs (injectable for tests). */
export interface PathFs {
  realpathSync: (path: string) => string;
  statSync: (path: string) => Stats;
}

/** Host default: the real `node:fs` functions. */
export const defaultPathFs: PathFs = { realpathSync, statSync };

/** Host platform, as RunScope sees it. */
export function detectPlatform(): PathPlatform {
  return process.platform === 'win32' ? 'win32' : 'posix';
}

/** The `node:path` flavour for a platform (pure string operations). */
export function pathModule(
  platform: PathPlatform,
): typeof posixPath | typeof win32Path {
  return platform === 'win32' ? win32Path : posixPath;
}

/**
 * Result of resolving one `cwd` candidate. Exactly one of the two shapes
 * below: either a canonical absolute path + key (`resolved`), or
 * `cwd: null` / `cwd_key: null` plus the reason in `cwd_status`.
 */
export interface NormalizedCwd {
  cwd: string | null;
  cwd_key: string | null;
  cwd_status: CwdStatus;
}

export interface ResolveCwdOptions {
  /** Directory relative inputs resolve against (default: host `process.cwd()`). */
  baseDir?: string;
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** `fs` seam (default: real `node:fs`). Tests inject errors here. */
  fs?: PathFs;
}

/**
 * Pure step: turn `input` into an absolute, normalized display path.
 * Returns `null` when the input cannot be made absolute without guessing:
 * empty / NUL-containing / non-string input, or a relative path on a
 * foreign platform with no explicit `baseDir`. No filesystem access.
 */
export function resolveDisplayPath(
  input: unknown,
  options: ResolveCwdOptions = {},
): string | null {
  const platform = options.platform ?? detectPlatform();
  if (typeof input !== 'string') return null;
  if (input.length === 0) return null;
  if (input.includes('\0')) return null;
  const pm = pathModule(platform);
  if (!pm.isAbsolute(input)) {
    // A relative path needs a base directory on the SAME platform.
    if (options.baseDir === undefined && platform !== detectPlatform()) {
      return null;
    }
    const baseDir = options.baseDir ?? process.cwd();
    if (!pm.isAbsolute(baseDir)) return null;
    return pm.resolve(baseDir, input);
  }
  return pm.normalize(input);
}

/**
 * Comparison key for a canonical absolute path: case-folded on Windows,
 * case-sensitive on POSIX. Also strips a `\\?\` extended-path prefix
 * (and `\\?\UNC\` → `\\`) so the same location keys identically with and
 * without the prefix, and drops a trailing separator except on a root.
 * The display path is never lowercased — only the key is.
 */
export function makeCwdKey(
  displayPath: string,
  platform: PathPlatform = detectPlatform(),
): string {
  const pm = pathModule(platform);
  let normalized = pm.normalize(displayPath);
  if (platform === 'win32') {
    if (normalized.startsWith('\\\\?\\UNC\\')) {
      normalized = '\\\\' + normalized.slice('\\\\?\\UNC\\'.length);
    } else if (normalized.startsWith('\\\\?\\')) {
      normalized = normalized.slice('\\\\?\\'.length);
    }
    normalized = normalized.toLowerCase();
    const root = pm.parse(normalized).root;
    if (normalized.length > root.length && normalized.endsWith('\\')) {
      normalized = normalized.slice(0, -1);
    }
    return normalized;
  }
  const root = pm.parse(normalized).root;
  if (normalized.length > root.length && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/** Map a filesystem error to the frozen `CwdStatus` vocabulary. */
export function statusForFsError(error: unknown): CwdStatus {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT' || code === 'ENOTDIR') return 'missing';
  if (code === 'EACCES' || code === 'EPERM') return 'denied';
  // ELOOP (symlink loop), EINVAL, ENAMETOOLONG and anything else: the
  // path cannot be resolved to a directory — never guess one.
  return 'invalid';
}

/**
 * Full resolution for one `cwd` candidate (PROJECT_BOOK §3.2):
 * `path.resolve()` → `fs.realpath()` (symlinks) → directory check.
 * On any failure returns `{ cwd: null, cwd_key: null, cwd_status }`.
 * A path that exists but is not a directory is `invalid`: a file is
 * never a working directory.
 */
export function resolveCwd(
  input: unknown,
  options: ResolveCwdOptions = {},
): NormalizedCwd {
  const platform = options.platform ?? detectPlatform();
  const fsImpl = options.fs ?? defaultPathFs;
  const absolute = resolveDisplayPath(input, { ...options, platform });
  if (absolute === null) {
    return { cwd: null, cwd_key: null, cwd_status: 'invalid' };
  }
  let canonical: string;
  try {
    canonical = fsImpl.realpathSync(absolute);
  } catch (error) {
    return { cwd: null, cwd_key: null, cwd_status: statusForFsError(error) };
  }
  try {
    if (!fsImpl.statSync(canonical).isDirectory()) {
      return { cwd: null, cwd_key: null, cwd_status: 'invalid' };
    }
  } catch (error) {
    return { cwd: null, cwd_key: null, cwd_status: statusForFsError(error) };
  }
  return {
    cwd: canonical,
    cwd_key: makeCwdKey(canonical, platform),
    cwd_status: 'resolved',
  };
}

/**
 * Relative path of `to` from `from` on `platform`, or `null` when `to`
 * is not inside (or equal to) `from`. `''` means the same directory.
 * Different Windows drives / UNC shares have no relative path → `null`.
 * This is the ONLY containment primitive: never use string prefixes.
 */
export function getRelativePath(
  from: string,
  to: string,
  platform: PathPlatform = detectPlatform(),
): string | null {
  const pm = pathModule(platform);
  const rel = pm.relative(from, to);
  if (rel === '') return '';
  if (rel === '..' || rel.startsWith(`..${pm.sep}`)) return null;
  if (pm.isAbsolute(rel)) return null;
  return rel;
}

/**
 * True when `candidate` is `ancestor` itself or a directory below it,
 * decided via `path.relative()` on `platform`. `candidate` and `ancestor`
 * must be absolute paths (as produced by `resolveCwd`); relative inputs
 * are compared after `path.normalize()` only and are not resolved
 * against a cwd.
 */
export function isWithinDirectory(
  candidate: string,
  ancestor: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  return getRelativePath(ancestor, candidate, platform) !== null;
}

/**
 * True when two absolute paths name the same directory under the
 * platform's comparison rules (case-insensitive on Windows).
 * Compares `cwd_key`s; the display paths themselves are untouched.
 */
export function isSameDirectory(
  a: string,
  b: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  return makeCwdKey(a, platform) === makeCwdKey(b, platform);
}
````
--- END FILE: src/core/path-normalize.ts ---

### 6. `src/core/repo-root.ts`

- SHA-256：`aa47cab9e3e587ee9be2a96a8ddf318d7486bce0fae92a5ce6686ad9fff75295`
- 字节：13584

--- START FILE: src/core/repo-root.ts (SHA-256: aa47cab9e3e587ee9be2a96a8ddf318d7486bce0fae92a5ce6686ad9fff75295) ---
````typescript
/**
 * P035 RunScope — nearest Git worktree root detection (T003).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.3, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T003). Consumes only the frozen contract in `./types.ts`
 * (`RepoRootStatus`); it does not modify it. No shell is ever spawned
 * here — `git rev-parse --show-toplevel` is the *test* oracle only.
 *
 * Contract:
 * - Walk upward from `cwd` looking for a `.git` directory or `.git` file
 *   (worktree / submodule pointer, `gitdir: <path>`), and return the
 *   nearest worktree root. At most `MAX_PARENT_LEVELS` (64) parent
 *   directories are examined.
 * - `.git` directory: accepted only if it contains a readable `HEAD`
 *   file (every real repository has one; an empty `.git` is a broken
 *   marker, not a root). `.git` file: the `gitdir:` target must exist
 *   and be a directory (relative targets resolve against the directory
 *   holding the `.git` file); a malformed pointer or a missing target
 *   is a broken worktree, not a licence to fall through to an outer repo.
 * - `GIT_DIR` / `GIT_WORK_TREE` set and non-empty → `unavailable`: the
 *   caller’s environment overrides the worktree location, so no root
 *   can be derived from `cwd` alone.
 * - Bare repository (a directory that itself looks like a git dir:
 *   readable `HEAD` + `objects/` + `refs/`, no `.git`) → `unavailable`:
 *   a bare repo has no worktree, so `cwd` must never be reported as
 *   its root.
 * - Unreadable directory, broken pointer, depth limit, or a relative /
 *   unresolved `cwd` → `repo_root: null` with the reason in `reason`.
 *   The reason is diagnostic (for logs only) and is never persisted;
 *   the event carries only `repo_root` + `repo_root_status`.
 * - `timed_out` is produced only when the caller passes `timeoutMs`
 *   and the walk exceeds it (checked before each level). The walk is
 *   bounded by the 64-level cap, so callers that pass no budget simply
 *   never time out.
 *
 * Testability: `findRepoRoot` takes an injectable minimal `fs` seam
 * (`RepoRootFs`) and an explicit `platform` + `env`, so Windows/UNC
 * walks and permission errors are testable on a POSIX host with a fake
 * filesystem. Real Windows filesystem behaviour is WINDOWS_NOT_TESTED
 * on this VM (see the T003 receipt).
 */

import { lstatSync, readFileSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import type { RepoRootStatus } from './types.ts';
import { detectPlatform, pathModule } from './path-normalize.ts';
import type { PathPlatform } from './path-normalize.ts';

/** Maximum parent directories examined above `cwd` (PROJECT_BOOK §3.3). */
export const MAX_PARENT_LEVELS = 64;

/** Minimal synchronous `fs` surface `findRepoRoot` needs (injectable for tests). */
export interface RepoRootFs {
  lstatSync: (path: string) => Stats;
  statSync: (path: string) => Stats;
  readFileSync: (path: string, encoding: 'utf8') => string;
}

/** Host default: the real `node:fs` functions. */
export const defaultRepoRootFs: RepoRootFs = {
  lstatSync,
  statSync,
  readFileSync,
};

export interface RepoRootResult {
  repo_root: string | null;
  repo_root_status: RepoRootStatus;
  /** Human-readable reason for the status; logs only, never persisted. */
  reason: string;
}

export interface FindRepoRootOptions {
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
  /** Environment to check for overrides (default: `process.env`). */
  env?: NodeJS.ProcessEnv;
  /** Parent levels to examine (default: `MAX_PARENT_LEVELS` = 64). */
  maxParentLevels?: number;
  /** Optional wall-clock budget in ms; exceeding it yields `timed_out`. */
  timeoutMs?: number;
  /** `fs` seam (default: real `node:fs`). Tests inject a fake fs here. */
  fs?: RepoRootFs;
}

/**
 * Parse a `.git` file's content. Returns the `gitdir:` target (trimmed),
 * or `null` when the first line is not a `gitdir:` pointer.
 */
export function parseGitDirFile(content: string): string | null {
  const firstLine = content.split('\n', 1)[0] ?? '';
  const match = /^gitdir:[ \t]*(.+?)[ \t]*\r?$/.exec(firstLine);
  if (match?.[1] === undefined) return null;
  const target = match[1].trim();
  return target === '' ? null : target;
}

/** True when a `HEAD` file's content looks like a real git HEAD. */
export function isBareHeadContent(content: string): boolean {
  const line = content.trim();
  return (
    /^ref:[ \t]+\S+$/.test(line) || /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(line)
  );
}

function fsErrorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

/**
 * Locate the nearest Git worktree root at or above `cwd`.
 * `cwd` must be the canonical absolute path produced by `resolveCwd`;
 * a null / relative `cwd` yields `unavailable`, never a guessed root.
 */
export function findRepoRoot(
  cwd: string | null,
  options: FindRepoRootOptions = {},
): RepoRootResult {
  const platform = options.platform ?? detectPlatform();
  const env = options.env ?? process.env;
  const maxParentLevels = options.maxParentLevels ?? MAX_PARENT_LEVELS;
  const fsImpl = options.fs ?? defaultRepoRootFs;
  const deadline =
    options.timeoutMs === undefined
      ? null
      : Date.now() + options.timeoutMs;

  // Environment overrides relocate the git dir / work tree away from
  // `cwd`; no root can be derived from `cwd` alone. Empty values count
  // as unset (git ignores them the same way).
  if (
    (typeof env['GIT_DIR'] === 'string' && env['GIT_DIR'] !== '') ||
    (typeof env['GIT_WORK_TREE'] === 'string' && env['GIT_WORK_TREE'] !== '')
  ) {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason:
        'GIT_DIR/GIT_WORK_TREE override present; worktree root cannot be derived from cwd',
    };
  }

  if (cwd === null || cwd === '') {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason: 'cwd is unresolved (null); repo root cannot be determined',
    };
  }
  const pm = pathModule(platform);
  if (!pm.isAbsolute(cwd)) {
    return {
      repo_root: null,
      repo_root_status: 'unavailable',
      reason: 'cwd is not an absolute path; repo root cannot be determined',
    };
  }

  let dir = pm.normalize(cwd);
  let parentsExamined = 0;

  for (;;) {
    if (deadline !== null && Date.now() >= deadline) {
      return {
        repo_root: null,
        repo_root_status: 'timed_out',
        reason: `repo root search exceeded timeoutMs=${options.timeoutMs}ms`,
      };
    }

    const gitPath = pm.join(dir, '.git');
    let gitStat: Stats | null = null;
    try {
      gitStat = fsImpl.lstatSync(gitPath);
    } catch (error) {
      const code = fsErrorCode(error);
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        gitStat = null; // No `.git` here: check bare markers, then go up.
      } else if (code === 'EACCES' || code === 'EPERM') {
        return {
          repo_root: null,
          repo_root_status: 'unavailable',
          reason: `cannot read ${gitPath} (permission denied)`,
        };
      } else {
        return {
          repo_root: null,
          repo_root_status: 'unavailable',
          reason: `cannot stat ${gitPath} (${code ?? 'unknown error'})`,
        };
      }
    }

    if (gitStat !== null) {
      // A symlinked `.git` is followed once; a broken link is a broken
      // repo marker, not an invitation to keep walking.
      let kind: 'directory' | 'file' | 'other' = 'other';
      if (gitStat.isSymbolicLink()) {
        try {
          const target = fsImpl.statSync(gitPath);
          kind = target.isDirectory()
            ? 'directory'
            : target.isFile()
              ? 'file'
              : 'other';
        } catch {
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `.git at ${gitPath} is a broken symlink`,
          };
        }
      } else if (gitStat.isDirectory()) {
        kind = 'directory';
      } else if (gitStat.isFile()) {
        kind = 'file';
      }

      if (kind === 'directory') {
        // Every real git dir has HEAD; an empty `.git` is not a root.
        try {
          const head = fsImpl.statSync(pm.join(gitPath, 'HEAD'));
          if (!head.isFile()) {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `.git at ${gitPath} has a non-file HEAD`,
            };
          }
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'ENOENT' || code === 'ENOTDIR') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `.git at ${gitPath} has no HEAD (broken repository marker)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot read HEAD in .git at ${gitPath} (${code ?? 'unknown error'})`,
          };
        }
        return {
          repo_root: dir,
          repo_root_status: 'found',
          reason: `found .git directory at ${gitPath}`,
        };
      }

      if (kind === 'file') {
        let content: string;
        try {
          content = fsImpl.readFileSync(gitPath, 'utf8');
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'EACCES' || code === 'EPERM') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `cannot read .git file at ${gitPath} (permission denied)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot read .git file at ${gitPath} (${code ?? 'unknown error'})`,
          };
        }
        const target = parseGitDirFile(content);
        if (target === null) {
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `.git file at ${gitPath} has no gitdir: pointer (malformed marker)`,
          };
        }
        const gitDir = pm.isAbsolute(target)
          ? pm.normalize(target)
          : pm.resolve(dir, target);
        try {
          if (!fsImpl.statSync(gitDir).isDirectory()) {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `gitdir target ${gitDir} is not a directory (broken worktree pointer)`,
            };
          }
        } catch (error) {
          const code = fsErrorCode(error);
          if (code === 'ENOENT' || code === 'ENOTDIR') {
            return {
              repo_root: null,
              repo_root_status: 'unavailable',
              reason: `gitdir target ${gitDir} does not exist (broken worktree pointer)`,
            };
          }
          return {
            repo_root: null,
            repo_root_status: 'unavailable',
            reason: `cannot stat gitdir target ${gitDir} (${code ?? 'unknown error'})`,
          };
        }
        return {
          repo_root: dir,
          repo_root_status: 'found',
          reason: `found .git file at ${gitPath} pointing at ${gitDir}`,
        };
      }

      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `.git at ${gitPath} is neither a file nor a directory`,
      };
    }

    // No `.git` here: is this directory itself a bare repository?
    // A bare repo has no worktree, so it must not be reported as one.
    const bare = isBareRepository(dir, pm, fsImpl);
    if (bare === 'yes') {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `${dir} is a bare repository (no worktree root)`,
      };
    }
    if (bare === 'unknown') {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `cannot read ${dir} to rule out a bare repository (permission denied)`,
      };
    }

    const parent = pm.dirname(dir);
    if (parent === dir) {
      return {
        repo_root: null,
        repo_root_status: 'not_git',
        reason: 'reached filesystem root without finding .git',
      };
    }
    parentsExamined += 1;
    if (parentsExamined > maxParentLevels) {
      return {
        repo_root: null,
        repo_root_status: 'unavailable',
        reason: `exceeded ${maxParentLevels} parent levels without finding .git`,
      };
    }
    dir = parent;
  }
}

/**
 * Bare-repo probe for one directory: `'yes'` when it has a readable
 * `HEAD` with git-shaped content plus `objects/` and `refs/`
 * directories; `'no'` when any marker is simply absent; `'unknown'`
 * when a marker cannot be read (permission error) — fail closed.
 */
function isBareRepository(
  dir: string,
  pm: ReturnType<typeof pathModule>,
  fsImpl: RepoRootFs,
): 'yes' | 'no' | 'unknown' {
  let head: string;
  try {
    const headStat = fsImpl.statSync(pm.join(dir, 'HEAD'));
    if (!headStat.isFile()) return 'no';
    head = fsImpl.readFileSync(pm.join(dir, 'HEAD'), 'utf8');
  } catch (error) {
    const code = fsErrorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') return 'no';
    return 'unknown';
  }
  if (!isBareHeadContent(head)) return 'no';
  for (const sub of ['objects', 'refs']) {
    try {
      if (!fsImpl.statSync(pm.join(dir, sub)).isDirectory()) return 'no';
    } catch (error) {
      const code = fsErrorCode(error);
      if (code === 'ENOENT' || code === 'ENOTDIR') return 'no';
      return 'unknown';
    }
  }
  return 'yes';
}
````
--- END FILE: src/core/repo-root.ts ---

### 7. `src/core/transition.ts`

- SHA-256：`ca6c72f135a8019f114fb73456770dc0ed24c3799a62ffdda7b668e8bd8c9150`
- 字节：6233

--- START FILE: src/core/transition.ts (SHA-256: ca6c72f135a8019f114fb73456770dc0ed24c3799a62ffdda7b668e8bd8c9150) ---
````typescript
/**
 * P035 RunScope — path-transition classification (T006).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §3.4, IMPLEMENTATION_PLAN.md v1.0.0 §5
 * (P035-T006). Consumes only the frozen contract in `./types.ts`
 * (`PathTransition`) and the path primitives in `./path-normalize.ts`
 * (`makeCwdKey`, `getRelativePath`); it does not modify them.
 *
 * A transition is a FACT about the relation between two adjacent events
 * in one group (one reliable session, or one workspace timeline), never
 * an error. Directory changes are recorded, not alarmed on
 * (PROJECT_BOOK §3.4: "目录变化本身不是错误").
 *
 * Priority order (fixed by the T006 card; see `classifyTransition`):
 *   1. `REPO_SWITCH`  — both `repo_root`s non-null and different.
 *   2. `ANCHOR_RETURN` — next cwd is the session anchor, previous is not.
 *   3. `UNRESOLVED`   — either cwd is null.
 *   4. `SAME_DIR`     — equal `cwd_key`.
 *   5. `DESCENDANT`   — next cwd is below the previous cwd.
 *   6. `ANCESTOR`     — previous cwd is below the next cwd.
 *   7. `SIBLING`      — every other pair of resolved, distinct cwds.
 *
 * Documented decision (T006 card leaves the remainder open): step 7
 * covers ALL remaining resolved pairs, not only directories sharing a
 * parent. The frozen `PathTransition` vocabulary has no `UNRELATED`
 * value, and `UNRESOLVED` is reserved for "a cwd could not be
 * resolved" (step 3). Two distinct resolved directories that neither
 * contain the other are on different branches of the tree; calling
 * that `SIBLING` keeps the relation total — every resolved pair gets
 * exactly one transition — which is what the timeline layer (T010)
 * needs. Same-parent pairs are the prototypical `SIBLING` case and are
 * tested explicitly, as are different-parent pairs.
 *
 * Purity: this module is a pure function of its arguments. No I/O, no
 * shell, no network, no retained state.
 */

import type { PathTransition, RunScopeEvent } from './types.ts';
import {
  detectPlatform,
  getRelativePath,
  makeCwdKey,
  pathModule,
} from './path-normalize.ts';
import type { PathPlatform } from './path-normalize.ts';

/**
 * One classified step between two adjacent events of the same group.
 * `session_id` / `workspace_id` identify the group the pair belongs
 * to (exactly one of them is the grouping key; see `analyzer.ts`).
 */
export interface TransitionRecord {
  from_event_id: string;
  to_event_id: string;
  transition: PathTransition;
  from_cwd: string | null;
  to_cwd: string | null;
  session_id: string | null;
  workspace_id: string | null;
}

export interface ClassifyTransitionOptions {
  /** `'posix' | 'win32'` (default: host platform). */
  platform?: PathPlatform;
}

/**
 * Classify the relation between two adjacent events in one group.
 *
 * @param prev - the earlier event in the group.
 * @param next - the later event in the group.
 * @param anchorCwdKey - the group's session-anchor comparison key
 *   (`cwd_key` of the first resolved cwd, or the explicit workspace
 *   root key when the caller configured one); `null` when the group
 *   has no anchor yet, in which case no `ANCHOR_RETURN` is possible.
 * @param options - platform override for path comparison.
 *
 * Priority is exactly the list in the module header. Note the two
 * consequences of that order, both covered by tests:
 * - A repo switch wins over an anchor return: moving to the anchor
 *   directory of a *different* repository is a `REPO_SWITCH`, not an
 *   `ANCHOR_RETURN`.
 * - An anchor return wins over `UNRESOLVED`: when the next cwd IS the
 *   anchor, the pair is an `ANCHOR_RETURN` even if the previous cwd
 *   is null (unknown where it came from, known where it landed).
 */
export function classifyTransition(
  prev: RunScopeEvent,
  next: RunScopeEvent,
  anchorCwdKey: string | null,
  options: ClassifyTransitionOptions = {},
): PathTransition {
  const platform = options.platform ?? detectPlatform();

  // 1. REPO_SWITCH: both repo roots known and different. Compared by
  // key (case-folded on Windows) so `C:\Repo` and `c:\repo` are the
  // same repository.
  if (
    prev.repo_root !== null &&
    next.repo_root !== null &&
    makeCwdKey(prev.repo_root, platform) !==
      makeCwdKey(next.repo_root, platform)
  ) {
    return 'REPO_SWITCH';
  }

  // 2. ANCHOR_RETURN: the next call lands on the anchor while the
  // previous call was elsewhere (previous key differs from the
  // anchor; a null previous key differs from any anchor by
  // definition). Staying on the anchor is NOT a return — it falls
  // through to SAME_DIR below.
  if (
    anchorCwdKey !== null &&
    next.cwd_key !== null &&
    next.cwd_key === anchorCwdKey &&
    prev.cwd_key !== anchorCwdKey
  ) {
    return 'ANCHOR_RETURN';
  }

  // 3. UNRESOLVED: either cwd could not be resolved, so no spatial
  // relation can be computed. Never guess a relation from a null cwd.
  if (prev.cwd === null || next.cwd === null) {
    return 'UNRESOLVED';
  }

  // 4. SAME_DIR: equal comparison keys (case-insensitive on Windows).
  if (
    prev.cwd_key !== null &&
    next.cwd_key !== null &&
    prev.cwd_key === next.cwd_key
  ) {
    return 'SAME_DIR';
  }

  // 5./6. Containment via `path.relative()` — never string prefixes
  // (see `getRelativePath` in path-normalize.ts).
  if (getRelativePath(prev.cwd, next.cwd, platform) !== null) {
    return 'DESCENDANT';
  }
  if (getRelativePath(next.cwd, prev.cwd, platform) !== null) {
    return 'ANCESTOR';
  }

  // 7. SIBLING: any two distinct resolved directories that neither
  // contain the other — same-parent pairs and different-parent pairs
  // alike (see the documented decision in the module header).
  return 'SIBLING';
}

/**
 * Whether two absolute display paths share a parent directory under
 * the platform's comparison rules. Used by tests to name the
 * prototypical `SIBLING` case; the classifier itself does not need
 * this distinction (see step 7 above).
 */
export function shareParentDirectory(
  a: string,
  b: string,
  platform: PathPlatform = detectPlatform(),
): boolean {
  const pm = pathModule(platform);
  return (
    makeCwdKey(pm.dirname(a), platform) ===
    makeCwdKey(pm.dirname(b), platform)
  );
}
````
--- END FILE: src/core/transition.ts ---

### 8. `src/core/types.ts`

- SHA-256：`8ccd23e4b35197f6de731a32c36d8abdc55c5d7310380c74f74e0c396b76e6ac`
- 字节：12927

--- START FILE: src/core/types.ts (SHA-256: 8ccd23e4b35197f6de731a32c36d8abdc55c5d7310380c74f74e0c396b76e6ac) ---
````typescript
/**
 * P035 RunScope — frozen data contracts (T002).
 *
 * Sources: PROJECT_BOOK.md v1.0.0 §7, IMPLEMENTATION_PLAN.md v1.0.0 §3.
 * This file is the single owner of the event / finding / config schemas and
 * of the rule constants. Any later change requires an ADR
 * (docs/adr/ADR-001-*.md) and coordinator approval — never a silent edit.
 *
 * Privacy invariant (PROJECT_BOOK §7.1, §10; PLAN §0.1 rule 5):
 * raw command text, stdout, stderr, environment variables, prompts and
 * transcripts are NEVER part of a persisted type. See
 * FORBIDDEN_PERSISTED_FIELDS below. Adapter *inputs* may transiently carry
 * a command string / env (the upstream hook provides them); adapters must
 * classify in memory and drop them before constructing a RunScopeEvent.
 */

// ---------------------------------------------------------------------------
// Schema identifiers
// ---------------------------------------------------------------------------

export const EVENT_SCHEMA = 'runscope.event/v1' as const;
export const FINDING_SCHEMA = 'runscope.finding/v1' as const;
export const CONFIG_SCHEMA = 'runscope.config/v1' as const;

export type EventSchema = typeof EVENT_SCHEMA;
export type FindingSchema = typeof FINDING_SCHEMA;
export type ConfigSchema = typeof CONFIG_SCHEMA;

// ---------------------------------------------------------------------------
// Enumerations
// ---------------------------------------------------------------------------

/** Which upstream tool produced the call. */
export type Adapter = 'codex' | 'exec';

/**
 * How reliably the event is bound to one agent session.
 * - `exact`: adapter supplied a session id it owns (Codex `session_id`).
 * - `inferred`: session id derived from a documented, deterministic link.
 * - `workspace`: no session id; events are only grouped by workspace.
 * - `unknown`: no session information at all.
 * Session-level findings (PATH_PROBE_LOOP, CD_NOT_PERSISTED) require a
 * reliable session (`exact` or `inferred`); `workspace` / `unknown` events
 * are timeline-only and must never produce a session-level finding.
 */
export type SessionQuality = 'exact' | 'inferred' | 'workspace' | 'unknown';

/** Result of resolving `cwd` to a canonical absolute path. */
export type CwdStatus = 'resolved' | 'missing' | 'denied' | 'invalid';

/** Result of locating the nearest Git worktree root above `cwd`. */
export type RepoRootStatus = 'found' | 'not_git' | 'unavailable' | 'timed_out';

/**
 * In-memory classification of the command. Only the kind/family are
 * persisted — never the raw command text.
 */
export type CommandKind = 'PATH_PROBE' | 'CD_INTENT' | 'OTHER' | 'UNKNOWN';

/**
 * Allowlisted command family (memory classification result).
 * `other` / `unknown` are the only catch-alls; anything not on this list
 * must be classified as one of them, never invented as a new family.
 */
export type CommandFamily =
  | 'pwd'
  | 'ls'
  | 'Get-Location'
  | 'gl'
  | 'dir'
  | 'Get-ChildItem'
  | 'cd'
  | 'Set-Location'
  | 'Push-Location'
  | 'other'
  | 'unknown';

/**
 * Relationship of this event's cwd to the previous event's cwd in the same
 * session (PROJECT_BOOK §3.4). A transition is a fact, not an error.
 */
export type PathTransition =
  | 'SAME_DIR'
  | 'DESCENDANT'
  | 'ANCESTOR'
  | 'SIBLING'
  | 'REPO_SWITCH'
  | 'ANCHOR_RETURN'
  | 'UNRESOLVED';

/** Deterministic rules that may produce a finding. */
export type RuleId =
  | 'PATH_PROBE_LOOP'
  | 'CD_NOT_PERSISTED'
  | 'REPO_SWITCH'
  | 'ANCHOR_RETURN';

export type Severity = 'info' | 'warning';

/** All current findings come from deterministic rules, never from a model. */
export type Confidence = 'deterministic_rule';

// ---------------------------------------------------------------------------
// runscope.event/v1
// ---------------------------------------------------------------------------

export interface RunScopeEvent {
  schema: EventSchema;
  /** RunScope-generated UUID for this record. Required. */
  event_id: string;
  /** UTC ISO-8601 timestamp of the call. */
  timestamp: string;
  adapter: Adapter;
  /** Workspace / project id when the adapter provides one, else null. */
  workspace_id: string | null;
  /**
   * Session id exactly as supplied by the adapter. Never guessed or
   * synthesized from cwd / time / PID. Null when the adapter has none.
   */
  session_id: string | null;
  session_quality: SessionQuality;
  /** Codex `tool_use_id` (or equivalent) when supplied, else null. */
  tool_call_id: string | null;
  /**
   * RunScope-generated unique call id. REQUIRED on every event.
   */
  execution_id: string;
  /**
   * OS PID of the actual shell child process — ONLY when directly observed
   * (the `runscope exec` wrapper's `spawn()` child PID). Hook / plugin-host
   * PIDs must NEVER be written here; when unobserved this is null.
   */
  os_pid: number | null;
  /** Canonical absolute cwd, or null when it could not be resolved. */
  cwd: string | null;
  /** Platform-normalized comparison key for `cwd` (case-folded on Windows). */
  cwd_key: string | null;
  cwd_status: CwdStatus;
  /** Nearest Git worktree root, or null when none / not determinable. */
  repo_root: string | null;
  repo_root_status: RepoRootStatus;
  command_kind: CommandKind;
  command_family: CommandFamily;
  /** Exit code when the adapter can observe it (Post hook / wrapper). */
  exit_code: number | null;
  /** Wall-clock duration in ms when observable, else null. */
  duration_ms: number | null;
  /** Local append sequence number (monotonic per store). */
  sequence: number;
}

// ---------------------------------------------------------------------------
// runscope.finding/v1
// ---------------------------------------------------------------------------

export interface ProbeLoopEvidence {
  probe_count: number;
  window_seconds: number;
  same_cwd: boolean;
}

export interface CdNotPersistedEvidence {
  /** Cwd the `cd` call started from (the base it returned to). */
  base_cwd: string;
  /** Cwd the next call in the same session actually started from. */
  next_cwd: string;
  /** Only recognized literal syntax is ever classified (see RULES). */
  recognized_syntax: true;
}

export interface TransitionEvidence {
  from_cwd: string | null;
  to_cwd: string | null;
  transition: PathTransition;
}

export type FindingEvidence =
  | ProbeLoopEvidence
  | CdNotPersistedEvidence
  | TransitionEvidence;

export interface RunScopeFinding {
  schema: FindingSchema;
  finding_id: string;
  rule_id: RuleId;
  severity: Severity;
  /**
   * Session the finding belongs to. Null only for workspace-level
   * transition facts; PATH_PROBE_LOOP / CD_NOT_PERSISTED always carry a
   * reliable session id (see RULES.reliable_session_required).
   */
  session_id: string | null;
  /** Minimal set of event ids that witness this finding. */
  event_ids: string[];
  /** Cwd the finding is about (null when the cwd itself is unresolved). */
  cwd: string | null;
  evidence: FindingEvidence;
  confidence: Confidence;
  message: string;
}

// ---------------------------------------------------------------------------
// runscope.config/v1
// ---------------------------------------------------------------------------

export interface RunScopeConfig {
  schema: ConfigSchema;
  storage: 'platform-default';
  /** Retention in days; 0 disables pruning (never delete on a schedule). */
  retention_days: number;
  capture: {
    /**
     * Privacy switches. Frozen to `false` at the TYPE level: no code path
     * may construct a config that persists raw command text, output, or
     * environment. (Literal `false`, not `boolean` — deliberate.)
     */
    store_command_text: false;
    store_output: false;
    store_environment: false;
  };
  /**
   * PATH_PROBE_LOOP thresholds. Consumed by the analyzer via
   * `AnalyzerOptions` (the CLI passes them for timeline/report); the
   * frozen RULES values are the defaults (T013 F-08, option (a) —
   * wired in, not informational).
   */
  analysis: {
    probe_loop_min_count: number;
    probe_loop_max_gap_seconds: number;
    probe_loop_consecutive_only: boolean;
  };
  /**
   * Explicitly allowed workspace roots; empty means "no restriction".
   * Multi-root semantics (T013 F-08): only the FIRST root is used,
   * as the session anchor for timeline/report; additional roots are
   * accepted and stored but currently have no effect on analysis.
   */
  workspace_roots: string[];
}

// ---------------------------------------------------------------------------
// Rule constants — the ONLY place these numbers live (PLAN §3.3).
// Adapters, analyzers, CLI and HTML must import from here, never restate.
// ---------------------------------------------------------------------------

export const RULES = {
  PATH_PROBE_LOOP: {
    /** Minimum consecutive probes in the same reliable session. */
    min_consecutive_probes: 3,
    /** Max seconds between first and last probe in the window. */
    max_window_seconds: 90,
    /** All probes must share one cwd_key. */
    same_cwd_key: true,
    /** Only `exact` / `inferred` sessions may trigger this rule. */
    reliable_session_required: true,
  },
  CD_NOT_PERSISTED: {
    /** Only recognized literal `cd` / `Set-Location` syntax counts. */
    recognized_syntax_only: true,
    /** Next call in the same session starts from the pre-`cd` base cwd. */
    next_call_same_base_cwd: true,
    /** Only `exact` / `inferred` sessions may trigger this rule. */
    reliable_session_required: true,
  },
} as const;

/** Ordered, exhaustive list of path-transition values. */
export const PATH_TRANSITIONS: readonly PathTransition[] = [
  'SAME_DIR',
  'DESCENDANT',
  'ANCESTOR',
  'SIBLING',
  'REPO_SWITCH',
  'ANCHOR_RETURN',
  'UNRESOLVED',
] as const;

/** Session qualities that count as "reliable" for session-level findings. */
export const RELIABLE_SESSION_QUALITIES: readonly SessionQuality[] = [
  'exact',
  'inferred',
] as const;

export function isReliableSessionQuality(
  quality: SessionQuality,
): boolean {
  return (RELIABLE_SESSION_QUALITIES as readonly SessionQuality[]).includes(
    quality,
  );
}

// ---------------------------------------------------------------------------
// Privacy: fields that must NEVER appear in a persisted record.
// ---------------------------------------------------------------------------

export const FORBIDDEN_PERSISTED_FIELDS = [
  'command_text',
  'stdout',
  'stderr',
  'env',
  'prompt',
  'transcript',
] as const;

export type ForbiddenPersistedField =
  (typeof FORBIDDEN_PERSISTED_FIELDS)[number];

/**
 * Returns the forbidden field names present as own keys of `record`.
 * Pure helper for the store (T004) and privacy tests; an empty result
 * means the record is safe to persist. Field *values* are never inspected.
 */
export function findForbiddenPersistedFields(
  record: Readonly<Record<string, unknown>>,
): ForbiddenPersistedField[] {
  const found: ForbiddenPersistedField[] = [];
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(record, field)) {
      found.push(field);
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Adapter inputs / outputs (transient — never persisted as-is).
// ---------------------------------------------------------------------------

/**
 * Codex CLI Hooks `PreToolUse` stdin (PROJECT_BOOK §3.1; T001 spike).
 * Only the fields RunScope reads are typed; unknown extra hook fields are
 * ignored by adapters, never persisted.
 */
export interface CodexPreToolUseInput {
  hook_event_name: 'PreToolUse';
  session_id: string;
  tool_use_id: string;
  tool_name: string;
  cwd: string;
  /** Raw tool input; classified in memory only, never persisted. */
  tool_input: unknown;
}

/** Codex CLI Hooks `PostToolUse` stdin. */
export interface CodexPostToolUseInput {
  hook_event_name: 'PostToolUse';
  session_id: string;
  tool_use_id: string;
  tool_name: string;
  cwd: string;
  tool_input: unknown;
  /** Raw tool response; classified / summarized in memory, never persisted. */
  tool_response: unknown;
  exit_code?: number;
  duration_ms?: number;
}

export type CodexHookInput = CodexPreToolUseInput | CodexPostToolUseInput;

/**
 * Explicit `runscope exec` wrapper input. The wrapper spawns the command
 * itself, so it is the only adapter that can truthfully observe `os_pid`.
 */
export interface ExecSpawnInput {
  cwd: string;
  command: string[];
}

/** Union of everything an adapter may receive. */
export type AdapterInput = CodexHookInput | ExecSpawnInput;

/**
 * What an adapter returns for one upstream input. `ignored` covers
 * unsupported events / tools / shells: the adapter reports why instead of
 * guessing fields to fill an event.
 */
export type AdapterResult =
  | { kind: 'event'; event: RunScopeEvent }
  | { kind: 'ignored'; reason: string };
````
--- END FILE: src/core/types.ts ---

### 9. `src/report/html.ts`

- SHA-256：`3c0af31c69db89756db35b88c881ec16dfd0d6279b9eebc148dbad411515cb5d`
- 字节：14345

--- START FILE: src/report/html.ts (SHA-256: 3c0af31c69db89756db35b88c881ec16dfd0d6279b9eebc148dbad411515cb5d) ---
````typescript
/**
 * P035 RunScope — static offline HTML trajectory report (T011).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §5.4 (HTML report), §3.4–§3.5
 * (transitions / rules), §7 (privacy), FR-09; IMPLEMENTATION_PLAN.md
 * v1.0.0 §5 (P035-T011). Consumes only frozen APIs: the analyzer
 * output (`AnalysisResult`) and the frozen event / finding types and
 * `RULES` constants. Pure function: input events + analysis result
 * → one HTML string. No I/O, no network, no JS, no external
 * resources — all CSS is inline in a single `<style>` block.
 *
 * Display rules (PROJECT_BOOK §5.4):
 * - A directory change (SAME_DIR / DESCENDANT / ANCESTOR / SIBLING /
 *   ANCHOR_RETURN / REPO_SWITCH) is a FACT, not a fault: normal
 *   timeline rows are never styled as an error and never use a red
 *   colour. Only finding cards use an attention style (amber), and
 *   only findings are warnings.
 * - Timeline anchor labels are per-group (F-10, P035-T013-FIX-05),
 *   mirroring `renderTimeline` in `timeline.ts`: only the first
 *   event of a session group is `SESSION_ANCHOR`; a workspace
 *   group's first event is `WORKSPACE_START`, and an ungrouped event
 *   carries no anchor (it shows its transition, or `RECORDED`).
 * - Privacy (§7): the report never contains raw command text,
 *   command output, environment variables, or conversation records —
 *   the event type carries none of those fields, and this module
 *   renders only fields that exist on `RunScopeEvent` /
 *   `RunScopeFinding`. Home-directory prefixes in paths are replaced
 *   with `~`, matching `export --redact`. Every dynamic field is
 *   HTML-escaped.
 * - Rule thresholds are read from `RULES` (the single owner), never
 *   restated as literals in this file.
 */

import { homedir } from 'node:os';
import { groupKeyForEvent } from '../core/analyzer.ts';
import { RULES } from '../core/types.ts';
import type { RunScopeEvent, RunScopeFinding } from '../core/types.ts';
import type { AnalysisResult } from '../core/analyzer.ts';

/** Options for the report generator (all optional). */
export interface HtmlReportOptions {
  /** Home directory whose prefix is replaced with `~`; defaults to `os.homedir()`. */
  homeDir?: string;
  /** ISO-8601 generation timestamp shown in the footer; defaults to now. */
  generatedAt?: string;
}

/** Escape a dynamic string for safe insertion into HTML text or attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Replace a home-directory prefix with `~` (same rule as
 * `export --redact` in `src/store/jsonl.ts`). `null` stays `null`.
 */
export function redactHomePath(
  value: string | null,
  homeDir: string,
): string | null {
  if (value === null || homeDir.length === 0) return value;
  if (value === homeDir) return '~';
  if (value.startsWith(`${homeDir}/`)) return `~${value.slice(homeDir.length)}`;
  if (value.startsWith(`${homeDir}\\`)) return `~${value.slice(homeDir.length)}`;
  return value;
}

/** Format one evidence value for display (paths are redacted). */
function formatEvidenceValue(
  value: unknown,
  homeDir: string,
): string {
  if (typeof value === 'string') {
    return redactHomePath(value, homeDir) ?? '(none)';
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value === null || value === undefined) return '(none)';
  return JSON.stringify(value) ?? '(none)';
}

/** Distinct non-null session ids among the events, in first-seen order. */
function distinctSessions(events: readonly RunScopeEvent[]): string[] {
  const seen = new Set<string>();
  for (const event of events) {
    if (event.session_id !== null && event.session_id !== '') {
      seen.add(event.session_id);
    }
  }
  return [...seen];
}

const NORMAL_TRANSITIONS = [
  'SAME_DIR',
  'DESCENDANT',
  'ANCESTOR',
  'SIBLING',
  'ANCHOR_RETURN',
  'REPO_SWITCH',
] as const;

/**
 * Generate the full static HTML report for one batch of events and
 * the analyzer result for them. Pure: no I/O, no clock except the
 * `generatedAt` option (pass a fixed value for deterministic output).
 */
export function generateHtmlReport(
  events: readonly RunScopeEvent[],
  analysis: AnalysisResult,
  options: HtmlReportOptions = {},
): string {
  const homeDir = options.homeDir ?? homedir();
  const generatedAt = options.generatedAt ?? new Date().toISOString();

  const sorted = [...events].sort((a, b) => {
    const aMs = Date.parse(a.timestamp);
    const bMs = Date.parse(b.timestamp);
    if (aMs !== bMs) return (Number.isNaN(aMs) ? 0 : aMs) - (Number.isNaN(bMs) ? 0 : bMs);
    return a.sequence - b.sequence;
  });

  const transitionByToEvent = new Map(
    analysis.transitions.map((t) => [t.to_event_id, t.transition]),
  );
  const findingWitnessIds = new Set<string>();
  for (const finding of analysis.findings) {
    for (const id of finding.event_ids) findingWitnessIds.add(id);
  }

  const sessions = distinctSessions(sorted);
  const timestamps = sorted
    .map((e) => Date.parse(e.timestamp))
    .filter((ms) => !Number.isNaN(ms));
  const timeRange =
    timestamps.length === 0
      ? '(no timestamps)'
      : `${new Date(Math.min(...timestamps)).toISOString()} — ${new Date(Math.max(...timestamps)).toISOString()}`;

  const esc = escapeHtml;
  const redact = (value: string | null): string =>
    esc(redactHomePath(value, homeDir) ?? '(unresolved)');

  // F-10 (P035-T013-FIX-05): the anchor label is per-group, mirroring
  // `renderTimeline` in timeline.ts — only the first event of a
  // *session* group is a SESSION_ANCHOR. A workspace group's first
  // event is WORKSPACE_START; an ungrouped event has no anchor and
  // falls through to its transition (RECORDED when there is none).
  // A group-first event never has an incoming transition (transitions
  // are computed between consecutive events within one group), so the
  // per-group label and the transition lookup never compete.
  const groupFirstLabel = new Map<string, string>();
  const seenGroups = new Set<string>();
  for (const event of sorted) {
    const key = groupKeyForEvent(event);
    if (key === null) continue;
    const mapKey = `${key.kind}:${key.key}`;
    if (seenGroups.has(mapKey)) continue;
    seenGroups.add(mapKey);
    groupFirstLabel.set(
      event.event_id,
      key.kind === 'session' ? 'SESSION_ANCHOR' : 'WORKSPACE_START',
    );
  }

  // --- Timeline rows -------------------------------------------------------
  const timelineRows: string[] =
    sorted.length === 0
      ? [
          '<tr class="timeline-row"><td colspan="7">No events recorded yet.</td></tr>',
        ]
      : sorted.map((event) => {
          const transition =
            groupFirstLabel.get(event.event_id) ??
            transitionByToEvent.get(event.event_id) ??
            'RECORDED';
          const isWitness = findingWitnessIds.has(event.event_id);
          const rowClass = isWitness
            ? 'timeline-row timeline-row--finding'
            : 'timeline-row';
          const sessionLabel =
            event.session_id !== null && event.session_id !== ''
              ? event.session_id
              : event.workspace_id !== null && event.workspace_id !== ''
                ? `workspace ${event.workspace_id}`
                : '(ungrouped)';
          return (
            `<tr class="${rowClass}">` +
            `<td>${esc(event.event_id)}</td>` +
            `<td>${esc(event.timestamp)}</td>` +
            `<td>${esc(sessionLabel)}</td>` +
            `<td>${redact(event.cwd)}</td>` +
            `<td>${redact(event.repo_root)}</td>` +
            `<td>${esc(transition)}</td>` +
            `<td>${esc(event.command_kind)}</td>` +
            `</tr>`
          );
        });

  // --- Finding cards --------------------------------------------------------
  const findingCards: string[] =
    analysis.findings.length === 0
      ? ['<p>No findings. Directory changes in the timeline above are facts, not faults.</p>']
      : analysis.findings.map((finding: RunScopeFinding) => {
          const evidenceRows = Object.entries(finding.evidence)
            .map(
              ([key, value]) =>
                `<tr><th scope="row">${esc(key)}</th><td>${esc(formatEvidenceValue(value, homeDir))}</td></tr>`,
            )
            .join('\n');
          const witnessItems = finding.event_ids
            .map((id) => `<li>${esc(id)}</li>`)
            .join('\n');
          return (
            `<article class="finding finding--warning">` +
            `<h3>${esc(finding.rule_id)} <span class="severity">${esc(finding.severity)}</span></h3>` +
            `<p>${esc(finding.message)}</p>` +
            `<dl>` +
            `<dt>Finding ID</dt><dd>${esc(finding.finding_id)}</dd>` +
            `<dt>Session</dt><dd>${esc(finding.session_id ?? '(none)')}</dd>` +
            `<dt>Directory</dt><dd>${redact(finding.cwd)}</dd>` +
            `<dt>Confidence</dt><dd>${esc(finding.confidence)}</dd>` +
            `</dl>` +
            `<h4>Witness events</h4><ul>${witnessItems}</ul>` +
            `<h4>Evidence</h4><table class="evidence"><tbody>${evidenceRows}</tbody></table>` +
            `</article>`
          );
        });

  const probe = RULES.PATH_PROBE_LOOP;
  const cd = RULES.CD_NOT_PERSISTED;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>RunScope report</title>
<style>
body { font-family: system-ui, sans-serif; color: #1f2937; background: #ffffff; margin: 2em auto; max-width: 960px; padding: 0 1em; line-height: 1.5; }
h1 { font-size: 1.6em; }
h2 { font-size: 1.25em; border-bottom: 1px solid #d1d5db; padding-bottom: 0.25em; }
h3 { font-size: 1.1em; margin-bottom: 0.25em; }
h4 { font-size: 1em; margin-bottom: 0.25em; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; }
th, td { border: 1px solid #d1d5db; padding: 0.4em 0.6em; text-align: left; vertical-align: top; word-break: break-word; }
th { background: #f3f4f6; }
.timeline-row td { background: #ffffff; }
.timeline-row--finding td { background: #fffbeb; border-left: 4px solid #b45309; }
.finding { border: 1px solid #b45309; border-left: 4px solid #b45309; background: #fffbeb; padding: 0.75em 1em; margin: 1em 0; }
.finding .severity { font-size: 0.8em; font-weight: normal; color: #92400e; }
.evidence th { width: 30%; }
.summary dt { font-weight: bold; }
.summary dd { margin: 0 0 0.5em 0; }
footer { color: #6b7280; font-size: 0.85em; margin-top: 2em; }
code { background: #f3f4f6; padding: 0 0.25em; }
</style>
</head>
<body>
<h1>RunScope trajectory report</h1>
<section>
<h2>Summary</h2>
${sorted.length === 0 ? '<p>No events recorded yet. Install a hook or use <code>runscope exec</code>, then generate the report again.</p>' : ''}
<dl class="summary">
<dt>Events</dt><dd>${sorted.length}</dd>
<dt>Sessions</dt><dd>${sessions.length}</dd>
<dt>Findings</dt><dd>${analysis.findings.length}</dd>
<dt>Time range (UTC)</dt><dd>${esc(timeRange)}</dd>
</dl>
</section>
<section>
<h2>Rules</h2>
<p>A path transition is a fact, not a fault. Moving between directories — ${NORMAL_TRANSITIONS.join(', ')} — is normal work and is never shown as a fault. Only the two deterministic rules below can produce a finding, and only inside one reliable session (a session id supplied by the adapter with quality <code>exact</code> or <code>inferred</code>).</p>
<h3>CD_NOT_PERSISTED</h3>
<p>Only recognised literal syntax counts (a <code>cd</code> or <code>Set-Location</code> / <code>Push-Location</code> call with a literal path; variables, substitution, pipelines and multi-line shell syntax are not recognised). A finding is produced when the immediately next call in the same reliable session still starts from the directory the <code>cd</code> call started from — the directory change did not carry over to the next call. The fact alone is not a fault; it is evidence that the agent&apos;s stated directory intent did not persist.</p>
<h3>PATH_PROBE_LOOP</h3>
<p>A finding is produced when one reliable session makes at least ${probe.min_consecutive_probes} consecutive path-probe calls (<code>pwd</code>, <code>ls</code>, <code>Get-Location</code> and the other recognised probe forms, with no other call in between), all in the same directory, spanning at most ${probe.max_window_seconds} seconds from the first probe to the last. This is a conservative rule: not every run of directory checks is a fault, so the report lists the witness calls, the directory and the time span for review.</p>
<p>Rule thresholds come from the frozen rule constants: PATH_PROBE_LOOP needs at least ${probe.min_consecutive_probes} probes within ${probe.max_window_seconds} seconds in one directory; CD_NOT_PERSISTED needs recognised syntax only (${String(cd.recognized_syntax_only)}) and the next call starting from the same base directory (${String(cd.next_call_same_base_cwd)}). Both rules need a reliable session (${String(probe.reliable_session_required)}).</p>
</section>
<section>
<h2>Event timeline</h2>
<table>
<thead><tr><th>Event ID</th><th>Time (UTC)</th><th>Session</th><th>Working directory</th><th>Repository root</th><th>Transition</th><th>Command kind</th></tr></thead>
<tbody>
${timelineRows.join('\n')}
</tbody>
</table>
</section>
<section>
<h2>Findings</h2>
${findingCards.join('\n')}
</section>
<section>
<h2>Limitations</h2>
<ul>
<li>Live-hook behaviour was not verified by this report: it is generated from events already stored locally, and does not prove that a live Codex hook session captures every call.</li>
<li>Workspace-level events (no reliable session id) appear in the timeline but never produce a session-level finding.</li>
<li>Windows was not tested on this machine; filesystem behaviour on Windows is marked not tested.</li>
<li>Paths in this report are local paths. The home-directory prefix is replaced with <code>~</code> before display; review the paths before sharing the file. The report contains no raw command text, no command output, no environment variables and no conversation records.</li>
</ul>
</section>
<footer>Generated by RunScope at ${esc(generatedAt)}. Static single-file report: no network requests, no external styles, no scripts.</footer>
</body>
</html>
`;
}
````
--- END FILE: src/report/html.ts ---

### 10. `src/report/timeline.ts`

- SHA-256：`fc0d56ff8025d7d4d37a2ea9bf0ba2dfa3205579c76ced7666a2b26ebbb8b019`
- 字节：7538

--- START FILE: src/report/timeline.ts (SHA-256: fc0d56ff8025d7d4d37a2ea9bf0ba2dfa3205579c76ced7666a2b26ebbb8b019) ---
````typescript
/**
 * P035 RunScope — terminal timeline renderer (T010).
 *
 * Source: PROJECT_BOOK.md v1.0.0 §5.3 (terminal timeline format) and
 * §3.4–§3.5 (transitions / findings). Consumes only the frozen
 * analyzer output (`AnalysisResult`: transitions + findings) and the
 * frozen event type. Pure function: no I/O, no colour — normal
 * directory changes (SAME_DIR / DESCENDANT / ANCESTOR / SIBLING /
 * ANCHOR_RETURN) are facts and are NEVER rendered as red errors; this
 * module emits no ANSI escape codes at all.
 *
 * EVENT column priority (matches the §5.3 example):
 *   1. first event of a group (from the FULL store — see
 *      `groupFirstLabels`) -> SESSION_ANCHOR for a session group,
 *      WORKSPACE_START for a workspace group (F-10, same as html.ts)
 *   2. final witness of a PATH_PROBE_LOOP -> PATH_PROBE_LOOP
 *   3. second witness of a CD_NOT_PERSISTED -> CD_NOT_PERSISTED
 *   4. PATH_PROBE / CD_INTENT event      -> its command_kind
 *   5. otherwise                          -> the transition into it
 *   6. ungrouped event with no transition -> RECORDED
 * CALL column is the store sequence (`c001`, `c002`, …) as in §5.3.
 *
 * FIX-06 (P035-T013-FIX-06): the group-head labels must come from the
 * FULL event stream, not from the slice handed to `renderTimeline`.
 * `timeline --last N` slices the display after the full-store analysis
 * (F-02), so deriving group heads from the slice mislabels the first
 * surviving event of a group whose true head was cut off. Callers that
 * slice pass `groupFirstLabels(fullEvents)` via the options; when the
 * option is absent the labels are derived from the events given (the
 * unsliced case, unchanged behaviour).
 */

import { groupKeyForEvent } from '../core/analyzer.ts';
import type { AnalysisResult } from '../core/analyzer.ts';
import type { RunScopeEvent } from '../core/types.ts';

/** HH:MM:SS (UTC) from an ISO-8601 timestamp; '?' when unparseable. */
export function timeOfDay(timestamp: string): string {
  const ms = Date.parse(timestamp);
  if (Number.isNaN(ms)) return '??:??:??';
  return new Date(ms).toISOString().slice(11, 19);
}

/** Display order: timestamp, then store sequence as tie-break. */
function sortedEvents(
  events: readonly RunScopeEvent[],
): RunScopeEvent[] {
  return [...events].sort((a, b) => {
    const aMs = Date.parse(a.timestamp);
    const bMs = Date.parse(b.timestamp);
    if (aMs !== bMs) return (Number.isNaN(aMs) ? 0 : aMs) - (Number.isNaN(bMs) ? 0 : bMs);
    return a.sequence - b.sequence;
  });
}

/**
 * The anchor label of each group's first event, in first-appearance
 * order — the F-10 labels shared with `generateHtmlReport` in
 * `html.ts`: a session group's first event is `SESSION_ANCHOR`, a
 * workspace group's first event is `WORKSPACE_START`, an ungrouped
 * event gets no label. Pass the FULL event list when the rendered
 * list is a slice, so a cut-off group head is never re-assigned to
 * the first surviving event of the group (FIX-06).
 */
export function groupFirstLabels(
  events: readonly RunScopeEvent[],
): Map<string, 'SESSION_ANCHOR' | 'WORKSPACE_START'> {
  const labels = new Map<string, 'SESSION_ANCHOR' | 'WORKSPACE_START'>();
  const seenGroups = new Set<string>();
  for (const event of sortedEvents(events)) {
    const key = groupKeyForEvent(event);
    if (key === null) continue;
    const mapKey = `${key.kind}:${key.key}`;
    if (seenGroups.has(mapKey)) continue;
    seenGroups.add(mapKey);
    labels.set(
      event.event_id,
      key.kind === 'session' ? 'SESSION_ANCHOR' : 'WORKSPACE_START',
    );
  }
  return labels;
}

/** Options for `renderTimeline` (all optional). */
export interface RenderTimelineOptions {
  /**
   * Anchor labels computed from the FULL event stream (see
   * `groupFirstLabels`). When omitted they are derived from the
   * events being rendered.
   */
  groupFirstLabels?: ReadonlyMap<string, string>;
}

export function renderTimeline(
  events: readonly RunScopeEvent[],
  analysis: AnalysisResult,
  options: RenderTimelineOptions = {},
): string {
  const transitionByToEvent = new Map(
    analysis.transitions.map((t) => [t.to_event_id, t.transition]),
  );
  const loopFinalEventIds = new Set<string>();
  const cdSecondWitnessIds = new Set<string>();
  for (const finding of analysis.findings) {
    if (finding.rule_id === 'PATH_PROBE_LOOP') {
      const last = finding.event_ids[finding.event_ids.length - 1];
      if (last !== undefined) loopFinalEventIds.add(last);
    } else if (finding.rule_id === 'CD_NOT_PERSISTED') {
      const second = finding.event_ids[1];
      if (second !== undefined) cdSecondWitnessIds.add(second);
    }
  }

  const sorted = sortedEvents(events);

  // Group labels, in first-appearance order.
  const groupLabels = new Map<string, string>();
  for (const event of sorted) {
    const key = groupKeyForEvent(event);
    const label =
      key === null
        ? 'ungrouped'
        : key.kind === 'session'
          ? `session ${key.key}`
          : `workspace ${key.key}`;
    groupLabels.set(event.event_id, label);
  }

  // FIX-06: anchor labels come from the full store when the caller
  // passes them; otherwise derive them from the rendered events.
  const groupFirstLabel =
    options.groupFirstLabels ?? groupFirstLabels(sorted);

  const sessionCount = new Set(
    sorted
      .map((e) => groupKeyForEvent(e))
      .filter((k): k is { kind: 'session'; key: string } => k?.kind === 'session')
      .map((k) => k.key),
  ).size;

  const cwdWidth = Math.max(
    24,
    Math.min(
      48,
      ...sorted.map((e) => (e.cwd ?? '(unresolved)').length),
    ),
  );

  const lines: string[] = [];
  lines.push(
    `RunScope timeline — ${sorted.length} event(s) · ${sessionCount} session(s) · ${analysis.findings.length} finding(s)`,
  );

  let currentGroup: string | null = null;
  for (const event of sorted) {
    const group = groupLabels.get(event.event_id) ?? 'ungrouped';
    if (group !== currentGroup) {
      currentGroup = group;
      const repo =
        event.repo_root ??
        sorted.find((e) => groupLabels.get(e.event_id) === group && e.repo_root !== null)
          ?.repo_root ??
        '(no repo)';
      lines.push(`RunScope · ${group} · repo: ${repo}`);
      lines.push(
        `${'TIME'.padEnd(10)}${'CALL'.padEnd(7)}${'CWD'.padEnd(cwdWidth)} EVENT`,
      );
    }
    let eventLabel: string;
    const anchorLabel = groupFirstLabel.get(event.event_id);
    if (anchorLabel !== undefined) {
      eventLabel = anchorLabel;
    } else if (loopFinalEventIds.has(event.event_id)) {
      eventLabel = 'PATH_PROBE_LOOP';
    } else if (cdSecondWitnessIds.has(event.event_id)) {
      eventLabel = 'CD_NOT_PERSISTED';
    } else if (event.command_kind === 'PATH_PROBE' || event.command_kind === 'CD_INTENT') {
      eventLabel = event.command_kind;
    } else {
      eventLabel = transitionByToEvent.get(event.event_id) ?? 'RECORDED';
    }
    const call = `c${String(event.sequence).padStart(3, '0')}`;
    lines.push(
      `${timeOfDay(event.timestamp).padEnd(10)}${call.padEnd(7)}${(event.cwd ?? '(unresolved)').padEnd(cwdWidth)} ${eventLabel}`,
    );
  }

  lines.push('');
  if (analysis.findings.length === 0) {
    lines.push('Findings: none');
  } else {
    lines.push('Findings:');
    for (const finding of analysis.findings) {
      lines.push(
        `- [${finding.severity}] ${finding.rule_id}: ${finding.message} (events: ${finding.event_ids.join(', ')})`,
      );
    }
  }
  return lines.join('\n');
}
````
--- END FILE: src/report/timeline.ts ---

### 11. `src/store/config.ts`

- SHA-256：`fa7b3a000f8c5840272bdefa959bc64934f2c448f23e5d294cd322662cef6b24`
- 字节：3528

--- START FILE: src/store/config.ts (SHA-256: fa7b3a000f8c5840272bdefa959bc64934f2c448f23e5d294cd322662cef6b24) ---
````typescript
/**
 * P035 RunScope — local configuration, initial types + defaults (T002).
 *
 * Owner: T002 (initial types only). The store implementation — atomic file
 * write, load, merge, retention/prune — belongs to T004 and must only
 * accept configs that pass `isValidConfig` below. No I/O happens here.
 *
 * Source: PROJECT_BOOK.md v1.0.0 §7.3, IMPLEMENTATION_PLAN.md v1.0.0 §3.
 */

import { CONFIG_SCHEMA, RULES } from '../core/types.ts';
import type { RunScopeConfig } from '../core/types.ts';

export type { RunScopeConfig } from '../core/types.ts';

/** Default config shipped by `runscope init` (PROJECT_BOOK §7.3). */
export const DEFAULT_CONFIG: RunScopeConfig = {
  schema: CONFIG_SCHEMA,
  storage: 'platform-default',
  retention_days: 30,
  capture: {
    store_command_text: false,
    store_output: false,
    store_environment: false,
  },
  analysis: {
    probe_loop_min_count: RULES.PATH_PROBE_LOOP.min_consecutive_probes,
    probe_loop_max_gap_seconds: RULES.PATH_PROBE_LOOP.max_window_seconds,
    probe_loop_consecutive_only: true,
  },
  workspace_roots: [],
};

/** Fresh deep copy of the defaults; mutating the result never touches DEFAULT_CONFIG. */
export function createDefaultConfig(): RunScopeConfig {
  return {
    ...DEFAULT_CONFIG,
    capture: { ...DEFAULT_CONFIG.capture },
    analysis: { ...DEFAULT_CONFIG.analysis },
    workspace_roots: [...DEFAULT_CONFIG.workspace_roots],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Pure structural guard for a parsed config (e.g. from JSON on disk).
 * Accepts only configs whose privacy switches are literally `false` — a
 * config asking to store command text / output / environment is rejected,
 * not silently coerced. Analysis values must stay within sane bounds; the
 * frozen RULES values are the defaults, not a hard equality check, so a
 * user may tighten them (never loosen below min_consecutive_probes = 2).
 * Since T013-FIX-01 the analysis values are CONSUMED, not decorative
 * (F-08, option (a)): the CLI passes them to `analyzeEvents` as
 * `AnalyzerOptions` overrides for timeline/report.
 */
export function isValidConfig(value: unknown): value is RunScopeConfig {
  if (!isRecord(value)) return false;
  if (value['schema'] !== CONFIG_SCHEMA) return false;
  if (value['storage'] !== 'platform-default') return false;
  if (!isNonNegativeInteger(value['retention_days'])) return false;

  const capture = value['capture'];
  if (!isRecord(capture)) return false;
  if (
    capture['store_command_text'] !== false ||
    capture['store_output'] !== false ||
    capture['store_environment'] !== false
  ) {
    return false;
  }

  const analysis = value['analysis'];
  if (!isRecord(analysis)) return false;
  const minCount = analysis['probe_loop_min_count'];
  const maxGap = analysis['probe_loop_max_gap_seconds'];
  const consecutiveOnly = analysis['probe_loop_consecutive_only'];
  if (typeof minCount !== 'number' || !Number.isInteger(minCount) || minCount < 2) return false;
  if (typeof maxGap !== 'number' || !(maxGap > 0)) return false;
  if (typeof consecutiveOnly !== 'boolean') return false;

  const roots = value['workspace_roots'];
  if (!Array.isArray(roots) || !roots.every((r) => typeof r === 'string')) return false;

  return true;
}
````
--- END FILE: src/store/config.ts ---

### 12. `src/store/jsonl.ts`

- SHA-256：`693c9922d0ee3881fd7be35f0d927e4a168f5d1cc47c56975d4d1b80a5941435`
- 字节：35783

--- START FILE: src/store/jsonl.ts (SHA-256: 693c9922d0ee3881fd7be35f0d927e4a168f5d1cc47c56975d4d1b80a5941435) ---
````typescript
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
````
--- END FILE: src/store/jsonl.ts ---

### 13. `src/store/retention.ts`

- SHA-256：`a5ec47ea145b2fa044433f84e44a2a6859d4f6e2fe50ab554ed8129988288977`
- 字节：8295

--- START FILE: src/store/retention.ts (SHA-256: a5ec47ea145b2fa044433f84e44a2a6859d4f6e2fe50ab554ed8129988288977) ---
````typescript
/**
 * P035 RunScope — retention / pruning (T004).
 *
 * Owner: T004. Consumes only the frozen `RunScopeEvent` shape
 * (`schema === 'runscope.event/v1'` + ISO `timestamp`) and the
 * `retention_days` value from a validated `RunScopeConfig`.
 *
 * Rules (PROJECT_BOOK §7.3, §10.2):
 * - `retention_days = 0` disables scheduled deletion entirely.
 * - Otherwise an event is expired when `now - timestamp` is strictly
 *   greater than `retention_days` days (an event exactly at the cutoff
 *   is kept: retention is "at least N days", not "at most").
 * - Pruning rewrites `events.jsonl` atomically (tmp file + rename, via
 *   `writeFileAtomic` in ./jsonl.ts). Surviving lines — valid and
 *   corrupt alike — are preserved VERBATIM, so pruning never
 *   re-serializes, reorders, or silently drops a line it cannot judge.
 * - Lines that cannot be judged (unparseable JSON, wrong schema, or an
 *   unparseable timestamp) are KEPT and counted separately: pruning must
 *   never delete data it cannot date.
 * - Findings (`runscope.finding/v1`) carry no timestamp in the frozen
 *   schema, so they cannot be pruned by age. They are left untouched by
 *   `pruneStore`; deleting them is `deleteAllData`'s job (jsonl.ts).
 *   This is a deliberate, documented limitation — see HANDOFF.
 * - Index after pruning (T012-FIX-01b): `pruneStore` rewrites
 *   `events.jsonl` when it deletes expired events. Since a fresh
 *   `JsonlStore` instance now seeds from the on-disk `index.json`
 *   (O(1)) instead of always re-scanning, a stale index left behind
 *   by pruning would be adopted as-is and its over-counted `events`
 *   would persist. `pruneStore` therefore rebuilds the index
 *   (`rebuildIndex`) right after a pruning rewrite, so the on-disk
 *   index is true again before any later instance seeds from it.
 *   When nothing was deleted (`rewritten: false`) the index is still
 *   true and is left untouched (no rebuild, no rewrite).
 */

import { readFile } from 'node:fs/promises';
import { EVENT_SCHEMA } from '../core/types.ts';
import type { RunScopeConfig } from '../core/types.ts';
import { eventsPath, readEventsFile, rebuildIndex, writeFileAtomic } from './jsonl.ts';

export const MS_PER_DAY = 86_400_000 as const;

/**
 * Cutoff instant: events older than this are expired. Returns null when
 * retention is disabled (`retention_days === 0`) — callers must treat
 * null as "delete nothing".
 */
export function retentionCutoff(
  retentionDays: number,
  now: Date = new Date(),
): Date | null {
  if (retentionDays === 0) return null;
  return new Date(now.getTime() - retentionDays * MS_PER_DAY);
}

/**
 * Pure expiry check. Unparseable timestamps are NEVER expired (fail
 * closed towards keeping data we cannot date). `now` defaults to the
 * current time; pass an explicit value in tests for determinism.
 */
export function isExpired(
  timestamp: string,
  retentionDays: number,
  now: Date = new Date(),
): boolean {
  if (retentionDays === 0) return false;
  const cutoff = retentionCutoff(retentionDays, now);
  if (cutoff === null) return false;
  const when = Date.parse(timestamp);
  if (Number.isNaN(when)) return false;
  return when < cutoff.getTime();
}

export interface PruneResult {
  /** Valid events deleted as expired. */
  deleted: number;
  /** Valid, unexpired events kept. */
  kept: number;
  /** Corrupt / wrong-schema lines kept verbatim (never judged). */
  keptCorrupt: number;
  /** Valid-schema lines with an unparseable timestamp, kept verbatim. */
  keptUnparseable: number;
  /** Total non-empty lines seen before pruning. */
  totalLines: number;
  /** True when the file was actually rewritten (deleted > 0). */
  rewritten: boolean;
}

/**
 * Prune one events JSONL file in place (atomically). Missing file is a
 * no-op returning zeros, not an error. When nothing is expired the file
 * is left byte-identical (no rewrite, `rewritten: false`).
 */
export async function pruneEventsFile(
  eventsFilePath: string,
  retentionDays: number,
  now: Date = new Date(),
): Promise<PruneResult> {
  const empty: PruneResult = {
    deleted: 0,
    kept: 0,
    keptCorrupt: 0,
    keptUnparseable: 0,
    totalLines: 0,
    rewritten: false,
  };
  let text: string;
  try {
    text = await readFile(eventsFilePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return empty;
    throw error;
  }
  if (retentionDays === 0) {
    // Retention disabled: count, do not touch.
    for (const line of text.split('\n')) {
      if (line.length === 0) continue;
      empty.totalLines += 1;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line) as unknown;
      } catch {
        empty.keptCorrupt += 1;
        continue;
      }
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as Record<string, unknown>)['schema'] === EVENT_SCHEMA &&
        typeof (parsed as Record<string, unknown>)['timestamp'] === 'string' &&
        !Number.isNaN(Date.parse((parsed as Record<string, unknown>)['timestamp'] as string))
      ) {
        empty.kept += 1;
      } else if (
        typeof parsed === 'object' &&
        parsed !== null &&
        (parsed as Record<string, unknown>)['schema'] === EVENT_SCHEMA
      ) {
        empty.keptUnparseable += 1;
      } else {
        empty.keptCorrupt += 1;
      }
    }
    return empty;
  }

  const cutoff = retentionCutoff(retentionDays, now);
  const keptLines: string[] = [];
  const result: PruneResult = { ...empty };
  for (const line of text.split('\n')) {
    if (line.length === 0) continue;
    result.totalLines += 1;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line) as unknown;
    } catch {
      result.keptCorrupt += 1;
      keptLines.push(line);
      continue;
    }
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      (parsed as Record<string, unknown>)['schema'] !== EVENT_SCHEMA
    ) {
      result.keptCorrupt += 1;
      keptLines.push(line);
      continue;
    }
    const timestamp = (parsed as Record<string, unknown>)['timestamp'];
    if (typeof timestamp !== 'string' || Number.isNaN(Date.parse(timestamp))) {
      result.keptUnparseable += 1;
      keptLines.push(line);
      continue;
    }
    if (cutoff !== null && Date.parse(timestamp) < cutoff.getTime()) {
      result.deleted += 1;
      continue;
    }
    result.kept += 1;
    keptLines.push(line);
  }
  if (result.deleted === 0) return result;
  const content = keptLines.length > 0 ? `${keptLines.join('\n')}\n` : '';
  await writeFileAtomic(eventsFilePath, content);
  result.rewritten = true;
  return result;
}

export interface PruneStoreResult extends PruneResult {
  /** Retention value that was applied (`0` = disabled, nothing deleted). */
  retentionDays: number;
}

/**
 * Prune a store directory using its config's `retention_days`.
 * Findings are untouched (no timestamp — see header). The caller owns
 * the config; pass a validated config (e.g. from `loadConfigFile`).
 * After a pruning rewrite the on-disk `index.json` is rebuilt from a
 * scan (`rebuildIndex`), so a later fresh `JsonlStore` instance that
 * seeds from the index (T012-FIX-01b) sees true counts; the returned
 * `PruneStoreResult` is unchanged by that refresh (same fields and
 * values as before). When nothing was deleted the index is left
 * untouched.
 */
export async function pruneStore(
  dir: string,
  config: RunScopeConfig,
  now: Date = new Date(),
): Promise<PruneStoreResult> {
  const result = await pruneEventsFile(eventsPath(dir), config.retention_days, now);
  if (result.rewritten) await rebuildIndex(dir);
  return { ...result, retentionDays: config.retention_days };
}

/**
 * Count expired events in a store without deleting anything.
 * Corrupt lines are reported via `skipped` (they would be kept by prune).
 */
export async function countExpiredEvents(
  dir: string,
  retentionDays: number,
  now: Date = new Date(),
): Promise<{ expired: number; total: number; skipped: number }> {
  const { records, skipped, totalLines } = await readEventsFile(dir);
  let expired = 0;
  for (const event of records) {
    if (isExpired(event.timestamp, retentionDays, now)) expired += 1;
  }
  return { expired, total: totalLines, skipped };
}
````
--- END FILE: src/store/retention.ts ---

### 14. `tests/fixture-loader.ts`

- SHA-256：`859b6a882393020af3c4c3f360bdcab776cf3f38d728d3c61f1bf5ac12fa0930`
- 字节：3046

--- START FILE: tests/fixture-loader.ts (SHA-256: 859b6a882393020af3c4c3f360bdcab776cf3f38d728d3c61f1bf5ac12fa0930) ---
````typescript
/**
 * P035-T007 shared test helper: load the 40 fixed trace fixtures.
 *
 * Only used by the oracle and trace-suite tests. Fixtures live in
 * `fixtures/traces/{abnormal,normal}/*.json`; every file carries its
 * own `expected_findings` (rule_id + minimal event_ids + key evidence
 * values) and `expected_transitions` manifest.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  PathTransition,
  RunScopeEvent,
  RuleId,
} from '../src/core/types.ts';

/** One expected finding from a fixture manifest (evidence is a subset). */
export interface ExpectedFinding {
  rule_id: RuleId;
  event_ids: string[];
  evidence: Record<string, unknown>;
}

export interface TraceFixture {
  trace_id: string;
  kind: 'abnormal' | 'normal';
  category: string;
  description: string;
  synthetic: boolean;
  platform: 'posix' | 'win32';
  workspace_root: string | null;
  events: RunScopeEvent[];
  expected_findings: ExpectedFinding[];
  expected_transitions: PathTransition[];
  notes?: string;
}

/** Directory that holds the `abnormal/` and `normal/` fixture folders. */
export function tracesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, '..', 'fixtures', 'traces');
}

/** Load all 40 fixtures, sorted by trace_id (`ab-*` then `n-*`). */
export function loadTraces(): TraceFixture[] {
  const dir = tracesDir();
  const fixtures: TraceFixture[] = [];
  for (const sub of ['abnormal', 'normal']) {
    const names = readdirSync(join(dir, sub))
      .filter((name) => name.endsWith('.json'))
      .sort();
    for (const name of names) {
      const parsed: unknown = JSON.parse(
        readFileSync(join(dir, sub, name), 'utf8'),
      );
      const fixture = parsed as TraceFixture;
      if (fixture.synthetic !== true) {
        throw new Error(`${name}: fixture is missing synthetic: true`);
      }
      fixtures.push(fixture);
    }
  }
  fixtures.sort((a, b) => (a.trace_id < b.trace_id ? -1 : 1));
  return fixtures;
}

/**
 * Normalize a finding (production or oracle) to the manifest shape so
 * the two can be compared: rule, minimal witness ids, evidence.
 */
export interface NormalizedFinding {
  rule_id: RuleId;
  event_ids: string[];
  evidence: Record<string, unknown>;
}

export function normalizeFinding(finding: {
  rule_id: RuleId;
  event_ids: string[];
  evidence: unknown;
}): NormalizedFinding {
  const evidence = finding.evidence as Record<string, unknown>;
  return {
    rule_id: finding.rule_id,
    event_ids: [...finding.event_ids],
    evidence: { ...evidence },
  };
}

/** Sort findings deterministically by first witness event id. */
export function sortFindings(
  findings: NormalizedFinding[],
): NormalizedFinding[] {
  return [...findings].sort((a, b) => {
    const aFirst = a.event_ids[0] ?? '';
    const bFirst = b.event_ids[0] ?? '';
    if (aFirst !== bFirst) return aFirst < bFirst ? -1 : 1;
    return a.rule_id < b.rule_id ? -1 : 1;
  });
}
````
--- END FILE: tests/fixture-loader.ts ---

### 15. `tests/fixtures/report/events.json`

- SHA-256：`eb5201216abc49a7976c625d2bbc32dbd3f9f4ab70cd3c3b67518cc54af7cfd5`
- 字节：5681

--- START FILE: tests/fixtures/report/events.json (SHA-256: eb5201216abc49a7976c625d2bbc32dbd3f9f4ab70cd3c3b67518cc54af7cfd5) ---
````typescript
{"description":"Fixed report fixture: one reliable session with a CD_NOT_PERSISTED pair and a PATH_PROBE_LOOP run, normal directory moves, one workspace-only event, and one cwd carrying an injection payload used to assert HTML escaping. All ids, timestamps and paths are fixed — no randomness, no clock reads.","events":[{"adapter":"codex","command_family":"other","command_kind":"OTHER","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e01","execution_id":"exec_rep_01","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":1,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:00.000Z","tool_call_id":"tool_rep_01","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"cd","command_kind":"CD_INTENT","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e02","execution_id":"exec_rep_02","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":2,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:02.000Z","tool_call_id":"tool_rep_02","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"other","command_kind":"OTHER","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e03","execution_id":"exec_rep_03","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":3,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:04.000Z","tool_call_id":"tool_rep_03","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"pwd","command_kind":"PATH_PROBE","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e04","execution_id":"exec_rep_04","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":4,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:06.000Z","tool_call_id":"tool_rep_04","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"pwd","command_kind":"PATH_PROBE","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e05","execution_id":"exec_rep_05","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":5,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:08.000Z","tool_call_id":"tool_rep_05","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"pwd","command_kind":"PATH_PROBE","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e06","execution_id":"exec_rep_06","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":6,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:10.000Z","tool_call_id":"tool_rep_06","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"other","command_kind":"OTHER","cwd":"/home/testuser/work/monorepo/apps/web","cwd_key":"/home/testuser/work/monorepo/apps/web","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e07","execution_id":"exec_rep_07","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":7,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:12.000Z","tool_call_id":"tool_rep_07","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"other","command_kind":"OTHER","cwd":"/home/testuser/work/monorepo","cwd_key":"/home/testuser/work/monorepo","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e08","execution_id":"exec_rep_08","exit_code":0,"os_pid":null,"repo_root":"/home/testuser/work/monorepo","repo_root_status":"found","schema":"runscope.event/v1","sequence":8,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:14.000Z","tool_call_id":"tool_rep_08","workspace_id":"workspace_01"},{"adapter":"codex","command_family":"other","command_kind":"OTHER","cwd":"/home/testuser/work/<script>alert(1)</script>","cwd_key":"/home/testuser/work/<script>alert(1)</script>","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e09","execution_id":"exec_rep_09","exit_code":0,"os_pid":null,"repo_root":null,"repo_root_status":"not_git","schema":"runscope.event/v1","sequence":9,"session_id":"session_rep","session_quality":"exact","timestamp":"2026-11-29T10:00:16.000Z","tool_call_id":"tool_rep_09","workspace_id":"workspace_01"},{"adapter":"exec","command_family":"pwd","command_kind":"PATH_PROBE","cwd":"/home/testuser/work/other","cwd_key":"/home/testuser/work/other","cwd_status":"resolved","duration_ms":5,"event_id":"rep_e10","execution_id":"exec_rep_10","exit_code":0,"os_pid":null,"repo_root":null,"repo_root_status":"not_git","schema":"runscope.event/v1","sequence":10,"session_id":null,"session_quality":"workspace","timestamp":"2026-11-29T10:00:18.000Z","tool_call_id":null,"workspace_id":"workspace_02"}],"home_dir_for_redaction":"/home/testuser","synthetic":true,"trace_id":"report-fixture-01"}
````
--- END FILE: tests/fixtures/report/events.json ---
