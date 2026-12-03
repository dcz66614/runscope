/**
 * P035-T011 static HTML report smoke tests.
 *
 * Runner: Node 24 built-in `node:test` + `node:assert/strict` (zero deps).
 * Run: `node --test tests/integration/report.test.ts` or `npm test` (whole suite).
 *
 * Coverage contract (task card P035-T011, PROJECT_BOOK §5.4, §3.5, §7, FR-09):
 * - Pure generator: summary counts (events / sessions / findings / time
 *   range), rule text with the frozen RULES thresholds (3 probes, 90s),
 *   timeline rows carry event_id + time + session + cwd + transition +
 *   command_kind, finding cards carry rule_id + severity + message +
 *   witness event ids + key evidence values.
 * - Normal directory changes (DESCENDANT / ANCHOR_RETURN / SIBLING /
 *   SAME_DIR) are never styled as faults: their timeline rows carry no
 *   `error` / `red` class marker and the stylesheet defines no red colour.
 * - Offline: the generated file is a single static file with ZERO remote
 *   resources — byte-scan asserts 0 occurrences of `http://`,
 *   `https://`, `<link` and `<script` (zero JS at all).
 * - Privacy: home prefix redacted to `~` (same rule as `export
 *   --redact`); every dynamic field HTML-escaped (a cwd carrying a
 *   `<script>` payload is emitted escaped, never as live markup); no
 *   forbidden persisted field name appears in the output.
 * - CLI: `runscope report --out <path>` reads the store, runs the
 *   frozen analyzer and writes a real report (exit 0, stdout names the
 *   path and counts); an empty store still yields a valid report with
 *   a "No events" summary and exit 0; the default `--out` is
 *   `./runscope-report.html`; an unwritable output path exits non-zero
 *   with an error instead of silently succeeding.
 * - Determinism: the same fixed input + fixed `generatedAt` renders
 *   byte-identical HTML twice.
 *
 * Every test uses fresh `fs.mkdtemp` directories in the system temp
 * area and removes them afterwards — no test ever writes into the repo
 * or the user's real home / store directory. All ids, timestamps and
 * paths in the fixture are fixed synthetic values.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeEvents } from '../../src/core/analyzer.ts';
import { RULES } from '../../src/core/types.ts';
import type { RunScopeEvent } from '../../src/core/types.ts';
import { JsonlStore } from '../../src/store/jsonl.ts';
import {
  escapeHtml,
  generateHtmlReport,
  redactHomePath,
} from '../../src/report/html.ts';

const REPO_ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const CLI_PATH = join(REPO_ROOT, 'src', 'cli.ts');
const FIXTURE_PATH = join(
  REPO_ROOT,
  'tests',
  'fixtures',
  'report',
  'events.json',
);
const FIXTURE_HOME = '/home/testuser';
const FIXED_GENERATED_AT = '2026-11-29T12:00:00.000Z';

interface FixtureFile {
  events: RunScopeEvent[];
  home_dir_for_redaction: string;
}

function loadFixture(): RunScopeEvent[] {
  const parsed = JSON.parse(
    readFileSync(FIXTURE_PATH, 'utf8'),
  ) as FixtureFile;
  assert.equal(parsed.home_dir_for_redaction, FIXTURE_HOME);
  return parsed.events;
}

/** Render the fixture through the frozen analyzer + the report generator. */
function renderFixture(): string {
  const events = loadFixture();
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 2);
  return generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
}

/** Count non-overlapping occurrences of `needle` in `haystack`. */
function countOccurrences(haystack: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return count;
    count += 1;
    from = at + needle.length;
  }
}

/** All `<tr ...>...</tr>` timeline rows (the table body), in order. */
function timelineRows(html: string): string[] {
  const body = html.split('<tbody>')[1]?.split('</tbody>')[0] ?? '';
  return body.split('</tr>').slice(0, -1);
}

/** The `class="..."` value of one row, or null when the row has none. */
function rowClass(row: string): string | null {
  const match = /class="([^"]*)"/.exec(row);
  return match === null ? null : (match[1] as string);
}

test('summary, rules, timeline and findings explain the fixture', () => {
  const html = renderFixture();
  // Summary counts.
  assert.match(html, /<dt>Events<\/dt><dd>10<\/dd>/);
  assert.match(html, /<dt>Sessions<\/dt><dd>1<\/dd>/);
  assert.match(html, /<dt>Findings<\/dt><dd>2<\/dd>/);
  assert.match(
    html,
    /2026-11-29T10:00:00\.000Z — 2026-11-29T10:00:18\.000Z/,
  );
  // Rules section: both rule ids, thresholds read from the frozen RULES.
  assert.match(html, /CD_NOT_PERSISTED/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.match(
    html,
    new RegExp(`at least ${RULES.PATH_PROBE_LOOP.min_consecutive_probes} consecutive path-probe calls`),
  );
  assert.match(
    html,
    new RegExp(`at most ${RULES.PATH_PROBE_LOOP.max_window_seconds} seconds`),
  );
  assert.match(html, /A path transition is a fact, not a fault/);
  // Timeline rows carry every required column for every fixture event.
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  for (const event of loadFixture()) {
    assert.ok(
      rows.some((row) => row.includes(event.event_id)),
      `timeline must list ${event.event_id}`,
    );
  }
  assert.ok(rows[6]?.includes('DESCENDANT')); // rep_e07: monorepo -> apps/web
  assert.ok(rows[7]?.includes('ANCHOR_RETURN')); // rep_e08: back to anchor
  assert.ok(rows[0]?.includes('SESSION_ANCHOR'));
  assert.ok(rows[3]?.includes('PATH_PROBE'));
  // Finding cards: rule, severity, message, witness ids, key evidence.
  assert.match(html, /CD_NOT_PERSISTED/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.match(html, /<span class="severity">warning<\/span>/);
  assert.match(html, /rep_e02/);
  assert.match(html, /rep_e03/);
  assert.match(html, /rep_e04/);
  assert.match(html, /rep_e06/);
  assert.match(html, /<th scope="row">probe_count<\/th><td>3<\/td>/);
  assert.match(html, /<th scope="row">window_seconds<\/th><td>4<\/td>/);
  assert.match(html, /<th scope="row">same_cwd<\/th><td>true<\/td>/);
  assert.match(html, /<th scope="row">base_cwd<\/th><td>~\/work\/monorepo<\/td>/);
  // Limitations section (live hook, workspace-level, Windows).
  assert.match(html, /Live-hook behaviour was not verified/);
  assert.match(html, /never produce a session-level finding/);
  assert.match(html, /Windows was not tested/);
});

/** Clone a fixture event with field overrides (synthetic ids kept fixed). */
function cloneEvent(
  base: RunScopeEvent,
  overrides: Partial<RunScopeEvent>,
): RunScopeEvent {
  return { ...base, ...overrides };
}

/** The transition cell (6th `<td>`) of one timeline row. */
function transitionCell(row: string): string {
  const cells = row.split('</td>').slice(0, -1);
  return cells[5]?.replace(/<td>/, '') ?? '';
}

test('fixture: workspace-only event row is WORKSPACE_START, not SESSION_ANCHOR (F-10)', () => {
  const html = renderFixture();
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  // rep_e10 is the only event of workspace group workspace_02: its
  // row must be labelled as a workspace start, never a session anchor.
  const last = rows[9] as string;
  assert.ok(last.includes('rep_e10'));
  assert.equal(transitionCell(last), 'WORKSPACE_START');
  assert.ok(!last.includes('SESSION_ANCHOR'));
  // Exactly one SESSION_ANCHOR in the whole report: the session
  // group's first event (rep_e01).
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 1);
});

test('timeline anchor is per-group: workspace-only batch starts with WORKSPACE_START (F-10)', () => {
  const base = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const events = [
    cloneEvent(base, {
      event_id: 'ws_e01',
      execution_id: 'exec_ws_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
      cwd: '/home/testuser/work/a',
      cwd_key: '/home/testuser/work/a',
    }),
    cloneEvent(base, {
      event_id: 'ws_e02',
      execution_id: 'exec_ws_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
      cwd: '/home/testuser/work/b',
      cwd_key: '/home/testuser/work/b',
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 2);
  assert.equal(transitionCell(rows[0] as string), 'WORKSPACE_START');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 0);
});

test('timeline anchor is per-group: ungrouped batch starts with RECORDED (F-10)', () => {
  const base = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const ungrouped: Partial<RunScopeEvent> = {
    session_id: null,
    session_quality: 'unknown',
    workspace_id: null,
  };
  const events = [
    cloneEvent(base, {
      ...ungrouped,
      event_id: 'ug_e01',
      execution_id: 'exec_ug_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
    }),
    cloneEvent(base, {
      ...ungrouped,
      event_id: 'ug_e02',
      execution_id: 'exec_ug_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 2);
  // Ungrouped events have no group and no transition: plain RECORDED.
  assert.equal(transitionCell(rows[0] as string), 'RECORDED');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 0);
});

test('timeline anchor is per-group: session anchor follows its group, not row 0 (F-10)', () => {
  const wsBase = loadFixture()[9] as RunScopeEvent; // rep_e10, workspace-only
  const sessBase = loadFixture()[0] as RunScopeEvent; // rep_e01, session
  const events = [
    cloneEvent(wsBase, {
      event_id: 'mix_e01',
      execution_id: 'exec_mix_01',
      timestamp: '2026-11-29T11:00:00.000Z',
      sequence: 1,
    }),
    cloneEvent(sessBase, {
      event_id: 'mix_e02',
      execution_id: 'exec_mix_02',
      timestamp: '2026-11-29T11:00:02.000Z',
      sequence: 2,
    }),
    cloneEvent(sessBase, {
      event_id: 'mix_e03',
      execution_id: 'exec_mix_03',
      timestamp: '2026-11-29T11:00:04.000Z',
      sequence: 3,
    }),
  ];
  const analysis = analyzeEvents(events);
  assert.equal(analysis.findings.length, 0);
  const html = generateHtmlReport(events, analysis, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  const rows = timelineRows(html);
  assert.equal(rows.length, 3);
  // Row 0 is the workspace group's first event, not a session anchor.
  assert.equal(transitionCell(rows[0] as string), 'WORKSPACE_START');
  // The session group's first event is row 1 — it carries the anchor.
  assert.equal(transitionCell(rows[1] as string), 'SESSION_ANCHOR');
  assert.equal(countOccurrences(html, 'SESSION_ANCHOR'), 1);
});

test('normal directory changes are never styled as faults', () => {
  const html = renderFixture();
  const rows = timelineRows(html);
  assert.equal(rows.length, 10);
  for (const row of rows) {
    const cls = rowClass(row);
    assert.ok(cls !== null, 'every timeline row carries a class');
    assert.ok(
      !/\berror\b/.test(cls as string) && !/\bred\b/.test(cls as string),
      `normal row must not carry an error/red class marker: ${cls}`,
    );
  }
  // The descendant / anchor-return rows are plain neutral rows.
  assert.equal(rowClass(rows[6] as string), 'timeline-row');
  assert.equal(rowClass(rows[7] as string), 'timeline-row');
  // Witness rows get the (amber) finding marker, never an error marker.
  assert.equal(rowClass(rows[3] as string), 'timeline-row timeline-row--finding');
  // The stylesheet defines no red colour at all.
  const style = html.split('<style>')[1]?.split('</style>')[0] ?? '';
  assert.equal(countOccurrences(style.toLowerCase(), 'red'), 0);
  assert.equal(countOccurrences(style, '#f00'), 0);
  assert.equal(countOccurrences(style, '#ff0000'), 0);
});

test('offline: zero remote resources and zero JavaScript', () => {
  const html = renderFixture();
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<link'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
  assert.equal(countOccurrences(html, '<script src'), 0);
  assert.equal(countOccurrences(html, 'src='), 0);
  assert.equal(countOccurrences(html, 'href='), 0);
  assert.match(html, /<style>/);
  assert.match(html, /no network requests, no external styles, no scripts/);
});

test('privacy: home redacted, dynamic fields escaped, no forbidden fields', () => {
  const html = renderFixture();
  // Home prefix replaced with `~` everywhere; the real home never appears.
  assert.equal(countOccurrences(html, '/home/testuser'), 0);
  assert.match(html, /~\/work\/monorepo/);
  // The injection payload in rep_e09's cwd is escaped, never live markup.
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(countOccurrences(html, '<script>alert'), 0);
  assert.equal(countOccurrences(html, '<script>'), 0);
  // No forbidden persisted field name appears anywhere in the report.
  for (const field of ['command_text', 'stdout', 'stderr', 'transcript']) {
    assert.equal(countOccurrences(html, field), 0, field);
  }
  // Helpers behave the same in isolation.
  assert.equal(escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(redactHomePath('/home/testuser/work', FIXTURE_HOME), '~/work');
  assert.equal(redactHomePath('/home/testuser', FIXTURE_HOME), '~');
  assert.equal(redactHomePath('/elsewhere', FIXTURE_HOME), '/elsewhere');
  assert.equal(redactHomePath(null, FIXTURE_HOME), null);
});

test('determinism: same fixed input renders byte-identical HTML', () => {
  const first = renderFixture();
  const second = renderFixture();
  assert.equal(first, second);
});

test('empty input renders a valid report with a no-events summary', () => {
  const html = generateHtmlReport([], { transitions: [], findings: [] }, {
    homeDir: FIXTURE_HOME,
    generatedAt: FIXED_GENERATED_AT,
  });
  assert.match(html, /<dt>Events<\/dt><dd>0<\/dd>/);
  assert.match(html, /<dt>Findings<\/dt><dd>0<\/dd>/);
  assert.match(html, /No events recorded yet/);
  assert.match(html, /No findings/);
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
});

// ---------------------------------------------------------------------------
// CLI wiring
// ---------------------------------------------------------------------------

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runCli(
  args: string[],
  options: { storeDir?: string; cwd?: string; env?: NodeJS.ProcessEnv } = {},
): CliResult {
  const env: NodeJS.ProcessEnv = { ...process.env, ...(options.env ?? {}) };
  if (options.storeDir !== undefined) env['RUNSCOPE_STORE_DIR'] = options.storeDir;
  const result = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: options.cwd ?? process.cwd(),
    env,
    encoding: 'utf8',
    input: '',
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

async function seedStore(storeDir: string): Promise<void> {
  const store = new JsonlStore(storeDir);
  for (const event of loadFixture()) {
    await store.appendEvent(event);
  }
}

test('cli report writes a real report from the store and prints path + counts', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-store-'));
  const outDir = mkdtempSync(join(tmpdir(), 'runscope-t011-out-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  });
  await seedStore(store);
  const outPath = join(outDir, 'report.html');
  const result = runCli(['report', '--out', outPath], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Report written to/);
  assert.match(result.stdout, /10 events, 1 session, 2 findings/);
  assert.ok(existsSync(outPath));
  const html = readFileSync(outPath, 'utf8');
  assert.match(html, /rep_e04/);
  assert.match(html, /PATH_PROBE_LOOP/);
  assert.equal(countOccurrences(html, 'http://'), 0);
  assert.equal(countOccurrences(html, 'https://'), 0);
  assert.equal(countOccurrences(html, '<script'), 0);
  // The stored home path is the fixture's synthetic home, not the real
  // one — the CLI redacts against the real homedir, so the fixture
  // path is shown as-is; assert the report at least contains the events.
  assert.match(html, /\/home\/testuser\/work\/monorepo/);
});

test('cli report on an empty store exits 0 with a no-events report', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-empty-'));
  const outDir = mkdtempSync(join(tmpdir(), 'runscope-t011-empty-out-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  });
  const outPath = join(outDir, 'empty.html');
  const result = runCli(['report', '--out', outPath], { storeDir: store });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /0 events, 0 sessions, 0 findings/);
  assert.match(readFileSync(outPath, 'utf8'), /No events recorded yet/);
});

test('cli report defaults to ./runscope-report.html in the working directory', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-def-'));
  const work = mkdtempSync(join(tmpdir(), 'runscope-t011-def-work-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
  });
  await seedStore(store);
  const result = runCli(['report'], { storeDir: store, cwd: work });
  assert.equal(result.status, 0, result.stderr);
  const outPath = join(work, 'runscope-report.html');
  assert.ok(existsSync(outPath));
  assert.match(readFileSync(outPath, 'utf8'), /RunScope trajectory report/);
});

test('cli report fails non-zero when the output file cannot be written', async (t) => {
  const store = mkdtempSync(join(tmpdir(), 'runscope-t011-fail-'));
  const blocker = mkdtempSync(join(tmpdir(), 'runscope-t011-blocker-'));
  t.after(() => {
    rmSync(store, { recursive: true, force: true });
    rmSync(blocker, { recursive: true, force: true });
  });
  await seedStore(store);
  // The output path's parent is an existing FILE, so no directory can
  // be created under it and the write must fail loudly.
  const blockerFile = join(blocker, 'not-a-dir');
  writeFileSync(blockerFile, 'x', 'utf8');
  const result = runCli(['report', '--out', join(blockerFile, 'report.html')], {
    storeDir: store,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /report: failed to write/);
  assert.equal(existsSync(join(blockerFile, 'report.html')), false);
});
