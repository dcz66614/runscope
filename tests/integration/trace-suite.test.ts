/**
 * P035-T007 trace-suite tests.
 *
 * Loads the 40 fixed fixtures in `fixtures/traces/**`, runs the
 * PRODUCTION analyzer (`src/core/analyzer.ts`) on each, and checks it
 * against both the fixture manifest and the independent oracle
 * (`tests/oracle/oracle.ts`). Also covers the suite-level requirements
 * from the T007 card:
 * - every abnormal trace hits its expected rule (or, for the
 *   repo-switch / anchor-return groups, its expected transition
 *   sequence with no session-level finding);
 * - normal traces produce zero warnings;
 * - a missing session id never produces a cross-stream false positive
 *   (fixtures n-16/n-17 plus the interleaved-sessions test below);
 * - a single legitimate check in one cwd does not alert;
 * - `command_text` / output / environment never appear in a persisted
 *   file (fixtures are scanned, and events are written to a JSONL file
 *   in a temporary directory and scanned there — this card writes
 *   nothing to the repo itself).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_SCHEMA, FORBIDDEN_PERSISTED_FIELDS } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import { predictOracle } from '../oracle/oracle.ts';
import {
  loadTraces,
  normalizeFinding,
  sortFindings,
  tracesDir,
} from '../fixture-loader.ts';
import type {
  NormalizedFinding,
  TraceFixture,
} from '../fixture-loader.ts';

/** Findings match when rule, witness ids and manifest evidence agree. */
function findingsMatch(
  actual: NormalizedFinding[],
  expected: NormalizedFinding[],
  traceId: string,
): void {
  const got = sortFindings(actual);
  const want = sortFindings(expected);
  assert.equal(
    got.length,
    want.length,
    `${traceId}: finding count ${got.length} != expected ${want.length} ` +
      `(actual ${JSON.stringify(got)}, expected ${JSON.stringify(want)})`,
  );
  for (let i = 0; i < want.length; i += 1) {
    const g = got[i];
    const w = want[i];
    assert.ok(g !== undefined && w !== undefined);
    assert.equal(g.rule_id, w.rule_id, `${traceId}: rule_id`);
    assert.deepEqual(g.event_ids, w.event_ids, `${traceId}: event_ids`);
    for (const [key, value] of Object.entries(w.evidence)) {
      assert.deepEqual(
        g.evidence[key],
        value,
        `${traceId}: evidence.${key} for ${w.rule_id}`,
      );
    }
  }
}

/** Run production + oracle on one fixture and check both vs manifest. */
function checkTrace(fixture: TraceFixture): {
  productionHit: boolean;
  productionFalsePositive: boolean;
} {
  const options = {
    platform: fixture.platform,
    workspaceRoot: fixture.workspace_root,
  };
  const production = analyzeEvents(fixture.events, options);
  const oracle = predictOracle(fixture.events, options);

  assert.deepEqual(
    production.transitions.map((t) => t.transition),
    fixture.expected_transitions,
    `${fixture.trace_id}: production transitions differ from manifest`,
  );
  findingsMatch(
    production.findings.map((finding) => normalizeFinding(finding)),
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
    `${fixture.trace_id} (production)`,
  );
  assert.deepEqual(
    oracle.transitions,
    fixture.expected_transitions,
    `${fixture.trace_id}: oracle transitions differ from manifest`,
  );
  findingsMatch(
    oracle.findings.map((finding) => normalizeFinding(finding)),
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
    `${fixture.trace_id} (oracle)`,
  );

  // Production and oracle must agree with each other, not just with
  // the manifest (a manifest error would otherwise hide a divergence).
  assert.deepEqual(
    sortFindings(
      production.findings.map((finding) => normalizeFinding(finding)),
    ),
    sortFindings(
      oracle.findings.map((finding) => normalizeFinding(finding)),
    ),
    `${fixture.trace_id}: production and oracle disagree`,
  );
  assert.deepEqual(
    production.transitions.map((t) => t.transition),
    oracle.transitions,
    `${fixture.trace_id}: production and oracle transitions disagree`,
  );

  const expected = fixture.expected_findings.map((finding) =>
    normalizeFinding(finding),
  );
  const productionHit =
    production.findings.length === expected.length &&
    production.transitions.map((t) => t.transition).join(',') ===
      fixture.expected_transitions.join(',');
  const productionFalsePositive =
    fixture.kind === 'normal' &&
    production.findings.some((finding) => finding.severity === 'warning');
  return { productionHit, productionFalsePositive };
}

const traces = loadTraces();

test('trace suite: 40 fixed fixtures load (20 abnormal + 20 normal)', () => {
  assert.equal(traces.length, 40);
  assert.equal(
    traces.filter((trace) => trace.kind === 'abnormal').length,
    20,
  );
  assert.equal(
    traces.filter((trace) => trace.kind === 'normal').length,
    20,
  );
});

for (const fixture of traces) {
  test(`trace ${fixture.trace_id} [${fixture.kind}/${fixture.category}]`, () => {
    checkTrace(fixture);
  });
}

test('trace suite: confusion matrix meets the acceptance thresholds', () => {
  let abnormalHits = 0;
  let normalFalsePositives = 0;
  const missed: string[] = [];
  const falsePositiveTraces: string[] = [];
  for (const fixture of traces) {
    const { productionHit, productionFalsePositive } = checkTrace(fixture);
    if (fixture.kind === 'abnormal') {
      if (productionHit) {
        abnormalHits += 1;
      } else {
        missed.push(fixture.trace_id);
      }
    } else if (productionFalsePositive) {
      normalFalsePositives += 1;
      falsePositiveTraces.push(fixture.trace_id);
    }
  }
  // eslint-disable-next-line no-console
  console.log(
    `T007 confusion matrix: abnormal ${abnormalHits}/20 hit, ` +
      `normal ${normalFalsePositives}/20 false positives, ` +
      `missed=[${missed.join(',') || 'NONE'}], ` +
      `false-positives=[${falsePositiveTraces.join(',') || 'NONE'}]`,
  );
  assert.ok(
    abnormalHits >= 19,
    `abnormal hit rate ${abnormalHits}/20 is below the 19/20 threshold (missed: ${missed.join(',')})`,
  );
  assert.equal(
    normalFalsePositives,
    0,
    `normal false positives: ${falsePositiveTraces.join(',')}`,
  );
});

// ---------------------------------------------------------------------------
// Extra suite-level requirements (not covered by a single fixture)
// ---------------------------------------------------------------------------

let inlineSeq = 0;

/** Minimal inline event for the extra tests below (fixed timestamps). */
function inlineEvent(
  overrides: Partial<RunScopeEvent> & { timestamp: string },
): RunScopeEvent {
  inlineSeq += 1;
  const { timestamp, ...rest } = overrides;
  return {
    schema: EVENT_SCHEMA,
    event_id: `inline_e${String(inlineSeq).padStart(2, '0')}`,
    timestamp,
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_inline',
    session_quality: 'exact',
    tool_call_id: null,
    execution_id: `exec_inline_${inlineSeq}`,
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'OTHER',
    command_family: 'other',
    exit_code: 0,
    duration_ms: 5,
    sequence: inlineSeq,
    ...rest,
  };
}

test('no cross-stream false positive: probes split across two sessions do not combine', () => {
  // Two sessions, two probes each, interleaved in time, same cwd.
  // Neither session reaches the 3-probe minimum, so no finding may fire.
  const base = '2026-11-29T10:00:';
  const events: RunScopeEvent[] = [
    inlineEvent({
      timestamp: `${base}00.000Z`,
      session_id: 'session_A',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
    inlineEvent({
      timestamp: `${base}01.000Z`,
      session_id: 'session_B',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
    inlineEvent({
      timestamp: `${base}02.000Z`,
      session_id: 'session_A',
      command_kind: 'PATH_PROBE',
      command_family: 'ls',
    }),
    inlineEvent({
      timestamp: `${base}03.000Z`,
      session_id: 'session_B',
      command_kind: 'PATH_PROBE',
      command_family: 'ls',
    }),
  ];
  const { findings } = analyzeEvents(events);
  assert.deepEqual(findings, []);
  const oracle = predictOracle(events);
  assert.deepEqual(oracle.findings, []);
});

test('no cross-stream false positive: session id missing, probes share one workspace', () => {
  // Same shape as fixture n-16, built inline: three probes, no session.
  const base = '2026-11-29T10:00:';
  const events: RunScopeEvent[] = [0, 2, 4].map((sec, i) =>
    inlineEvent({
      timestamp: `${base}0${sec}.000Z`,
      session_id: null,
      session_quality: 'unknown',
      command_kind: i === 0 ? 'OTHER' : 'PATH_PROBE',
      command_family: i === 0 ? 'other' : 'pwd',
    }),
  );
  const { findings } = analyzeEvents(events);
  assert.deepEqual(findings, []);
});

test('single legitimate check in one cwd does not alert', () => {
  const events: RunScopeEvent[] = [
    inlineEvent({
      timestamp: '2026-11-29T10:00:00.000Z',
      command_kind: 'OTHER',
      command_family: 'other',
    }),
    inlineEvent({
      timestamp: '2026-11-29T10:00:03.000Z',
      command_kind: 'PATH_PROBE',
      command_family: 'pwd',
    }),
  ];
  const { findings, transitions } = analyzeEvents(events);
  assert.deepEqual(findings, []);
  assert.deepEqual(
    transitions.map((t) => t.transition),
    ['SAME_DIR'],
  );
});

test('privacy: no forbidden field appears in any fixture file', () => {
  const dir = tracesDir();
  const pattern = new RegExp(
    `"(${FORBIDDEN_PERSISTED_FIELDS.join('|')})"\\s*:`,
  );
  for (const sub of ['abnormal', 'normal']) {
    for (const name of readdirSync(join(dir, sub))) {
      const text = readFileSync(join(dir, sub, name), 'utf8');
      assert.ok(
        !pattern.test(text),
        `${sub}/${name} contains a forbidden persisted field`,
      );
    }
  }
});

test('privacy: events written to a temp-dir JSONL file contain no forbidden fields', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'runscope-t007-'));
  try {
    const lines = traces.flatMap((fixture) =>
      fixture.events.map((event) => JSON.stringify(event)),
    );
    assert.ok(lines.length > 0);
    const jsonlPath = join(tempDir, 'events.jsonl');
    writeFileSync(jsonlPath, lines.join('\n') + '\n', 'utf8');
    const text = readFileSync(jsonlPath, 'utf8');
    for (const field of FORBIDDEN_PERSISTED_FIELDS) {
      assert.ok(
        !new RegExp(`"${field}"\\s*:`).test(text),
        `persisted JSONL contains forbidden field ${field}`,
      );
    }
    // Every line round-trips as a runscope.event/v1 record.
    for (const line of text.trim().split('\n')) {
      const record = JSON.parse(line) as { schema?: unknown };
      assert.equal(record.schema, EVENT_SCHEMA);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
