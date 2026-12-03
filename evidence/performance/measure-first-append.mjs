/**
 * P035-T012-FIX-01b first-append measurement (read-only wrt product code).
 *
 * Measures, with FIXED deterministic inputs, against the built output
 * in `dist/` (run `npm run build` first): for a store pre-seeded with
 * N = 2000 / 5000 / 10000 events (valid `events.jsonl` + a valid
 * `index.json` written by the product's own `rebuildIndex`), create a
 * FRESH `JsonlStore` instance and time its FIRST `appendEvent` — the
 * Codex hook path, where every invocation is a new process that
 * appends exactly once and exits.
 *
 * The timed region is ONLY the fresh-instance `appendEvent` call (the
 * event itself is built beforehand with `codexHookToEvent`, as in the
 * canonical script). Each scale takes 5 samples on 5 independently
 * seeded stores (one fresh instance per sample, so every sample pays
 * exactly one seed). Percentiles use the nearest-rank method (index
 * ceil(p/100 * N) - 1 on the sorted samples), same as
 * `measure-performance.mjs`; with 5 samples p95 is the max.
 *
 * Seeding is deterministic: event lines are written directly with
 * fixed fields and sequences 1..N, then `rebuildIndex` (the product's
 * own full-scan function) writes the true `index.json`. No network is
 * used. Temporary stores live under os.tmpdir() and are removed
 * afterwards. Results are printed to stdout and written to
 * `first-append-results.json` next to this script.
 *
 * Threshold under test (PROJECT_BOOK §9.2, unchanged): first-append
 * p95 < 10 ms at every scale, in particular at 10,000 events.
 * (T012-FIX-01 coordinator measurement for the pre-fix code: fresh
 * instance first append, median of 5 — 8.13 ms at 2,000 events,
 * 17.18 ms at 5,000, 35.40 ms at 10,000 — linear in store size,
 * because the seed was a full scan.)
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import os from 'node:os';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const DIST = join(REPO_ROOT, 'dist');

const { codexHookToEvent } = await import(join(DIST, 'adapters', 'codex.js'));
const { JsonlStore, rebuildIndex } = await import(join(DIST, 'store', 'jsonl.js'));
const { EVENT_SCHEMA } = await import(join(DIST, 'core', 'types.js'));

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function round3(v) {
  return Math.round(v * 1000) / 1000;
}

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.reduce((s, v) => s + v, 0) / samples.length;
  return {
    n: samples.length,
    samples_ms: samples.map(round3),
    mean_ms: round3(mean),
    p50_ms: round3(percentile(sorted, 50)),
    p95_ms: round3(percentile(sorted, 95)),
    max_ms: round3(sorted[sorted.length - 1]),
    min_ms: round3(sorted[0]),
  };
}

/** One deterministic seed event line: sequence i + 1, fixed everything else. */
function seedEventLine(i) {
  return JSON.stringify({
    schema: EVENT_SCHEMA,
    event_id: `evt_seed_${String(i + 1).padStart(5, '0')}`,
    timestamp: '2026-11-30T00:00:00.000Z',
    adapter: 'codex',
    workspace_id: 'workspace_01',
    session_id: 'session_perf',
    session_quality: 'exact',
    tool_call_id: `tool_seed_${i + 1}`,
    execution_id: 'exec_01',
    os_pid: null,
    cwd: '/work/monorepo',
    cwd_key: '/work/monorepo',
    cwd_status: 'resolved',
    repo_root: '/work/monorepo',
    repo_root_status: 'found',
    command_kind: 'PATH_PROBE',
    command_family: 'pwd',
    exit_code: 0,
    duration_ms: 4,
    sequence: i + 1,
  });
}

/**
 * Seed a fresh store directory with exactly `count` events and a valid
 * product-written `index.json`. Returns the directory path.
 */
async function seedStore(count) {
  const dir = mkdtempSync(join(tmpdir(), 'runscope-perf-first-append-'));
  const lines = [];
  for (let i = 0; i < count; i += 1) lines.push(seedEventLine(i));
  writeFileSync(join(dir, 'events.jsonl'), `${lines.join('\n')}\n`, 'utf8');
  const index = await rebuildIndex(dir);
  if (index.events !== count || index.lastSequence !== count) {
    throw new Error(`seed mismatch: expected ${count} events, got ${JSON.stringify(index)}`);
  }
  return dir;
}

/** Build (untimed) the event the fresh instance will append. */
function makeAppendEvent(i) {
  const result = codexHookToEvent(
    {
      hook_event_name: 'PreToolUse',
      session_id: 'session_perf_first_append',
      tool_use_id: `tool_first_append_${i}`,
      cwd: REPO_ROOT,
      tool_name: 'Bash',
      tool_input: { command: 'pwd' },
    },
    { now: () => new Date(Date.parse('2026-11-30T00:00:00.000Z') + i) },
  );
  if (result.kind !== 'event') throw new Error(`append event build failed: ${result.reason}`);
  return result.event;
}

async function measureScale(count) {
  const samples = [];
  for (let rep = 0; rep < 5; rep += 1) {
    const dir = await seedStore(count);
    try {
      const event = makeAppendEvent(count + rep); // built BEFORE timing
      const store = new JsonlStore(dir); // fresh instance: cold indexCache
      const t0 = performance.now();
      const stored = await store.appendEvent(event);
      samples.push(performance.now() - t0);
      // Verification, outside the timed region: the sequence continued
      // from the seeded index (count + 1), and the on-disk index now
      // counts the new event.
      if (stored.sequence !== count + 1) {
        throw new Error(`rep ${rep} at ${count}: expected sequence ${count + 1}, got ${stored.sequence}`);
      }
      const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
      if (index.events !== count + 1 || index.lastSequence !== count + 1) {
        throw new Error(`rep ${rep} at ${count}: index after append is ${JSON.stringify(index)}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  const stats = summarize(samples);
  return { events_preseeded: count, ...stats, threshold_p95_ms: 10, pass: stats.p95_ms < 10 };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
// Untimed warm-up (cold module / filesystem effects must not land in
// sample 1): one throwaway 100-event store + one fresh-instance append.
{
  const dir = await seedStore(100);
  try {
    const warm = new JsonlStore(dir);
    await warm.appendEvent(makeAppendEvent(0));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const scales = [];
for (const count of [2000, 5000, 10000]) {
  const stats = await measureScale(count);
  scales.push(stats);
  console.log(
    `first append, fresh instance, ${count} events pre-seeded (5 samples):`,
    JSON.stringify(stats),
  );
}

const worst = scales.find((s) => s.events_preseeded === 10000);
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
  method:
    'fresh JsonlStore instance per sample; timed region is one appendEvent only (event pre-built); ' +
    'stores seeded deterministically (direct JSONL write + product rebuildIndex); 5 samples per scale; ' +
    'percentiles nearest-rank (p95 of 5 = max); threshold first-append p95 < 10 ms',
  pre_fix_coordinator_medians_ms: { 2000: 8.13, 5000: 17.18, 10000: 35.4 },
  scales,
  thresholds: { first_append_p95_ms_lt: 10 },
  verdict:
    worst !== undefined && worst.pass
      ? 'PASS (first-append p95 < 10ms at 10000 events)'
      : 'FAIL (first-append p95 >= 10ms at 10000 events)',
};
writeFileSync(join(SCRIPT_DIR, 'first-append-results.json'), `${JSON.stringify(results, null, 2)}\n`, 'utf8');
console.log(`verdict: ${results.verdict}`);
console.log(`results written to ${join(SCRIPT_DIR, 'first-append-results.json')}`);
