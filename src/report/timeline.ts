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
