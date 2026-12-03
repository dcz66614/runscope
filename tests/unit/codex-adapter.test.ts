/**
 * P035-T008 Codex adapter tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run with `node --test tests/unit/codex-adapter.test.ts` or via
 * `npm test` (whole suite).
 *
 * Coverage contract (task card P035-T008, as corrected by P035-T008-FIX):
 * - ONE-CALL-ONE-EVENT: a `PreToolUse` hook payload produces one
 *   `runscope.event/v1` with session_id, session_quality,
 *   tool_call_id, cwd, cwd_key, repo_root; a `PostToolUse` payload
 *   creates NO event (it is parsed, then ignored as a no-op — the
 *   append-only store offers no update-by-`tool_call_id` to merge
 *   exit_code/duration_ms onto the Pre event). A Post arriving with
 *   no corresponding Pre likewise creates nothing. The deleted
 *   `CodexCallTracker` (in-process pairing) is gone: hook calls run
 *   as separate processes and could never share it, and pairing two
 *   events per call was the defect.
 * - End-to-end invariant (real adapter + real store + frozen
 *   analyzer): 1x `cd` (Pre+Post) + 1x `pwd` (Pre+Post, cd
 *   persisted) -> 0 findings; 2x `pwd` (Pre+Post each) -> 0
 *   findings; 3x `pwd` (Pre+Post each) -> exactly 1
 *   `PATH_PROBE_LOOP` with a 3-event witness. One documented
 *   all-base variant: `cd` + `pwd` both starting at base yields
 *   exactly 1 `CD_NOT_PERSISTED` — the frozen analyzer's intended
 *   true positive (fixture ab-01), not a duplication artifact; the
 *   fix removes the second (Pre-vs-own-Post) finding, not the
 *   detection itself.
 * - Command text goes to `classifyCommand` only and never appears
 *   in the event (privacy invariant, asserted with the frozen
 *   `FORBIDDEN_PERSISTED_FIELDS` list).
 * - `tool_use_id` missing -> `tool_call_id: null`, but
 *   `session_quality` stays `'exact'`: the session id is
 *   adapter-supplied, so only the tool-call link is lost
 *   (P035-T013-FIX-05 / F-09 — the old `'inferred'` downgrade
 *   contradicted the `types.ts` definition of `inferred`).
 * - Hooks are read-only: the adapter never mutates its input object
 *   (deep-frozen input), never returns a deny/rewrite, and the
 *   executable entrypoint exits 0 with empty stdout.
 * - Non-shell tools / unknown hook events / malformed stdin are
 *   `ignored`, never fatal.
 * - Snapshot fallback: workspace-level events with `session_id:
 *   null`, `session_quality: 'workspace'`, `tool_call_id: null`,
 *   `command_kind: 'UNKNOWN'`; nothing about a session is faked.
 *
 * All commands, cwds and session ids in this file are synthetic.
 * No live Codex call is made here (live check is recorded in
 * `evidence/adapters/codex-live-check.md`: 0 hook events observed
 * on this VM — the adapter is tested against the documented wire
 * format, as in the T001 spike).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  codexHookStdinToEvent,
  codexHookToEvent,
  collectWorkspaceSnapshot,
  extractCodexExitCode,
  listWorkspaceDirectories,
  runCodexHookMain,
} from '../../src/adapters/codex.ts';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import { JsonlStore } from '../../src/store/jsonl.ts';

const REPO_ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const ADAPTER_PATH = join(REPO_ROOT, 'src', 'adapters', 'codex.ts');
const FIXED_NOW = new Date('2026-11-30T01:50:00.000Z');

/** A temp dir that looks like a git worktree root (`.git/HEAD`). */
function makeGitDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'p035-t008-git-'));
  mkdirSync(join(dir, '.git'));
  writeFileSync(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main\n', 'utf8');
  mkdirSync(join(dir, 'sub'));
  return dir;
}

function prePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hook_event_name: 'PreToolUse',
    session_id: 'thr_synth_t008_001',
    tool_use_id: 'call_synth_t008_001',
    tool_name: 'Bash',
    cwd: '/tmp/p035-t008-synth',
    tool_input: { command: 'pwd' },
    ...overrides,
  };
}

function postPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    hook_event_name: 'PostToolUse',
    session_id: 'thr_synth_t008_001',
    tool_use_id: 'call_synth_t008_001',
    tool_name: 'Bash',
    cwd: '/tmp/p035-t008-synth',
    tool_input: { command: 'pwd' },
    tool_response: { output: 'synthetic output, never persisted' },
    exit_code: 0,
    ...overrides,
  };
}

function deepFreeze(value: unknown): unknown {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

/** The exact frozen event key set (PROJECT_BOOK §7.1) — no more, no less. */
const EVENT_KEYS = [
  'schema',
  'event_id',
  'timestamp',
  'adapter',
  'workspace_id',
  'session_id',
  'session_quality',
  'tool_call_id',
  'execution_id',
  'os_pid',
  'cwd',
  'cwd_key',
  'cwd_status',
  'repo_root',
  'repo_root_status',
  'command_kind',
  'command_family',
  'exit_code',
  'duration_ms',
  'sequence',
].sort();

test('PreToolUse Bash pwd -> exact-session event, cwd + repo root resolved', () => {
  const gitDir = makeGitDir();
  try {
    const result = codexHookToEvent(prePayload({ cwd: gitDir }), {
      now: () => FIXED_NOW,
    });
    assert.equal(result.kind, 'event');
    if (result.kind !== 'event') return;
    const e = result.event;
    assert.equal(e.schema, 'runscope.event/v1');
    assert.equal(e.adapter, 'codex');
    assert.equal(e.session_id, 'thr_synth_t008_001');
    assert.equal(e.session_quality, 'exact');
    assert.equal(e.tool_call_id, 'call_synth_t008_001');
    assert.equal(e.cwd, gitDir);
    // F-11: only the key is case-folded on win32, never the display path.
    assert.equal(e.cwd_key, process.platform === 'win32' ? gitDir.toLowerCase() : gitDir);
    assert.equal(e.cwd_status, 'resolved');
    assert.equal(e.repo_root, gitDir);
    assert.equal(e.repo_root_status, 'found');
    assert.equal(e.command_kind, 'PATH_PROBE');
    assert.equal(e.command_family, 'pwd');
    assert.equal(e.os_pid, null);
    assert.equal(e.exit_code, null);
    assert.equal(e.duration_ms, null);
    assert.equal(e.timestamp, '2026-11-30T01:50:00.000Z');
    assert.equal(e.sequence, 0);
    assert.notEqual(e.event_id, e.execution_id);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('PreToolUse in a subdir resolves repo root to the worktree root', () => {
  const gitDir = makeGitDir();
  try {
    const result = codexHookToEvent(prePayload({ cwd: join(gitDir, 'sub') }), {
      now: () => FIXED_NOW,
    });
    assert.equal(result.kind, 'event');
    if (result.kind !== 'event') return;
    assert.equal(result.event.cwd, join(gitDir, 'sub'));
    assert.equal(result.event.repo_root, gitDir);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('command classification comes from the classifier, never re-parsed here', () => {
  const cases: Array<[string, string, string]> = [
    ['ls', 'PATH_PROBE', 'ls'],
    ['cd sub', 'CD_INTENT', 'cd'],
    ['cd sub && pwd', 'UNKNOWN', 'cd'],
    ['git status', 'OTHER', 'other'],
    ['pwd -L', 'OTHER', 'pwd'],
  ];
  for (const [command, kind, family] of cases) {
    const result = codexHookToEvent(
      prePayload({ tool_input: { command } }),
      { now: () => FIXED_NOW },
    );
    assert.equal(result.kind, 'event', command);
    if (result.kind !== 'event') continue;
    assert.equal(result.event.command_kind, kind, command);
    assert.equal(result.event.command_family, family, command);
  }
});

test('PostToolUse creates NO event (one call, one event); exit_code is parsed, never persisted', () => {
  // Same tool_use_id as the Pre: a Post must not create a second event.
  const result = codexHookToEvent(postPayload({ exit_code: 3 }), {
    now: () => FIXED_NOW,
  });
  assert.equal(result.kind, 'ignored');
  if (result.kind !== 'ignored') return;
  assert.ok(
    result.reason.startsWith('PostToolUse does not create an event'),
    result.reason,
  );
  // The wire value is still parsed (helper stays testable for a future
  // store-update design) — it is just never turned into an event.
  assert.equal(extractCodexExitCode(postPayload({ exit_code: 3 })), 3);
  assert.equal(
    extractCodexExitCode(
      postPayload({ exit_code: undefined, tool_response: { exit_code: 7 } }),
    ),
    7,
  );
  // A Post with no corresponding Pre likewise creates nothing.
  const orphan = codexHookToEvent(
    postPayload({ tool_use_id: 'call_synth_t008_never_seen' }),
    { now: () => FIXED_NOW },
  );
  assert.equal(orphan.kind, 'ignored');
});

test('missing tool_use_id -> tool_call_id null, session_quality stays exact (F-09)', () => {
  const payload = prePayload();
  delete payload['tool_use_id'];
  const result = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(result.kind, 'event');
  if (result.kind !== 'event') return;
  assert.equal(result.event.tool_call_id, null);
  assert.equal(result.event.session_id, 'thr_synth_t008_001');
  // F-09: the session id is adapter-supplied, so its quality is
  // 'exact' even when the tool-call link is missing; only
  // tool_call_id degrades. 'inferred' is reserved for a session id
  // derived from a documented, deterministic link (types.ts).
  assert.equal(result.event.session_quality, 'exact');
});

test('missing session_id -> null session, workspace/unknown quality (never guessed)', () => {
  const payload = prePayload();
  delete payload['session_id'];
  const withWorkspace = codexHookToEvent(payload, {
    now: () => FIXED_NOW,
    workspaceId: 'ws_synth_001',
  });
  assert.equal(withWorkspace.kind, 'event');
  if (withWorkspace.kind === 'event') {
    assert.equal(withWorkspace.event.session_id, null);
    assert.equal(withWorkspace.event.session_quality, 'workspace');
  }
  const withoutWorkspace = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(withoutWorkspace.kind, 'event');
  if (withoutWorkspace.kind === 'event') {
    assert.equal(withoutWorkspace.event.session_id, null);
    assert.equal(withoutWorkspace.event.session_quality, 'unknown');
  }
});

test('missing / unresolvable cwd -> null cwd + status, never a guessed path', () => {
  const missing = codexHookToEvent(
    prePayload({ cwd: '/tmp/p035-t008-definitely-not-here-xyz' }),
    { now: () => FIXED_NOW },
  );
  assert.equal(missing.kind, 'event');
  if (missing.kind === 'event') {
    assert.equal(missing.event.cwd, null);
    assert.equal(missing.event.cwd_key, null);
    assert.equal(missing.event.cwd_status, 'missing');
    assert.equal(missing.event.repo_root, null);
    assert.equal(missing.event.repo_root_status, 'unavailable');
  }
  const noCwd = prePayload();
  delete noCwd['cwd'];
  const absent = codexHookToEvent(noCwd, { now: () => FIXED_NOW });
  assert.equal(absent.kind, 'event');
  if (absent.kind === 'event') {
    assert.equal(absent.event.cwd, null);
    assert.equal(absent.event.cwd_status, 'invalid');
  }
});

test('non-shell tools, unknown hook events and bad stdin are ignored, never fatal', () => {
  assert.deepEqual(
    codexHookToEvent(prePayload({ tool_name: 'Read' })),
    { kind: 'ignored', reason: 'non-shell tool ignored: Read' },
  );
  const unknownEvent = codexHookToEvent(
    prePayload({ hook_event_name: 'PermissionRequest' }),
  );
  assert.equal(unknownEvent.kind, 'ignored');
  assert.deepEqual(codexHookToEvent('not an object'), {
    kind: 'ignored',
    reason: 'hook payload is not a JSON object',
  });
  assert.deepEqual(codexHookToEvent(prePayload({ tool_name: '' })), {
    kind: 'ignored',
    reason: 'missing tool_name',
  });
  const badJson = codexHookStdinToEvent('{not json', { now: () => FIXED_NOW });
  assert.deepEqual(badJson, {
    kind: 'ignored',
    reason: 'hook stdin is not valid JSON',
  });
  // exec_command (unified exec) is observed, like Bash.
  const execTool = codexHookToEvent(prePayload({ tool_name: 'exec_command' }), {
    now: () => FIXED_NOW,
  });
  assert.equal(execTool.kind, 'event');
});

test('adapter never mutates its input object (read-only hook)', () => {
  const payload = prePayload({ tool_input: { command: 'ls' } });
  deepFreeze(payload);
  const before = JSON.stringify(payload);
  const result = codexHookToEvent(payload, { now: () => FIXED_NOW });
  assert.equal(result.kind, 'event');
  assert.equal(JSON.stringify(payload), before);
});

test('event carries exactly the frozen keys and no forbidden field', () => {
  const result = codexHookToEvent(
    prePayload({
      tool_input: { command: 'cd /tmp/p035-t008-never-store-xyz' },
      // A stray tool_response on a Pre must never leak into the event.
      tool_response: { output: 'synthetic output, never persisted' },
    }),
    { now: () => FIXED_NOW },
  );
  assert.equal(result.kind, 'event');
  if (result.kind !== 'event') return;
  assert.deepEqual(Object.keys(result.event).sort(), EVENT_KEYS);
  const serialized = JSON.stringify(result.event);
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.ok(!serialized.includes(`"${field}":`), `forbidden key ${field}`);
  }
  // The raw command text itself never appears in the event.
  assert.ok(!serialized.includes('cd /tmp/p035-t008-never-store-xyz'));
  assert.ok(!serialized.includes('never-store-xyz'));
  assert.ok(!serialized.includes('synthetic output, never persisted'));
  assert.ok(!serialized.includes('tool_response'));
});

test('Post is a no-op in the store: Pre persists once, its Post writes nothing', async () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-postnoop-'));
  try {
    const pre = await runCodexHookMain(JSON.stringify(prePayload()), {
      storeDir,
      now: () => FIXED_NOW,
    });
    assert.equal(pre.status, 'event');
    assert.equal(pre.storedEvent?.sequence, 1);
    // Same call's Post: ignored, store unchanged, exit_code NOT merged
    // (the store is append-only; see src/adapters/codex.ts header).
    const post = await runCodexHookMain(
      JSON.stringify(postPayload({ exit_code: 0, duration_ms: 42 })),
      { storeDir, now: () => FIXED_NOW },
    );
    assert.equal(post.status, 'ignored');
    assert.equal(post.storedEvent, undefined);
    const store = new JsonlStore(storeDir);
    const read = await store.readEvents();
    assert.equal(read.records.length, 1);
    assert.equal(read.records[0]?.tool_call_id, 'call_synth_t008_001');
    assert.equal(read.records[0]?.exit_code, null);
    assert.equal(read.records[0]?.duration_ms, null);
    // A Post with no Pre at all is likewise ignored and writes nothing.
    const orphan = await runCodexHookMain(
      JSON.stringify(postPayload({ tool_use_id: 'call_synth_t008_never_seen' })),
      { storeDir, now: () => FIXED_NOW },
    );
    assert.equal(orphan.status, 'ignored');
    assert.equal((await store.readEvents()).records.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('snapshot fallback: workspace-level events, no session faked', () => {
  const gitDir = makeGitDir();
  const missing = '/tmp/p035-t008-definitely-not-here-xyz';
  const dirs = [gitDir, join(gitDir, 'sub'), missing];
  const before = [...dirs];
  const events = collectWorkspaceSnapshot(dirs, {
    workspaceId: 'ws_synth_001',
    now: () => FIXED_NOW,
  });
  assert.deepEqual(dirs, before);
  assert.equal(events.length, 3);
  for (const e of events) {
    assert.equal(e.schema, 'runscope.event/v1');
    assert.equal(e.adapter, 'codex');
    assert.equal(e.workspace_id, 'ws_synth_001');
    assert.equal(e.session_id, null);
    assert.equal(e.session_quality, 'workspace');
    assert.equal(e.tool_call_id, null);
    assert.equal(e.os_pid, null);
    assert.equal(e.command_kind, 'UNKNOWN');
    assert.equal(e.command_family, 'unknown');
    assert.equal(e.exit_code, null);
    assert.equal(e.duration_ms, null);
    assert.equal(e.timestamp, '2026-11-30T01:50:00.000Z');
  }
  assert.equal(events[0]?.cwd, gitDir);
  assert.equal(events[0]?.repo_root, gitDir);
  assert.equal(events[1]?.cwd, join(gitDir, 'sub'));
  assert.equal(events[2]?.cwd, null);
  assert.equal(events[2]?.cwd_status, 'missing');
  // Snapshot events are distinct records (unique ids).
  const ids = new Set(events.map((e) => e.event_id));
  assert.equal(ids.size, 3);
  rmSync(gitDir, { recursive: true, force: true });
});

test('listWorkspaceDirectories returns root first, then immediate subdirs', () => {
  const gitDir = makeGitDir();
  try {
    mkdirSync(join(gitDir, 'b'));
    writeFileSync(join(gitDir, 'a-file.txt'), 'x', 'utf8');
    const dirs = listWorkspaceDirectories(gitDir);
    assert.deepEqual(dirs, [gitDir, join(gitDir, 'b'), join(gitDir, 'sub')]);
    assert.deepEqual(listWorkspaceDirectories(gitDir, { maxEntries: 2 }), [
      gitDir,
      join(gitDir, 'b'),
    ]);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
  }
});

test('runCodexHookMain persists one event to the store with a real sequence', async () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008-store-'));
  try {
    const result = await runCodexHookMain(JSON.stringify(prePayload()), {
      storeDir,
      now: () => FIXED_NOW,
    });
    assert.equal(result.status, 'event');
    assert.equal(result.storedEvent?.sequence, 1);
    const store = new JsonlStore(storeDir);
    const read = await store.readEvents();
    assert.equal(read.records.length, 1);
    assert.equal(read.records[0]?.tool_call_id, 'call_synth_t008_001');
    assert.equal(read.records[0]?.command_kind, 'PATH_PROBE');
    const serialized = readFileSync(join(storeDir, 'events.jsonl'), 'utf8');
    for (const field of FORBIDDEN_PERSISTED_FIELDS) {
      assert.ok(!serialized.includes(`"${field}":`), `forbidden key ${field}`);
    }
    // Ignored input writes nothing and never throws.
    const ignored = await runCodexHookMain('{bad json', { storeDir });
    assert.equal(ignored.status, 'ignored');
    const read2 = await store.readEvents();
    assert.equal(read2.records.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});

/**
 * End-to-end one-call-one-event invariant (P035-T008-FIX). Feeds one
 * entry per REAL tool call through `runCodexHookMain` exactly as
 * Codex emits it (a `PreToolUse` hook process, then a separate
 * `PostToolUse` hook process), into a real store, and returns the
 * stored events. Every call contributes exactly one stored event
 * (its Pre); every Post returns `ignored` and writes nothing.
 * Timestamps tick 1s per hook invocation, inside the 90s probe window.
 */
async function feedCallsThroughHooks(
  storeDir: string,
  calls: Array<{ command: string; cwd: string; toolUseId: string }>,
): Promise<RunScopeEvent[]> {
  let ms = Date.UTC(2026, 10, 30, 3, 0, 0);
  const tick = () => new Date((ms += 1000));
  for (const call of calls) {
    const pre = await runCodexHookMain(
      JSON.stringify({
        hook_event_name: 'PreToolUse',
        session_id: 'thr_synth_t008_e2e',
        tool_use_id: call.toolUseId,
        tool_name: 'Bash',
        cwd: call.cwd,
        tool_input: { command: call.command },
      }),
      { storeDir, now: tick },
    );
    assert.equal(pre.status, 'event', `Pre for ${call.command}`);
    const post = await runCodexHookMain(
      JSON.stringify({
        hook_event_name: 'PostToolUse',
        session_id: 'thr_synth_t008_e2e',
        tool_use_id: call.toolUseId,
        tool_name: 'Bash',
        cwd: call.cwd,
        tool_input: { command: call.command },
        tool_response: { output: 'synthetic output, never persisted' },
        exit_code: 0,
      }),
      { storeDir, now: tick },
    );
    assert.equal(post.status, 'ignored', `Post for ${call.command}`);
  }
  const store = new JsonlStore(storeDir);
  const { records } = await store.readEvents();
  assert.equal(records.length, calls.length, 'one stored event per real call');
  return records;
}

test('e2e: 1x cd (Pre+Post) + 1x pwd (Pre+Post, cd persisted) -> 0 findings', async () => {
  const gitDir = makeGitDir();
  mkdirSync(join(gitDir, 'src'));
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-cd-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'cd src', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: join(gitDir, 'src'), toolUseId: 'call_e2e_002' },
    ]);
    assert.deepEqual(
      events.map((e) => e.command_kind),
      ['CD_INTENT', 'PATH_PROBE'],
    );
    // The cd persisted (next call starts in base/src, the n-08
    // pattern), so the frozen analyzer reports nothing. Before the
    // fix the cd's own Post compared against its Pre produced one
    // spurious CD_NOT_PERSISTED here.
    assert.deepEqual(analyzeEvents(events).findings, []);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: 2x pwd (Pre+Post each) -> 0 findings, no PATH_PROBE_LOOP', async () => {
  const gitDir = makeGitDir();
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-pwd2-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
    ]);
    assert.equal(events.length, 2);
    assert.deepEqual(analyzeEvents(events).findings, []);
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: 3x pwd (Pre+Post each) -> exactly 1 PATH_PROBE_LOOP, 3-event witness', async () => {
  const gitDir = makeGitDir();
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-pwd3-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_003' },
    ]);
    assert.equal(events.length, 3);
    const { findings } = analyzeEvents(events);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule_id, 'PATH_PROBE_LOOP');
    assert.deepEqual(
      findings[0]?.event_ids,
      events.map((e) => e.event_id),
      'witness is exactly the 3 real pwd events',
    );
    assert.equal(
      (findings[0]?.evidence as { probe_count?: number }).probe_count,
      3,
    );
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('e2e: all-base 1x cd + 1x pwd -> exactly 1 CD_NOT_PERSISTED (frozen ab-01 true positive)', async () => {
  // Documented boundary, NOT a second defect: when the next call
  // really does start from the pre-cd base cwd, the frozen analyzer
  // MUST report CD_NOT_PERSISTED (fixture ab-01 expects exactly
  // this). The fix removes the DUPLICATE — the cd Pre compared
  // against its own Post (2 findings before, 1 after) — not the
  // detection itself. If this ever reports 0 or 2, either the
  // adapter duplicates again or the frozen analyzer was changed.
  const gitDir = makeGitDir();
  mkdirSync(join(gitDir, 'src'));
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008fix-e2e-cdbase-'));
  try {
    const events = await feedCallsThroughHooks(storeDir, [
      { command: 'cd src', cwd: gitDir, toolUseId: 'call_e2e_001' },
      { command: 'pwd', cwd: gitDir, toolUseId: 'call_e2e_002' },
    ]);
    assert.equal(events.length, 2);
    const { findings } = analyzeEvents(events);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]?.rule_id, 'CD_NOT_PERSISTED');
    assert.deepEqual(
      findings[0]?.event_ids,
      events.map((e) => e.event_id),
    );
  } finally {
    rmSync(gitDir, { recursive: true, force: true });
    rmSync(storeDir, { recursive: true, force: true });
  }
});

test('hook executable: unwritable store still exits 0 with empty stdout but a stderr diagnostic (F-13)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'p035-t013fix04-hookdiag-'));
  try {
    // A regular file where the store directory should be: creating the
    // store directory under it fails (ENOTDIR) no matter the uid, so
    // the failure is reproducible even when run as root (chmod 000
    // would not block root). This is the "store directory not writable"
    // case from the F-13 card.
    const blocker = join(tmp, 'blocker-file');
    writeFileSync(blocker, 'not a directory\n');
    const badStore = join(blocker, 'store');
    const run = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: JSON.stringify(prePayload()),
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: badStore },
    });
    // The hook must never block Codex: exit 0, stdout empty — but the
    // lost event must leave a diagnostic on stderr instead of vanishing.
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.match(run.stderr, /runscope codex hook: failed to persist/i);
    assert.equal(existsSync(join(badStore, 'events.jsonl')), false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('hook executable: exit 0, empty stdout, event persisted (end-to-end)', () => {
  const storeDir = mkdtempSync(join(tmpdir(), 'p035-t008-hookexec-'));
  try {
    const run = spawnSync(
      process.execPath,
      [ADAPTER_PATH],
      {
        input: JSON.stringify(prePayload()),
        encoding: 'utf8',
        env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
      },
    );
    assert.equal(run.status, 0);
    assert.equal(run.stdout, '');
    assert.equal(run.stderr, '');
    assert.equal(existsSync(join(storeDir, 'events.jsonl')), true);
    const lines = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines.length, 1);
    const stored = JSON.parse(lines[0] as string) as Record<string, unknown>;
    assert.equal(stored['tool_call_id'], 'call_synth_t008_001');
    assert.equal(stored['session_quality'], 'exact');
    assert.equal(stored['sequence'], 1);
    // Malformed stdin still exits 0 with empty stdout (never blocks Codex).
    const bad = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: '{bad json',
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
    });
    assert.equal(bad.status, 0);
    assert.equal(bad.stdout, '');
    const lines2 = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines2.length, 1);
    // Same call's PostToolUse as a separate hook process: exit 0,
    // empty stdout, and STILL one stored event (Post is a no-op).
    const post = spawnSync(process.execPath, [ADAPTER_PATH], {
      input: JSON.stringify(postPayload()),
      encoding: 'utf8',
      env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir },
    });
    assert.equal(post.status, 0);
    assert.equal(post.stdout, '');
    const lines3 = readFileSync(join(storeDir, 'events.jsonl'), 'utf8')
      .trim()
      .split('\n');
    assert.equal(lines3.length, 1);
  } finally {
    rmSync(storeDir, { recursive: true, force: true });
  }
});
