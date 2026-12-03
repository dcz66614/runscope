/**
 * P035 RunScope — independent oracle (T007).
 *
 * ORACLE INDEPENDENCE RULE (enforced by `oracle.test.ts`):
 * this file must NEVER import the production analyzer, the transition
 * classifier, the path normalizer, the repo-root resolver, the command
 * classifier, or any store module. The ONLY project import allowed is
 * the frozen schema constants in `src/core/types.ts` (rule thresholds,
 * session-quality helpers, evidence shapes). Everything else here is
 * re-derived from the product book (PROJECT_BOOK.md v1.0.0 §3.4–§3.5)
 * using only Node built-ins (`node:path`). If this file and the
 * production analyzer ever disagree, that is a real signal — do not
 * "fix" the oracle to match the analyzer; report it (see T007 receipt
 * / KNOWN_LIMITATIONS) and let the coordinator decide.
 *
 * What the oracle re-implements, independently and table-driven from
 * the frozen constants:
 * - sorting by (`timestamp`, `sequence`);
 * - grouping: reliable session (`exact` / `inferred` + non-empty id)
 *   -> session group; otherwise non-empty `workspace_id` -> workspace
 *   timeline group (transitions only, never findings); otherwise the
 *   event belongs to no timeline and is skipped;
 * - session anchor: explicit `workspaceRoot` when given, else the
 *   first resolved cwd of the group;
 * - transition priority: REPO_SWITCH > ANCHOR_RETURN > UNRESOLVED >
 *   SAME_DIR > DESCENDANT > ANCESTOR > SIBLING;
 * - CD_NOT_PERSISTED: a CD_INTENT event whose immediately-next event
 *   in the same reliable session starts from the same cwd_key;
 * - PATH_PROBE_LOOP: a run of consecutive PATH_PROBE events in one
 *   reliable session whose first satisfying window of
 *   `RULES.PATH_PROBE_LOOP.min_consecutive_probes` probes shares one
 *   cwd_key and spans at most `RULES.PATH_PROBE_LOOP.max_window_seconds`
 *   seconds; exactly one finding per run.
 *
 * The oracle is deliberately written in a different style from the
 * production code (small local helpers, no shared modules) so that a
 * shared bug cannot hide in a shared helper.
 */

import * as posixPath from 'node:path/posix';
import * as win32Path from 'node:path/win32';
import { RULES, isReliableSessionQuality } from '../../src/core/types.ts';
import type {
  CdNotPersistedEvidence,
  PathTransition,
  ProbeLoopEvidence,
  RunScopeEvent,
  RuleId,
} from '../../src/core/types.ts';

/** Platforms the oracle compares paths on. */
export type OraclePlatform = 'posix' | 'win32';

export interface OracleOptions {
  workspaceRoot?: string | null;
  platform?: OraclePlatform;
}

export interface OracleFinding {
  rule_id: RuleId;
  event_ids: string[];
  evidence: ProbeLoopEvidence | CdNotPersistedEvidence;
}

export interface OracleResult {
  transitions: PathTransition[];
  findings: OracleFinding[];
}

type PathModule = typeof posixPath | typeof win32Path;

function pathModule(platform: OraclePlatform): PathModule {
  return platform === 'win32' ? win32Path : posixPath;
}

/** Epoch ms for an ISO-8601 timestamp, or null when unparseable. */
function toMs(timestamp: string): number | null {
  const ms = Date.parse(timestamp);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Comparison key for one absolute path, re-derived from the spec
 * (§3.2): case-folded on Windows, case-sensitive on POSIX, trailing
 * separator dropped except on a root.
 */
export function oracleCwdKey(
  displayPath: string,
  platform: OraclePlatform,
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
  }
  const root = pm.parse(normalized).root;
  if (normalized.length > root.length && normalized.endsWith(pm.sep)) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/**
 * Relative path of `to` from `from`, or null when `to` is not inside
 * (or equal to) `from`. Containment is decided with `path.relative`,
 * never with a string prefix.
 */
function oracleRelativePath(
  from: string,
  to: string,
  platform: OraclePlatform,
): string | null {
  const pm = pathModule(platform);
  const rel = pm.relative(from, to);
  if (rel === '') return '';
  if (rel === '..' || rel.startsWith(`..${pm.sep}`)) return null;
  if (pm.isAbsolute(rel)) return null;
  return rel;
}

/** Grouping key for one event, or null when it belongs to no timeline. */
function oracleGroupKey(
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

/** Transition for one adjacent pair, priority per the product book. */
function oracleTransition(
  prev: RunScopeEvent,
  next: RunScopeEvent,
  anchorKey: string | null,
  platform: OraclePlatform,
): PathTransition {
  // 1. Both repo roots known and different.
  if (
    prev.repo_root !== null &&
    next.repo_root !== null &&
    oracleCwdKey(prev.repo_root, platform) !==
      oracleCwdKey(next.repo_root, platform)
  ) {
    return 'REPO_SWITCH';
  }
  // 2. Next lands on the anchor while previous was elsewhere.
  if (
    anchorKey !== null &&
    next.cwd_key !== null &&
    next.cwd_key === anchorKey &&
    prev.cwd_key !== anchorKey
  ) {
    return 'ANCHOR_RETURN';
  }
  // 3. Either cwd unresolvable.
  if (prev.cwd === null || next.cwd === null) {
    return 'UNRESOLVED';
  }
  // 4. Same directory.
  if (
    prev.cwd_key !== null &&
    next.cwd_key !== null &&
    prev.cwd_key === next.cwd_key
  ) {
    return 'SAME_DIR';
  }
  // 5./6. Containment.
  if (oracleRelativePath(prev.cwd, next.cwd, platform) !== null) {
    return 'DESCENDANT';
  }
  if (oracleRelativePath(next.cwd, prev.cwd, platform) !== null) {
    return 'ANCESTOR';
  }
  // 7. Anything else resolved and distinct.
  return 'SIBLING';
}

interface OracleGroup {
  sessionId: string | null;
  workspaceId: string | null;
  reliable: boolean;
  events: RunScopeEvent[];
}

/**
 * Independent prediction for one batch of events. Pure function: no
 * I/O, no production imports, no retained state.
 */
export function predictOracle(
  events: readonly RunScopeEvent[],
  options: OracleOptions = {},
): OracleResult {
  const platform: OraclePlatform =
    options.platform ?? (process.platform === 'win32' ? 'win32' : 'posix');

  const sorted = [...events].sort((a, b) => {
    const aMs = toMs(a.timestamp) ?? 0;
    const bMs = toMs(b.timestamp) ?? 0;
    if (aMs !== bMs) return aMs - bMs;
    return a.sequence - b.sequence;
  });

  const groups: OracleGroup[] = [];
  const byKey = new Map<string, OracleGroup>();
  for (const event of sorted) {
    const key = oracleGroupKey(event);
    if (key === null) continue;
    const mapKey = `${key.kind}:${key.key}`;
    let group = byKey.get(mapKey);
    if (group === undefined) {
      group = {
        sessionId: key.kind === 'session' ? key.key : null,
        workspaceId:
          key.kind === 'workspace' ? key.key : event.workspace_id,
        reliable: key.kind === 'session',
        events: [],
      };
      byKey.set(mapKey, group);
      groups.push(group);
    }
    group.events.push(event);
  }

  const transitions: PathTransition[] = [];
  const findings: OracleFinding[] = [];

  for (const group of groups) {
    // Anchor: explicit workspace root, else first resolved cwd.
    let anchorKey: string | null = null;
    if (options.workspaceRoot !== null && options.workspaceRoot !== undefined) {
      anchorKey = oracleCwdKey(options.workspaceRoot, platform);
    } else {
      for (const event of group.events) {
        if (event.cwd !== null && event.cwd !== '') {
          anchorKey =
            event.cwd_key ?? oracleCwdKey(event.cwd, platform);
          break;
        }
      }
    }

    for (let i = 1; i < group.events.length; i += 1) {
      const prev = group.events[i - 1];
      const next = group.events[i];
      if (prev === undefined || next === undefined) continue;
      transitions.push(oracleTransition(prev, next, anchorKey, platform));
    }

    if (!group.reliable) continue;

    // CD_NOT_PERSISTED: each CD_INTENT vs its immediate successor.
    for (let i = 0; i < group.events.length; i += 1) {
      const cdEvent = group.events[i];
      if (cdEvent === undefined || cdEvent.command_kind !== 'CD_INTENT') {
        continue;
      }
      const nextEvent = group.events[i + 1];
      if (nextEvent === undefined) continue;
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
        rule_id: 'CD_NOT_PERSISTED',
        event_ids: [cdEvent.event_id, nextEvent.event_id],
        evidence,
      });
    }

    // PATH_PROBE_LOOP: maximal consecutive-probe runs, first window.
    const minProbes = RULES.PATH_PROBE_LOOP.min_consecutive_probes;
    const maxWindow = RULES.PATH_PROBE_LOOP.max_window_seconds;
    let runStart = -1;
    const flushRun = (runEndExclusive: number): void => {
      if (runStart === -1) return;
      const run = group.events.slice(runStart, runEndExclusive);
      runStart = -1;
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
        const firstMs = toMs(first.timestamp);
        const lastMs = toMs(last.timestamp);
        if (firstMs === null || lastMs === null) continue;
        const windowSeconds = (lastMs - firstMs) / 1000;
        if (windowSeconds < 0 || windowSeconds > maxWindow) continue;
        const evidence: ProbeLoopEvidence = {
          probe_count: window.length,
          window_seconds: windowSeconds,
          same_cwd: true,
        };
        findings.push({
          rule_id: 'PATH_PROBE_LOOP',
          event_ids: window.map((probe) => probe.event_id),
          evidence,
        });
        return;
      }
    };
    for (let i = 0; i < group.events.length; i += 1) {
      const event = group.events[i];
      if (event !== undefined && event.command_kind === 'PATH_PROBE') {
        if (runStart === -1) runStart = i;
      } else {
        flushRun(i);
      }
    }
    flushRun(group.events.length);
  }

  // Deterministic order: findings follow first-witness order.
  const indexOf = new Map<string, number>();
  for (const group of groups) {
    group.events.forEach((event, i) => {
      if (!indexOf.has(event.event_id)) indexOf.set(event.event_id, i);
    });
  }
  findings.sort((a, b) => {
    const aFirst = a.event_ids[0] ?? '';
    const bFirst = b.event_ids[0] ?? '';
    return (indexOf.get(aFirst) ?? 0) - (indexOf.get(bFirst) ?? 0);
  });

  return { transitions, findings };
}
