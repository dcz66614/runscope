/**
 * P035-T007 oracle tests.
 *
 * The oracle (`oracle.ts`) is the independent reference implementation:
 * it must agree with every fixture manifest on its own, before the
 * production analyzer is even consulted. This file also carries the
 * independence guard: the oracle source may import only the frozen
 * schema constants (`src/core/types.ts`) and Node built-ins — never the
 * production analyzer or any of its helpers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { predictOracle } from './oracle.ts';
import {
  loadTraces,
  normalizeFinding,
  sortFindings,
} from '../fixture-loader.ts';
import type { TraceFixture } from '../fixture-loader.ts';

/** Every import specifier found in the oracle source must be allowed. */
test('oracle independence guard: only types.ts + node built-ins may be imported', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(join(here, 'oracle.ts'), 'utf8');
  const specifiers = [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(
    (match) => match[1] ?? '',
  );
  assert.ok(
    specifiers.length > 0,
    'guard found no imports at all — the regex may be broken',
  );
  for (const specifier of specifiers) {
    const allowed =
      specifier === '../../src/core/types.ts' ||
      specifier.startsWith('node:');
    assert.ok(
      allowed,
      `oracle.ts imports forbidden module: ${specifier}`,
    );
  }
  // Belt and braces: the forbidden module names must not appear in any
  // import statement, even under a different relative spelling.
  const forbidden = [
    'analyzer',
    'transition',
    'path-normalize',
    'repo-root',
    'command-classifier',
    'store/',
  ];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('import ')) continue;
    for (const name of forbidden) {
      assert.ok(
        !trimmed.includes(name),
        `oracle.ts import line mentions forbidden module ${name}: ${trimmed}`,
      );
    }
  }
});

/** Compare one oracle prediction against one fixture manifest. */
function checkOracleAgainstFixture(fixture: TraceFixture): void {
  const result = predictOracle(fixture.events, {
    platform: fixture.platform,
    workspaceRoot: fixture.workspace_root,
  });
  assert.deepEqual(
    result.transitions,
    fixture.expected_transitions,
    `${fixture.trace_id}: oracle transitions differ from manifest`,
  );
  const actual = sortFindings(
    result.findings.map((finding) => normalizeFinding(finding)),
  );
  const expected = sortFindings(
    fixture.expected_findings.map((finding) => normalizeFinding(finding)),
  );
  assert.equal(
    actual.length,
    expected.length,
    `${fixture.trace_id}: oracle finding count ${actual.length} != expected ${expected.length} ` +
      `(actual ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)})`,
  );
  for (let i = 0; i < expected.length; i += 1) {
    const got = actual[i];
    const want = expected[i];
    assert.ok(got !== undefined && want !== undefined);
    assert.equal(got.rule_id, want.rule_id, `${fixture.trace_id}: rule_id`);
    assert.deepEqual(
      got.event_ids,
      want.event_ids,
      `${fixture.trace_id}: event_ids for ${want.rule_id}`,
    );
    for (const [key, value] of Object.entries(want.evidence)) {
      assert.deepEqual(
        got.evidence[key],
        value,
        `${fixture.trace_id}: evidence.${key} for ${want.rule_id}`,
      );
    }
  }
}

const traces = loadTraces();

test('oracle: 40 fixed fixtures load (20 abnormal + 20 normal)', () => {
  assert.equal(traces.length, 40);
  assert.equal(
    traces.filter((trace) => trace.kind === 'abnormal').length,
    20,
  );
  assert.equal(
    traces.filter((trace) => trace.kind === 'normal').length,
    20,
  );
  for (const trace of traces) {
    assert.equal(trace.synthetic, true, `${trace.trace_id}: synthetic`);
    assert.ok(trace.events.length >= 2, `${trace.trace_id}: events`);
  }
});

for (const fixture of traces) {
  test(`oracle matches manifest: ${fixture.trace_id} (${fixture.category})`, () => {
    checkOracleAgainstFixture(fixture);
  });
}

test('oracle: abnormal traces carry an expected signal (finding or transition fact)', () => {
  for (const fixture of traces.filter(
    (trace) => trace.kind === 'abnormal',
  )) {
    const hasFinding = fixture.expected_findings.length > 0;
    const hasSwitchOrReturn = fixture.expected_transitions.some(
      (transition) =>
        transition === 'REPO_SWITCH' || transition === 'ANCHOR_RETURN',
    );
    assert.ok(
      hasFinding || hasSwitchOrReturn,
      `${fixture.trace_id}: abnormal trace has neither a finding nor a switch/return transition`,
    );
  }
});

test('oracle: normal traces expect zero findings', () => {
  for (const fixture of traces.filter(
    (trace) => trace.kind === 'normal',
  )) {
    assert.deepEqual(
      fixture.expected_findings,
      [],
      `${fixture.trace_id}: normal trace must expect no findings`,
    );
  }
});
