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
