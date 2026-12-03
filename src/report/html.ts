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
