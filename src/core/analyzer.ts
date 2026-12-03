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
