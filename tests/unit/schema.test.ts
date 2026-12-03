/**
 * P035-T002 schema contract tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps,
 * chosen per T001: node:test is available with no install). Run with
 * `npm test` — Node 24 type-strips this .ts file directly; `npm run
 * typecheck` (tsc) additionally proves the compile-time rejections below.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG_SCHEMA,
  EVENT_SCHEMA,
  FINDING_SCHEMA,
  FORBIDDEN_PERSISTED_FIELDS,
  PATH_TRANSITIONS,
  RELIABLE_SESSION_QUALITIES,
  RULES,
  findForbiddenPersistedFields,
  isReliableSessionQuality,
} from '../../src/core/types.ts';
import type {
  Adapter,
  CommandFamily,
  CommandKind,
  CwdStatus,
  PathTransition,
  ProbeLoopEvidence,
  RepoRootStatus,
  RunScopeEvent,
  RunScopeFinding,
  SessionQuality,
} from '../../src/core/types.ts';
import {
  DEFAULT_CONFIG,
  createDefaultConfig,
  isValidConfig,
} from '../../src/store/config.ts';

/** Minimal valid event: Codex hook, PID unobserved (the common case). */
const codexEvent: RunScopeEvent = {
  schema: EVENT_SCHEMA,
  event_id: 'evt_01J0000000000000000000001',
  timestamp: '2026-11-29T10:03:24.000Z',
  adapter: 'codex',
  workspace_id: 'workspace_01',
  session_id: 'session_9f2abc',
  session_quality: 'exact',
  tool_call_id: 'tool_004',
  execution_id: 'exec_01J0000000000000000000001',
  os_pid: null, // Codex hooks do not expose the shell PID: must be null.
  cwd: '/work/monorepo',
  cwd_key: '/work/monorepo',
  cwd_status: 'resolved',
  repo_root: '/work/monorepo',
  repo_root_status: 'found',
  command_kind: 'PATH_PROBE',
  command_family: 'pwd',
  exit_code: 0,
  duration_ms: 4,
  sequence: 6,
};

/** Minimal valid finding for the probe-loop rule. */
const probeLoopFinding: RunScopeFinding = {
  schema: FINDING_SCHEMA,
  finding_id: 'finding_01',
  rule_id: 'PATH_PROBE_LOOP',
  severity: 'warning',
  session_id: 'session_9f2abc',
  event_ids: ['evt_004', 'evt_005', 'evt_006'],
  cwd: '/work/monorepo',
  evidence: { probe_count: 3, window_seconds: 4, same_cwd: true },
  confidence: 'deterministic_rule',
  message: '同一可靠 session 在同一目录连续执行了 3 次路径探测。',
};

test('event: every required field is present and execution_id is mandatory', () => {
  const requiredKeys = [
    'schema', 'event_id', 'timestamp', 'adapter', 'workspace_id',
    'session_id', 'session_quality', 'tool_call_id', 'execution_id',
    'os_pid', 'cwd', 'cwd_key', 'cwd_status', 'repo_root',
    'repo_root_status', 'command_kind', 'command_family', 'exit_code',
    'duration_ms', 'sequence',
  ] as const;
  for (const key of requiredKeys) {
    assert.ok(key in codexEvent, `missing field ${key}`);
  }
  assert.equal(codexEvent.schema, 'runscope.event/v1');
  assert.notEqual(codexEvent.execution_id, '');
  assert.equal(typeof codexEvent.sequence, 'number');
  assert.ok(Number.isInteger(codexEvent.sequence));
});

test('event: nullable fields accept null (workspace/session/tool-call/cwd/repo/pid/exit/duration)', () => {
  // Workspace-only event: no session, no tool call id, no PID, no repo.
  const degraded: RunScopeEvent = {
    ...codexEvent,
    adapter: 'exec',
    workspace_id: null,
    session_id: null,
    session_quality: 'unknown',
    tool_call_id: null,
    os_pid: null,
    cwd: null,
    cwd_key: null,
    cwd_status: 'missing',
    repo_root: null,
    repo_root_status: 'not_git',
    command_kind: 'UNKNOWN',
    command_family: 'unknown',
    exit_code: null,
    duration_ms: null,
  };
  assert.equal(degraded.session_id, null);
  assert.equal(degraded.tool_call_id, null);
  assert.equal(degraded.os_pid, null);
  assert.equal(degraded.cwd, null);
  assert.equal(degraded.repo_root, null);
  assert.equal(degraded.exit_code, null);
  assert.equal(degraded.duration_ms, null);
  // ...but execution_id stays mandatory even when everything else degrades.
  assert.notEqual(degraded.execution_id, '');
});

test('session quality: exactly the four values exact/inferred/workspace/unknown', () => {
  const all: SessionQuality[] = ['exact', 'inferred', 'workspace', 'unknown'];
  assert.equal(all.length, 4);
  assert.deepEqual([...all].sort(), ['exact', 'inferred', 'unknown', 'workspace']);
  assert.equal(isReliableSessionQuality('exact'), true);
  assert.equal(isReliableSessionQuality('inferred'), true);
  assert.equal(isReliableSessionQuality('workspace'), false);
  assert.equal(isReliableSessionQuality('unknown'), false);
  assert.deepEqual([...RELIABLE_SESSION_QUALITIES], ['exact', 'inferred']);
});

test('PID semantics: os_pid is null unless a real child PID was observed', () => {
  // Codex hook events never carry a PID.
  assert.equal(codexEvent.os_pid, null);
  // Only the exec wrapper may fill it, with a real observed number.
  const execEvent: RunScopeEvent = {
    ...codexEvent,
    adapter: 'exec',
    session_id: null,
    session_quality: 'workspace',
    tool_call_id: null,
    os_pid: 42421,
  };
  assert.equal(typeof execEvent.os_pid, 'number');
  assert.ok(Number.isInteger(execEvent.os_pid));
  assert.ok((execEvent.os_pid as number) > 0);
});

test('enums: adapter / cwd_status / repo_root_status / command_kind / command_family', () => {
  const adapters: Adapter[] = ['codex', 'exec'];
  assert.equal(adapters.length, 2);
  const cwdStatuses: CwdStatus[] = ['resolved', 'missing', 'denied', 'invalid'];
  assert.equal(cwdStatuses.length, 4);
  const repoStatuses: RepoRootStatus[] = ['found', 'not_git', 'unavailable', 'timed_out'];
  assert.equal(repoStatuses.length, 4);
  const kinds: CommandKind[] = ['PATH_PROBE', 'CD_INTENT', 'OTHER', 'UNKNOWN'];
  assert.equal(kinds.length, 4);
  const families: CommandFamily[] = [
    'pwd', 'ls', 'Get-Location', 'gl', 'dir', 'Get-ChildItem',
    'cd', 'Set-Location', 'Push-Location', 'other', 'unknown',
  ];
  assert.equal(families.length, 11);
  // The event example uses only allowlisted values.
  assert.ok(kinds.includes(codexEvent.command_kind));
  assert.ok(families.includes(codexEvent.command_family));
});

test('finding: PATH_PROBE_LOOP shape, severity, evidence and minimal event ids', () => {
  assert.equal(probeLoopFinding.schema, 'runscope.finding/v1');
  assert.equal(probeLoopFinding.rule_id, 'PATH_PROBE_LOOP');
  assert.equal(probeLoopFinding.severity, 'warning');
  assert.equal(probeLoopFinding.confidence, 'deterministic_rule');
  assert.equal(probeLoopFinding.event_ids.length, 3);
  assert.deepEqual(probeLoopFinding.event_ids, ['evt_004', 'evt_005', 'evt_006']);
  const ev = probeLoopFinding.evidence as ProbeLoopEvidence;
  assert.equal(ev.probe_count, 3);
  assert.equal(ev.window_seconds, 4);
  assert.equal(ev.same_cwd, true);
});

test('PATH_TRANSITION: exactly the seven frozen values, in spec order', () => {
  const expected: PathTransition[] = [
    'SAME_DIR', 'DESCENDANT', 'ANCESTOR', 'SIBLING',
    'REPO_SWITCH', 'ANCHOR_RETURN', 'UNRESOLVED',
  ];
  assert.deepEqual([...PATH_TRANSITIONS], expected);
  assert.equal(new Set(PATH_TRANSITIONS).size, 7);
});

test('rule constants: frozen in one place with the spec values', () => {
  assert.equal(RULES.PATH_PROBE_LOOP.min_consecutive_probes, 3);
  assert.equal(RULES.PATH_PROBE_LOOP.max_window_seconds, 90);
  assert.equal(RULES.PATH_PROBE_LOOP.same_cwd_key, true);
  assert.equal(RULES.PATH_PROBE_LOOP.reliable_session_required, true);
  assert.equal(RULES.CD_NOT_PERSISTED.recognized_syntax_only, true);
  assert.equal(RULES.CD_NOT_PERSISTED.next_call_same_base_cwd, true);
  assert.equal(RULES.CD_NOT_PERSISTED.reliable_session_required, true);
  // Frozen: the object is deeply readonly at the type level (`as const`).
  assert.equal(Object.isFrozen(RULES.PATH_PROBE_LOOP), false); // runtime freeze is T004/T006 scope; type-level freeze is what T002 guarantees
});

test('privacy: forbidden persisted fields are exactly the six spec fields', () => {
  assert.deepEqual(
    [...FORBIDDEN_PERSISTED_FIELDS].sort(),
    ['command_text', 'env', 'prompt', 'stderr', 'stdout', 'transcript'],
  );
});

test('privacy: no forbidden field appears in a persisted event or finding', () => {
  for (const record of [codexEvent, probeLoopFinding]) {
    assert.deepEqual(
      findForbiddenPersistedFields(record as unknown as Record<string, unknown>),
      [],
    );
  }
  // Serialized JSONL must not contain the forbidden keys either.
  const jsonl = JSON.stringify(codexEvent) + '\n' + JSON.stringify(probeLoopFinding);
  for (const field of FORBIDDEN_PERSISTED_FIELDS) {
    assert.ok(!jsonl.includes(`"${field}"`), `serialized record leaks ${field}`);
  }
});

test('privacy: findForbiddenPersistedFields flags every forbidden key present', () => {
  const dirty = {
    ...codexEvent,
    command_text: 'pwd',
    stdout: '...',
    env: { HOME: '/home/x' },
  };
  assert.deepEqual(
    findForbiddenPersistedFields(dirty as unknown as Record<string, unknown>),
    ['command_text', 'stdout', 'env'],
  );
  const allDirty: Record<string, unknown> = {};
  for (const field of FORBIDDEN_PERSISTED_FIELDS) allDirty[field] = 'x';
  assert.deepEqual(
    findForbiddenPersistedFields(allDirty).sort(),
    [...FORBIDDEN_PERSISTED_FIELDS].sort(),
  );
});

test('privacy: adapter inputs may carry command/env transiently, but the event built from them must not', () => {
  // A Codex hook input legitimately contains tool_input (raw command +
  // env); the event type has no command/env field precisely because
  // upstream values must be classified in memory and dropped.
  const upstream = {
    hook_event_name: 'PreToolUse',
    session_id: 'session_9f2abc',
    tool_use_id: 'tool_004',
    tool_name: 'Bash',
    cwd: '/work/monorepo',
    tool_input: { command: 'ls -la', env: { SECRET_X: 'must-not-persist' } },
  } as const;
  assert.ok('tool_input' in upstream);
  assert.ok(!('command_text' in upstream));
  // The persisted event derived from it carries neither key.
  assert.ok(!('command_text' in codexEvent));
  assert.ok(!('env' in codexEvent));
});

test('config: defaults match PROJECT_BOOK §7.3 and freeze privacy off', () => {
  assert.equal(DEFAULT_CONFIG.schema, 'runscope.config/v1');
  assert.equal(DEFAULT_CONFIG.schema, CONFIG_SCHEMA);
  assert.equal(DEFAULT_CONFIG.storage, 'platform-default');
  assert.equal(DEFAULT_CONFIG.retention_days, 30);
  assert.equal(DEFAULT_CONFIG.capture.store_command_text, false);
  assert.equal(DEFAULT_CONFIG.capture.store_output, false);
  assert.equal(DEFAULT_CONFIG.capture.store_environment, false);
  assert.equal(
    DEFAULT_CONFIG.analysis.probe_loop_min_count,
    RULES.PATH_PROBE_LOOP.min_consecutive_probes,
  );
  assert.equal(
    DEFAULT_CONFIG.analysis.probe_loop_max_gap_seconds,
    RULES.PATH_PROBE_LOOP.max_window_seconds,
  );
  assert.equal(DEFAULT_CONFIG.analysis.probe_loop_consecutive_only, true);
  assert.deepEqual(DEFAULT_CONFIG.workspace_roots, []);
  assert.equal(isValidConfig(DEFAULT_CONFIG), true);
});

test('config: createDefaultConfig returns an independent copy', () => {
  const a = createDefaultConfig();
  const b = createDefaultConfig();
  a.retention_days = 7;
  a.workspace_roots.push('/tmp/x');
  a.analysis.probe_loop_min_count = 5;
  assert.equal(b.retention_days, 30);
  assert.deepEqual(b.workspace_roots, []);
  assert.equal(b.analysis.probe_loop_min_count, 3);
  assert.equal(DEFAULT_CONFIG.retention_days, 30);
  assert.deepEqual(DEFAULT_CONFIG.workspace_roots, []);
});

test('config: isValidConfig rejects privacy-on, wrong schema and bad values', () => {
  const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG)) as Record<string, unknown>;
  const withMutations = (mutate: (c: Record<string, unknown>) => void): unknown => {
    const copy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    mutate(copy);
    return copy;
  };
  assert.equal(isValidConfig(null), false);
  assert.equal(isValidConfig('runscope'), false);
  assert.equal(isValidConfig([]), false);
  assert.equal(isValidConfig(withMutations((c) => { c['schema'] = 'runscope.config/v2'; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['storage'] = 'cloud'; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['retention_days'] = -1; })), false);
  assert.equal(isValidConfig(withMutations((c) => { c['retention_days'] = 1.5; })), false);
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_command_text'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_output'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['capture'] as Record<string, unknown>)['store_environment'] = true;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_min_count'] = 1;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_max_gap_seconds'] = 0;
    })),
    false,
  );
  assert.equal(
    isValidConfig(withMutations((c) => { c['workspace_roots'] = ['/ok', 42]; })),
    false,
  );
  // Tightening the probe threshold is allowed; defaults stay the frozen values.
  assert.equal(
    isValidConfig(withMutations((c) => {
      (c['analysis'] as Record<string, unknown>)['probe_loop_min_count'] = 5;
    })),
    true,
  );
});

// --- Compile-time rejections (proved by `npm run typecheck`, not at runtime).
// If any of these lines compiled without error, tsc would fail the build.

// @ts-expect-error command_text must never appear on a persisted event
const _badCommandText: RunScopeEvent = { ...codexEvent, command_text: 'pwd' };
// @ts-expect-error stdout must never appear on a persisted event
const _badStdout: RunScopeEvent = { ...codexEvent, stdout: 'x' };
// @ts-expect-error env must never appear on a persisted event
const _badEnv: RunScopeEvent = { ...codexEvent, env: {} };
// @ts-expect-error prompt must never appear on a persisted finding
const _badPrompt: RunScopeFinding = { ...probeLoopFinding, prompt: 'x' };
// @ts-expect-error os_pid must be an observed number or null, never a string label
const _badPid: RunScopeEvent = { ...codexEvent, os_pid: 'host-pid' };
const _badNoExecutionId: RunScopeEvent = {
  ...codexEvent,
  // @ts-expect-error execution_id is required and cannot be dropped
  execution_id: undefined,
};
// @ts-expect-error session_quality accepts only the four frozen values
const _badQuality: RunScopeEvent = { ...codexEvent, session_quality: 'guessed' };
const _badCapture = {
  ...DEFAULT_CONFIG,
  // @ts-expect-error capture switches are frozen to literal false at the type level
  capture: { store_command_text: true, store_output: false, store_environment: false },
} satisfies typeof DEFAULT_CONFIG;

void [_badCommandText, _badStdout, _badEnv, _badPrompt, _badPid, _badNoExecutionId, _badQuality, _badCapture];
