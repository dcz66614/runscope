/**
 * P035-T006 analyzer unit tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero
 * deps). Run with `npm test` — Node 24 type-strips this .ts file
 * directly. All events are synthesized inline (no `fixtures/` —
 * fixtures belong to T007); only the fields the analyzer reads are
 * varied. Thresholds (3 probes / 90 seconds) are asserted through
 * behaviour, never restated as literals in the analyzer; the tests
 * below use the frozen `RULES` values as the boundary inputs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_SCHEMA, RULES } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { analyzeEvents, groupKeyForEvent } from '../../src/core/analyzer.ts';

const BASE_MS = Date.UTC(2026, 10, 29, 10, 0, 0);

/** ISO timestamp `seconds` after the base time. */
function at(seconds: number): string {
  return new Date(BASE_MS + seconds * 1000).toISOString();
}

let seq = 0;

/**
 * Minimal event. Defaults: reliable session `session_1`, workspace
 * `workspace_01`, cwd `/work/monorepo` (repo root itself), kind
 * `OTHER`. Every test overrides what it needs.
 */
function ev(
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  seq += 1;
  return {
    schema: EVENT_SCHEMA,
    event_id: `evt_${String(seq).padStart(3, '0')}`,
    timestamp: at(seq),
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_1',
    session_quality: 'exact',
    tool_call_id: null,
    execution_id: `exec_${seq}`,
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: 0,
    duration_ms: 1,
    sequence: seq,
    ...overrides,
  };
}

/** A PATH_PROBE event at `cwd`, `seconds` after base. */
function probe(
  seconds: number,
  cwd = '/work/monorepo',
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  return ev({
    timestamp: at(seconds),
    cwd,
    cwd_key: cwd,
    command_kind: 'PATH_PROBE',
    command_family: 'pwd',
    ...overrides,
  });
}

/** A CD_INTENT event at `cwd`, `seconds` after base. */
function cdIntent(
  seconds: number,
  cwd = '/work/monorepo',
  overrides: Partial<RunScopeEvent> = {},
): RunScopeEvent {
  return ev({
    timestamp: at(seconds),
    cwd,
    cwd_key: cwd,
    command_kind: 'CD_INTENT',
    command_family: 'cd',
    ...overrides,
  });
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

test('groupKeyForEvent: reliable session wins over workspace', () => {
  assert.deepEqual(groupKeyForEvent(ev()), {
    kind: 'session',
    key: 'session_1',
  });
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'inferred' })),
    { kind: 'session', key: 'session_1' },
  );
});

test('groupKeyForEvent: workspace/unknown fall back to workspace, then null', () => {
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'workspace', session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  assert.deepEqual(
    groupKeyForEvent(ev({ session_quality: 'unknown', session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  // Reliable quality but no session id: workspace fallback, not session.
  assert.deepEqual(
    groupKeyForEvent(ev({ session_id: null })),
    { kind: 'workspace', key: 'workspace_01' },
  );
  assert.equal(
    groupKeyForEvent(
      ev({ session_id: null, session_quality: 'unknown', workspace_id: null }),
    ),
    null,
  );
  assert.equal(
    groupKeyForEvent(ev({ session_id: '', workspace_id: '' })),
    null,
  );
});

test('empty input: no transitions, no findings', () => {
  assert.deepEqual(analyzeEvents([]), { transitions: [], findings: [] });
});

test('single event: no transition (no previous event), no finding', () => {
  const result = analyzeEvents([ev()]);
  assert.deepEqual(result.transitions, []);
  assert.deepEqual(result.findings, []);
});

test('events with neither reliable session nor workspace are excluded entirely', () => {
  const orphan = ev({
    session_id: null,
    session_quality: 'unknown',
    workspace_id: null,
  });
  const result = analyzeEvents([orphan, ev(), ev()]);
  // The orphan appears in NO transition record and NO finding; its
  // transition state is UNRESOLVED by definition (see analyzer docs).
  assert.equal(result.transitions.length, 1);
  assert.ok(
    result.transitions.every(
      (t) =>
        t.from_event_id !== orphan.event_id &&
        t.to_event_id !== orphan.event_id,
    ),
  );
  assert.deepEqual(result.findings, []);
});

// ---------------------------------------------------------------------------
// Ordering
// ---------------------------------------------------------------------------

test('out-of-order input is sorted by timestamp then sequence (input not mutated)', () => {
  const first = ev({ timestamp: at(0), cwd: '/work/monorepo' });
  const second = ev({
    timestamp: at(10),
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const third = ev({ timestamp: at(20), cwd: '/work/monorepo' });
  const input = [third, first, second];
  const snapshot = [...input];
  const result = analyzeEvents(input);
  assert.deepEqual(input, snapshot, 'input array must not be reordered');
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['DESCENDANT', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(
    result.transitions.map((t) => t.from_event_id),
    [first.event_id, second.event_id],
  );
});

test('equal timestamps fall back to sequence order', () => {
  const a = ev({ timestamp: at(5), sequence: 2 });
  const b = ev({
    timestamp: at(5),
    sequence: 1,
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const result = analyzeEvents([a, b]);
  assert.equal(result.transitions.length, 1);
  // Lower sequence first: b (web) then a (root) => ANCESTOR.
  assert.equal(result.transitions[0]?.transition, 'ANCESTOR');
});

test('frozen input is analyzed without mutation', () => {
  const events = Object.freeze([
    Object.freeze(ev()),
    Object.freeze(ev({ cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' })),
  ]);
  const result = analyzeEvents(events);
  assert.equal(result.transitions[0]?.transition, 'DESCENDANT');
});

// ---------------------------------------------------------------------------
// Anchor and the seven transitions, end to end
// ---------------------------------------------------------------------------

test('anchor: first resolved cwd is the anchor; returning to it is ANCHOR_RETURN', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(20), cwd: '/work/monorepo' }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['DESCENDANT', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

test('anchor: a leading unresolved cwd does not become the anchor', () => {
  const events = [
    ev({ timestamp: at(0), cwd: null, cwd_key: null, cwd_status: 'missing' }),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({
      timestamp: at(20),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(30), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }),
  ];
  const result = analyzeEvents(events);
  // Anchor is /work/monorepo/apps/web (first resolved cwd). Per the
  // T006 card's literal priority, ANCHOR_RETURN is checked BEFORE the
  // null-cwd check: the first event's cwd is unknown (null != anchor)
  // and the second event lands on the anchor, so the pair is an
  // ANCHOR_RETURN, not UNRESOLVED. The rest are SAME_DIR.
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['ANCHOR_RETURN', 'SAME_DIR', 'SAME_DIR'],
  );
});

test('explicit workspaceRoot overrides the per-session anchor', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/elsewhere', cwd_key: '/work/elsewhere' }),
    ev({ timestamp: at(10), cwd: '/work/root', cwd_key: '/work/root' }),
  ];
  // POSIX fixture paths: pin the platform, or a win32 host re-keys them
  // (drive-letter handling) and the anchor comparison goes SIBLING.
  const result = analyzeEvents(events, { workspaceRoot: '/work/root', platform: 'posix' });
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['ANCHOR_RETURN'],
  );
  // Without the option the same pair is just a sibling move.
  const plain = analyzeEvents(events, { platform: 'posix' });
  assert.deepEqual(
    plain.transitions.map((t) => t.transition),
    ['SIBLING'],
  );
});

test('all seven transitions in one reliable session trace', () => {
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }), // anchor, repo R1
    ev({ timestamp: at(10), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }), // DESCENDANT
    ev({ timestamp: at(20), cwd: '/work/monorepo' }), // ANCHOR_RETURN
    ev({ timestamp: at(30), cwd: '/work/monorepo' }), // SAME_DIR
    ev({ timestamp: at(40), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }), // REPO_SWITCH
    ev({ timestamp: at(50), cwd: '/work/repo-b/pkg', cwd_key: '/work/repo-b/pkg', repo_root: '/work/repo-b' }), // DESCENDANT
    ev({ timestamp: at(60), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }), // ANCESTOR
    ev({ timestamp: at(70), cwd: '/work/repo-c', cwd_key: '/work/repo-c', repo_root: null, repo_root_status: 'not_git' }), // SIBLING (repo unknown)
    ev({ timestamp: at(80), cwd: null, cwd_key: null, cwd_status: 'missing', repo_root: null, repo_root_status: 'unavailable' }), // UNRESOLVED
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    [
      'DESCENDANT',
      'ANCHOR_RETURN',
      'SAME_DIR',
      'REPO_SWITCH',
      'DESCENDANT',
      'ANCESTOR',
      'SIBLING',
      'UNRESOLVED',
    ],
  );
  // Directory changes alone never produce findings.
  assert.deepEqual(result.findings, []);
});

test('cwd empty: UNRESOLVED transition, no finding from the gap alone', () => {
  const events = [
    ev({ timestamp: at(0) }),
    ev({ timestamp: at(10), cwd: null, cwd_key: null, cwd_status: 'denied' }),
    ev({ timestamp: at(20) }),
  ];
  const result = analyzeEvents(events);
  // First pair: previous cwd known, next null -> UNRESOLVED. Second
  // pair: previous cwd unknown, next lands on the anchor -> per the
  // card's literal priority (anchor check before null check) this is
  // an ANCHOR_RETURN, not UNRESOLVED.
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['UNRESOLVED', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

// ---------------------------------------------------------------------------
// CD_NOT_PERSISTED
// ---------------------------------------------------------------------------

test('CD_NOT_PERSISTED: cd followed by a call from the same base cwd triggers', () => {
  const cd = cdIntent(0);
  const next = ev({ timestamp: at(10) }); // still /work/monorepo
  const result = analyzeEvents([cd, next]);
  assert.equal(result.findings.length, 1);
  const finding = result.findings[0];
  assert.equal(finding?.rule_id, 'CD_NOT_PERSISTED');
  assert.equal(finding?.severity, 'warning');
  assert.equal(finding?.session_id, 'session_1');
  assert.deepEqual(finding?.event_ids, [cd.event_id, next.event_id]);
  assert.equal(finding?.cwd, '/work/monorepo');
  assert.deepEqual(finding?.evidence, {
    base_cwd: '/work/monorepo',
    next_cwd: '/work/monorepo',
    recognized_syntax: true,
  });
  assert.equal(finding?.confidence, 'deterministic_rule');
});

test('CD_NOT_PERSISTED: next call really went to the new directory — no finding', () => {
  const cd = cdIntent(0);
  const next = ev({
    timestamp: at(10),
    cwd: '/work/monorepo/apps/web',
    cwd_key: '/work/monorepo/apps/web',
  });
  const result = analyzeEvents([cd, next]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: cd as the last event has no next call — no finding', () => {
  const result = analyzeEvents([ev({ timestamp: at(0) }), cdIntent(10)]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: next cwd unresolved — no finding (fail closed)', () => {
  const cd = cdIntent(0);
  const next = ev({
    timestamp: at(10),
    cwd: null,
    cwd_key: null,
    cwd_status: 'missing',
  });
  const result = analyzeEvents([cd, next]);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: only the immediately next event counts', () => {
  // cd, then a call that DID move (no finding for the cd), then a
  // call back at the base cwd (not adjacent to the cd — no finding).
  const events = [
    cdIntent(0),
    ev({
      timestamp: at(10),
      cwd: '/work/monorepo/apps/web',
      cwd_key: '/work/monorepo/apps/web',
    }),
    ev({ timestamp: at(20) }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(result.findings, []);
});

test('CD_NOT_PERSISTED: two separate cd events can each trigger', () => {
  const cd1 = cdIntent(0);
  const after1 = ev({ timestamp: at(10) });
  const cd2 = cdIntent(20);
  const after2 = ev({ timestamp: at(30) });
  const result = analyzeEvents([cd1, after1, cd2, after2]);
  assert.equal(result.findings.length, 2);
  assert.ok(
    result.findings.every((f) => f.rule_id === 'CD_NOT_PERSISTED'),
  );
  assert.deepEqual(
    result.findings.map((f) => f.event_ids),
    [
      [cd1.event_id, after1.event_id],
      [cd2.event_id, after2.event_id],
    ],
  );
});

// ---------------------------------------------------------------------------
// PATH_PROBE_LOOP
// ---------------------------------------------------------------------------

test('PATH_PROBE_LOOP: 2 consecutive probes do not trigger', () => {
  const result = analyzeEvents([probe(0), probe(5)]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: 3 consecutive probes in the same cwd trigger', () => {
  const p1 = probe(0);
  const p2 = probe(5);
  const p3 = probe(9);
  const result = analyzeEvents([p1, p2, p3]);
  assert.equal(result.findings.length, 1);
  const finding = result.findings[0];
  assert.equal(finding?.rule_id, 'PATH_PROBE_LOOP');
  assert.equal(finding?.severity, 'warning');
  assert.equal(finding?.session_id, 'session_1');
  // Minimal witness set: only the three probes.
  assert.deepEqual(finding?.event_ids, [p1.event_id, p2.event_id, p3.event_id]);
  assert.equal(finding?.cwd, '/work/monorepo');
  assert.deepEqual(finding?.evidence, {
    probe_count: RULES.PATH_PROBE_LOOP.min_consecutive_probes,
    window_seconds: 9,
    same_cwd: true,
  });
});

test('PATH_PROBE_LOOP: exactly at the 90s window boundary triggers', () => {
  const result = analyzeEvents([
    probe(0),
    probe(45),
    probe(RULES.PATH_PROBE_LOOP.max_window_seconds),
  ]);
  assert.equal(result.findings.length, 1);
  const evidence = result.findings[0]?.evidence;
  assert.equal(
    (evidence as { window_seconds: number }).window_seconds,
    RULES.PATH_PROBE_LOOP.max_window_seconds,
  );
});

test('PATH_PROBE_LOOP: span over the 90s window does not trigger', () => {
  const result = analyzeEvents([probe(0), probe(50), probe(100)]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: 5 consecutive probes produce exactly ONE finding (first window)', () => {
  const probes = [probe(0), probe(2), probe(4), probe(6), probe(8)];
  const result = analyzeEvents(probes);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    probes[0]?.event_id,
    probes[1]?.event_id,
    probes[2]?.event_id,
  ]);
  assert.equal(
    (result.findings[0]?.evidence as { probe_count: number }).probe_count,
    3,
  );
});

test('PATH_PROBE_LOOP: cwd change inside the run — first satisfying window wins', () => {
  // Probes 1-2 at /work/monorepo, probes 3-5 at /work/other: the
  // first window (A,A,B) fails same-cwd, the second (B,B,B) triggers.
  const p1 = probe(0, '/work/monorepo');
  const p2 = probe(2, '/work/monorepo');
  const p3 = probe(4, '/work/other');
  const p4 = probe(6, '/work/other');
  const p5 = probe(8, '/work/other');
  const result = analyzeEvents([p1, p2, p3, p4, p5]);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    p3.event_id,
    p4.event_id,
    p5.event_id,
  ]);
  assert.equal(result.findings[0]?.cwd, '/work/other');
});

test('PATH_PROBE_LOOP: probes split across two cwds with no 3-in-a-row — no finding', () => {
  const result = analyzeEvents([
    probe(0, '/work/monorepo'),
    probe(2, '/work/monorepo'),
    probe(4, '/work/other'),
    probe(6, '/work/other'),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: a non-probe event in the middle breaks the run', () => {
  const result = analyzeEvents([
    probe(0),
    probe(2),
    ev({ timestamp: at(4) }), // OTHER breaks consecutiveness
    probe(6),
    probe(8),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: two separate runs of 3 produce two findings', () => {
  const run1 = [probe(0), probe(2), probe(4)];
  const middle = ev({ timestamp: at(6) });
  const run2 = [probe(10), probe(12), probe(14)];
  const result = analyzeEvents([...run1, middle, ...run2]);
  assert.equal(result.findings.length, 2);
  assert.deepEqual(
    result.findings.map((f) => f.event_ids),
    [
      run1.map((p) => p.event_id),
      run2.map((p) => p.event_id),
    ],
  );
});

test('PATH_PROBE_LOOP: a probe with unresolved cwd cannot join a window', () => {
  const result = analyzeEvents([
    probe(0),
    probe(2, '/work/monorepo', { cwd: null, cwd_key: null, cwd_status: 'missing' }),
    probe(4),
  ]);
  assert.deepEqual(result.findings, []);
});

test('PATH_PROBE_LOOP: surrounding non-probe events are not in event_ids', () => {
  const before = ev({ timestamp: at(0) });
  const p1 = probe(10);
  const p2 = probe(12);
  const p3 = probe(14);
  const after = ev({ timestamp: at(20) });
  const result = analyzeEvents([before, p1, p2, p3, after]);
  assert.equal(result.findings.length, 1);
  assert.deepEqual(result.findings[0]?.event_ids, [
    p1.event_id,
    p2.event_id,
    p3.event_id,
  ]);
});

// ---------------------------------------------------------------------------
// Session reliability / suppression
// ---------------------------------------------------------------------------

test('suppression: workspace/unknown events NEVER produce session-level findings', () => {
  // Three probes in one workspace, no reliable session — even though
  // the count, cwd and window would satisfy the rule.
  const wsEvents = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_id: null,
    session_quality: 'workspace' as const,
  }));
  const result = analyzeEvents(wsEvents);
  assert.deepEqual(result.findings, []);
  // The workspace timeline itself is still recorded.
  assert.equal(result.transitions.length, 2);
  assert.ok(result.transitions.every((t) => t.transition === 'SAME_DIR'));

  const unknownEvents = [probe(10), probe(12), probe(14)].map((e) => ({
    ...e,
    session_id: null,
    session_quality: 'unknown' as const,
  }));
  assert.deepEqual(analyzeEvents(unknownEvents).findings, []);
});

test('suppression: CD_NOT_PERSISTED never fires for workspace-quality events', () => {
  const cd = { ...cdIntent(0), session_id: null, session_quality: 'workspace' as const };
  const next = { ...ev({ timestamp: at(10) }), session_id: null, session_quality: 'workspace' as const };
  assert.deepEqual(analyzeEvents([cd, next]).findings, []);
});

test('inferred session quality IS reliable: probe loop triggers', () => {
  const events = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_quality: 'inferred' as const,
  }));
  const result = analyzeEvents(events);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
});

test('findings are scoped per session: a loop in one session does not leak to another', () => {
  const s1 = [probe(0), probe(2), probe(4)].map((e) => ({
    ...e,
    session_id: 'session_1',
  }));
  const s2 = [probe(1), probe(3)].map((e) => ({
    ...e,
    session_id: 'session_2',
    cwd: '/work/other',
    cwd_key: '/work/other',
    repo_root: '/work/other',
  }));
  const result = analyzeEvents([...s1, ...s2]);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.session_id, 'session_1');
  assert.deepEqual(result.findings[0]?.event_ids, s1.map((p) => p.event_id));
  // Transitions stay inside each session: 2 (s1) + 1 (s2).
  assert.equal(result.transitions.length, 3);
});

test('REPO_SWITCH / ANCHOR_RETURN are transition-only: they never become findings', () => {
  // e1 root (repo R1) -> e2 repo-b (REPO_SWITCH) -> e3 web (repo R1
  // again, so REPO_SWITCH) -> e4 root (ANCHOR_RETURN, same repo).
  // Note the e2->e3 pair is a switch, not a return: leaving repo-b
  // for the monorepo changes repo_root, and REPO_SWITCH outranks
  // ANCHOR_RETURN.
  const events = [
    ev({ timestamp: at(0), cwd: '/work/monorepo' }),
    ev({ timestamp: at(10), cwd: '/work/repo-b', cwd_key: '/work/repo-b', repo_root: '/work/repo-b' }),
    ev({ timestamp: at(20), cwd: '/work/monorepo/apps/web', cwd_key: '/work/monorepo/apps/web' }),
    ev({ timestamp: at(30), cwd: '/work/monorepo' }),
  ];
  const result = analyzeEvents(events);
  assert.deepEqual(
    result.transitions.map((t) => t.transition),
    ['REPO_SWITCH', 'REPO_SWITCH', 'ANCHOR_RETURN'],
  );
  assert.deepEqual(result.findings, []);
});

test('workspace timeline: transitions are computed but no findings, even with cd + probes', () => {
  const cd = {
    ...cdIntent(0),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p1 = {
    ...probe(10),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p2 = {
    ...probe(12),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const p3 = {
    ...probe(14),
    session_id: null,
    session_quality: 'workspace' as const,
  };
  const result = analyzeEvents([cd, p1, p2, p3]);
  assert.deepEqual(result.findings, []);
  assert.equal(result.transitions.length, 3);
});

// ---------------------------------------------------------------------------
// T013-FIX-01 (F-08): config `analysis.*` thresholds wired into the
// analyzer via AnalyzerOptions. Defaults stay the frozen RULES values.
// ---------------------------------------------------------------------------

test('F-08: probeLoopMinCount override lowers the probe-loop threshold', () => {
  const events = [probe(0), probe(5)];
  // Two probes: below the frozen default of 3, so no finding by default.
  assert.equal(analyzeEvents(events).findings.length, 0);
  // With the config threshold tightened to 2, the same two probes fire.
  const overridden = analyzeEvents(events, { probeLoopMinCount: 2 });
  assert.equal(overridden.findings.length, 1);
  assert.equal(overridden.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
  assert.equal((overridden.findings[0]?.evidence as { probe_count: number }).probe_count, 2);
});

test('F-08: probeLoopMaxGapSeconds override narrows / widens the window', () => {
  const events = [probe(0), probe(30), probe(60)];
  // 60 s span: inside the frozen default window (90 s).
  assert.equal(analyzeEvents(events).findings.length, 1);
  // Narrowed to 30 s: the same three probes no longer fit one window.
  assert.equal(analyzeEvents(events, { probeLoopMaxGapSeconds: 30 }).findings.length, 0);
  // A 100 s span is outside the default window but inside a 120 s one.
  const wide = [probe(0), probe(50), probe(100)];
  assert.equal(analyzeEvents(wide).findings.length, 0);
  assert.equal(analyzeEvents(wide, { probeLoopMaxGapSeconds: 120 }).findings.length, 1);
});

test('F-08: probeLoopConsecutiveOnly=false counts probes across other calls', () => {
  const events = [
    probe(0),
    probe(5),
    ev({ timestamp: at(10), command_kind: 'OTHER', command_family: 'other' }),
    probe(15),
  ];
  // Default: the OTHER call breaks the run, so no loop.
  assert.equal(analyzeEvents(events).findings.length, 0);
  // Non-consecutive counting: the three probes form one loop.
  const relaxed = analyzeEvents(events, { probeLoopConsecutiveOnly: false });
  assert.equal(relaxed.findings.length, 1);
  assert.equal(relaxed.findings[0]?.rule_id, 'PATH_PROBE_LOOP');
  assert.deepEqual(
    relaxed.findings[0]?.event_ids,
    [events[0]?.event_id, events[1]?.event_id, events[3]?.event_id],
  );
});

test('F-08: invalid threshold overrides fall back to the frozen RULES (fail-closed)', () => {
  const two = [probe(0), probe(5)];
  // minCount below the isValidConfig floor (2) must not loosen the rule.
  assert.equal(analyzeEvents(two, { probeLoopMinCount: 1 }).findings.length, 0);
  const three = [probe(0), probe(30), probe(60)];
  // A non-positive window must not disable the rule.
  assert.equal(analyzeEvents(three, { probeLoopMaxGapSeconds: 0 }).findings.length, 1);
});
