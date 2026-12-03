/**
 * P035-T012 diagnostic decomposition of the warm-capture cost.
 *
 * Read-only wrt product code. Splits the (a) measurement from
 * measure-performance.mjs into its two components, using the same fixed
 * inputs and the same built `dist/` output:
 *   (a1) `codexHookToEvent` (Pre) alone, N=2000 after 200 warmup;
 *   (a2) `JsonlStore.appendEvent` alone (pre-built events), N=2000 after
 *       200 warmup, with per-iteration samples bucketed by store size
 *       (first 500 vs last 500) to show any growth with file size.
 * Also re-runs the combined (a) measurement once, for run-to-run
 * stability evidence. No network. Temp stores under os.tmpdir().
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const DIST = join(REPO_ROOT, 'dist');

const { codexHookToEvent } = await import(join(DIST, 'adapters', 'codex.js'));
const { JsonlStore } = await import(join(DIST, 'store', 'jsonl.js'));

function percentile(sorted, p) {
  const idx = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}
function round3(v) { return Math.round(v * 1000) / 1000; }
function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    n: samples.length,
    mean_ms: round3(samples.reduce((s, v) => s + v, 0) / samples.length),
    p50_ms: round3(percentile(sorted, 50)),
    p95_ms: round3(percentile(sorted, 95)),
    p99_ms: round3(percentile(sorted, 99)),
    max_ms: round3(sorted[sorted.length - 1]),
    min_ms: round3(sorted[0]),
  };
}

const baseMs = Date.parse('2026-11-30T00:00:00.000Z');
const makePayload = (i) => ({
  hook_event_name: 'PreToolUse',
  session_id: 'session_perf',
  tool_use_id: `tool_perf_${i}`,
  cwd: REPO_ROOT,
  tool_name: 'Bash',
  tool_input: { command: 'pwd' },
});

// (a1) hook conversion alone
const hookSamples = [];
for (let i = 0; i < 200; i += 1) codexHookToEvent(makePayload(i), { now: () => new Date(baseMs + i) });
for (let i = 0; i < 2000; i += 1) {
  const t0 = performance.now();
  const r = codexHookToEvent(makePayload(200 + i), { now: () => new Date(baseMs + 200 + i) });
  if (r.kind !== 'event') throw new Error(r.reason);
  hookSamples.push(performance.now() - t0);
}
const hookStats = summarize(hookSamples);
console.log('(a1) codexHookToEvent alone:', JSON.stringify(hookStats));

// (a2) store append alone, pre-built events
const storeDir = mkdtempSync(join(tmpdir(), 'runscope-perf-append-'));
const store = new JsonlStore(storeDir);
await store.init();
const prebuilt = [];
for (let i = 0; i < 2200; i += 1) {
  const r = codexHookToEvent(makePayload(i), { now: () => new Date(baseMs + i) });
  if (r.kind !== 'event') throw new Error(r.reason);
  prebuilt.push(r.event);
}
for (let i = 0; i < 200; i += 1) await store.appendEvent(prebuilt[i]);
const appendSamples = [];
for (let i = 0; i < 2000; i += 1) {
  const t0 = performance.now();
  await store.appendEvent(prebuilt[200 + i]);
  appendSamples.push(performance.now() - t0);
}
const appendStats = summarize(appendSamples);
const first500 = summarize(appendSamples.slice(0, 500));
const last500 = summarize(appendSamples.slice(1500));
console.log('(a2) store appendEvent alone:', JSON.stringify(appendStats));
console.log('(a2) first 500 appends:', JSON.stringify(first500));
console.log('(a2) last 500 appends:', JSON.stringify(last500));
rmSync(storeDir, { recursive: true, force: true });

// Combined re-run (same as measure-performance.mjs (a)) for stability
const storeDir2 = mkdtempSync(join(tmpdir(), 'runscope-perf-combined-'));
const store2 = new JsonlStore(storeDir2);
await store2.init();
for (let i = 0; i < 200; i += 1) {
  const r = codexHookToEvent(makePayload(i), { now: () => new Date(baseMs + i) });
  await store2.appendEvent(r.event);
}
const combinedSamples = [];
for (let i = 0; i < 2000; i += 1) {
  const t0 = performance.now();
  const r = codexHookToEvent(makePayload(200 + i), { now: () => new Date(baseMs + 200 + i) });
  await store2.appendEvent(r.event);
  combinedSamples.push(performance.now() - t0);
}
const combinedStats = summarize(combinedSamples);
console.log('(a) combined re-run:', JSON.stringify(combinedStats));
rmSync(storeDir2, { recursive: true, force: true });

const out = {
  generated_at_utc: new Date().toISOString(),
  node_version: process.version,
  hook_only: hookStats,
  append_only: appendStats,
  append_first_500: first500,
  append_last_500: last500,
  combined_rerun: combinedStats,
  threshold_p95_ms: 10,
};
writeFileSync(join(SCRIPT_DIR, 'decomposition.json'), `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(`decomposition written to ${join(SCRIPT_DIR, 'decomposition.json')}`);
