/**
 * P035-T012-FIX-01 5000-scale re-measurement.
 *
 * Byte-identical measurement methodology to `measure-performance.mjs`
 * (same fixed inputs, same percentile method, same warmup, same
 * analyzer/CLI sections); the ONLY differences are:
 *   - warm-capture N: 2000 -> 5000 measured iterations (after 200 warmup),
 *   - results are written to `results-5000.json` instead of `results.json`.
 * Purpose: prove the warm-capture p95 no longer grows with store size
 * (the T012 defect grew from 4.85 ms first-500 to 13.35 ms last-500).
 *
 * P035-T012 performance measurement (read-only wrt product code).
 *
 * Measures, with FIXED deterministic inputs, against the built output
 * in `dist/` (run `npm run build` first):
 *   (a) warm capture: `codexHookToEvent` (PreToolUse) + `JsonlStore.appendEvent`,
 *       200 warmup iterations (discarded), then N=2000 measured iterations;
 *   (b) analyzer: `analyzeEvents` once per each of the 40 fixed traces,
 *       plus one batch call over all 40 traces' events;
 *   (c) CLI end-to-end: `node dist/cli.js timeline --last 30` against a
 *       store seeded with all 40 traces' events, 3 runs.
 *
 * No network is used. Temporary stores live under os.tmpdir() and are
 * removed afterwards. Results are printed to stdout and written to
 * `results.json` next to this script. Percentiles use the nearest-rank
 * method (index ceil(p/100 * N) - 1 on the sorted samples).
 *
 * Threshold under test (PROJECT_BOOK §9.2): warm capture p95 < 10 ms.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import { writeFileSync } from 'node:fs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const DIST = join(REPO_ROOT, 'dist');
const FIXTURES_DIR = join(REPO_ROOT, 'fixtures', 'traces');

const { codexHookToEvent } = await import(join(DIST, 'adapters', 'codex.js'));
const { JsonlStore } = await import(join(DIST, 'store', 'jsonl.js'));
const { analyzeEvents } = await import(join(DIST, 'core', 'analyzer.js'));

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
  return {
    n: samples.length,
    mean_ms: round3(mean),
    p50_ms: round3(percentile(sorted, 50)),
    p95_ms: round3(percentile(sorted, 95)),
    p99_ms: round3(percentile(sorted, 99)),
    max_ms: round3(sorted[sorted.length - 1]),
    min_ms: round3(sorted[0]),
  };
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function loadTraces() {
  const traces = [];
  for (const sub of ['abnormal', 'normal']) {
    for (const name of readdirSync(join(FIXTURES_DIR, sub)).sort()) {
      traces.push(JSON.parse(readFileSync(join(FIXTURES_DIR, sub, name), 'utf8')));
    }
  }
  traces.sort((a, b) => a.trace_id.localeCompare(b.trace_id));
  return traces;
}

// ---------------------------------------------------------------------------
// (a) Warm capture: codexHookToEvent (Pre) + store append
// ---------------------------------------------------------------------------
async function measureWarmCapture() {
  const storeDir = mkdtempSync(join(tmpdir(), 'runscope-perf-capture-'));
  const store = new JsonlStore(storeDir);
  await store.init();
  const baseMs = Date.parse('2026-11-30T00:00:00.000Z');
  const makePayload = (i) => ({
    hook_event_name: 'PreToolUse',
    session_id: 'session_perf',
    tool_use_id: `tool_perf_${i}`,
    cwd: REPO_ROOT,
    tool_name: 'Bash',
    tool_input: { command: 'pwd' },
  });
  const WARMUP = 200;
  const N = 5000;
  for (let i = 0; i < WARMUP; i += 1) {
    const result = codexHookToEvent(makePayload(i), {
      now: () => new Date(baseMs + i),
    });
    if (result.kind !== 'event') throw new Error(`warmup ${i}: ${result.reason}`);
    await store.appendEvent(result.event);
  }
  const samples = [];
  for (let i = 0; i < N; i += 1) {
    const t0 = performance.now();
    const result = codexHookToEvent(makePayload(WARMUP + i), {
      now: () => new Date(baseMs + WARMUP + i),
    });
    if (result.kind !== 'event') throw new Error(`measured ${i}: ${result.reason}`);
    await store.appendEvent(result.event);
    samples.push(performance.now() - t0);
  }
  const { records } = await store.readEvents();
  const stats = summarize(samples);
  rmSync(storeDir, { recursive: true, force: true });
  return { ...stats, events_appended: records.length, warmup_iterations: WARMUP, threshold_p95_ms: 10, pass: stats.p95_ms < 10 };
}

// ---------------------------------------------------------------------------
// (b) Analyzer on the 40 fixed traces
// ---------------------------------------------------------------------------
function measureAnalyzer(traces) {
  const perTrace = [];
  let totalFindings = 0;
  for (const trace of traces) {
    const t0 = performance.now();
    const result = analyzeEvents(trace.events, {
      platform: trace.platform,
      workspaceRoot: trace.workspace_root,
    });
    const ms = performance.now() - t0;
    perTrace.push({ trace_id: trace.trace_id, kind: trace.kind, ms: round3(ms), findings: result.findings.length, transitions: result.transitions.length });
    totalFindings += result.findings.length;
  }
  const allEvents = traces.flatMap((t) => t.events);
  const t0 = performance.now();
  const batch = analyzeEvents(allEvents, {});
  const batchMs = performance.now() - t0;
  return {
    per_trace: summarize(perTrace.map((r) => r.ms)),
    per_trace_detail: perTrace,
    total_events: allEvents.length,
    total_findings: totalFindings,
    batch_all_40_traces_ms: round3(batchMs),
    batch_findings: batch.findings.length,
    batch_transitions: batch.transitions.length,
  };
}

// ---------------------------------------------------------------------------
// (c) CLI timeline --last 30 end-to-end on a store seeded with 40 traces
// ---------------------------------------------------------------------------
async function measureCliTimeline(traces) {
  const storeDir = mkdtempSync(join(tmpdir(), 'runscope-perf-cli-'));
  const store = new JsonlStore(storeDir);
  await store.init();
  let seeded = 0;
  for (const trace of traces) {
    for (const event of trace.events) {
      await store.appendEvent(event);
      seeded += 1;
    }
  }
  const runs = [];
  let lastStdoutLines = 0;
  for (let run = 0; run < 3; run += 1) {
    const t0 = performance.now();
    const out = execFileSync(
      process.execPath,
      [join(DIST, 'cli.js'), 'timeline', '--last', '30'],
      { encoding: 'utf8', env: { ...process.env, RUNSCOPE_STORE_DIR: storeDir } },
    );
    const ms = performance.now() - t0;
    lastStdoutLines = out.trim().split('\n').length;
    runs.push(round3(ms));
  }
  rmSync(storeDir, { recursive: true, force: true });
  return { runs_ms: runs, median_ms: round3(percentile([...runs].sort((a, b) => a - b), 50)), events_seeded: seeded, stdout_lines_last_run: lastStdoutLines };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const traces = loadTraces();
console.log(`traces loaded: ${traces.length} (abnormal ${traces.filter((t) => t.kind === 'abnormal').length}, normal ${traces.filter((t) => t.kind === 'normal').length}), total events ${traces.reduce((s, t) => s + t.events.length, 0)}`);

const warmCapture = await measureWarmCapture();
console.log('warm capture (codexHookToEvent Pre + store append, N=5000 after 200 warmup):', JSON.stringify(warmCapture));

const analyzer = measureAnalyzer(traces);
console.log('analyzer per-trace (40 traces):', JSON.stringify(analyzer.per_trace));
console.log(`analyzer batch (all 40 traces, ${analyzer.total_events} events): ${analyzer.batch_all_40_traces_ms} ms, findings=${analyzer.batch_findings}, transitions=${analyzer.batch_transitions}`);

const cli = await measureCliTimeline(traces);
console.log('CLI timeline --last 30 (seeded store, 3 runs):', JSON.stringify(cli));

const results = {
  generated_at_utc: new Date().toISOString(),
  repo_root: REPO_ROOT,
  node_version: process.version,
  platform: `${process.platform} ${process.arch}`,
  machine: {
    cpus: os.cpus().length,
    total_mem_mb: Math.round(os.totalmem() / 1024 / 1024),
    free_mem_mb: Math.round(os.freemem() / 1024 / 1024),
    loadavg_1_5_15: os.loadavg().map((v) => round3(v)),
    uptime_s: Math.round(os.uptime()),
  },
  warm_capture: warmCapture,
  analyzer,
  cli_timeline_last_30: cli,
  thresholds: { warm_capture_p95_ms_lt: 10 },
  verdict: warmCapture.pass ? 'PASS (warm capture p95 < 10ms)' : 'FAIL (warm capture p95 >= 10ms)',
};
writeFileSync(join(SCRIPT_DIR, 'results-5000.json'), `${JSON.stringify(results, null, 2)}\n`, 'utf8');
console.log(`verdict: ${results.verdict}`);
console.log(`results written to ${join(SCRIPT_DIR, 'results-5000.json')}`);
