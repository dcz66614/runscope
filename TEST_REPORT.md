# P035 RunScope — T012 Test Report: End-to-End Regression, Performance & Offline

- **TASK_ID:** P035-T012
- **BASE_COMMIT:** `8ff46f2b3638a08c480470b518f5c6b2560115d7` ("P035-T011: static offline HTML trajectory report")
- **BRANCH:** `t012-regression` (all outputs committed here; NOT merged to main)
- **DATE (UTC):** 2026-11-30 02:53–03:00
- **STATUS: FAIL** — one core threshold failed (warm capture p95, see §3). All other gates pass.
- **SPEC:** `PROJECT_BOOK.md` v1.0.0 (§3.5 rules, §7 privacy, §9 acceptance); `IMPLEMENTATION_PLAN.md` §5 T012 card.
- **NOTE ON TEST COMMAND:** the plan writes `npm test -- --run`; this repo uses `node:test`, so the full suite is `npm test` (see §1). No `--run` flag exists for `node --test`.

## Threshold checklist (verbatim numbers, each traceable to a log)

| Gate | Threshold | Measured | Verdict |
|---|---|---|---|
| Full regression (`npm ci`, typecheck, `npm test`, build, doctor, timeline) | all exit 0 | all exit 0 (see §1) | PASS |
| Confusion matrix, 40 traces | abnormal ≥ 19/20, normal FP 0/20 | **abnormal 20/20, normal 0/20**, missed=NONE, false-positives=NONE | PASS |
| Warm capture p95 | < 10 ms | **run 1: 11.304 ms (FAIL)**; re-run: 8.417 ms; append-only last-500 p95 13.345 ms | **FAIL** |
| Offline smoke | doctor + timeline + report with no network; 0 remote resources in HTML | all exit 0 in `unshare -n`; 0 remote URLs in HTML | PASS |
| Privacy scan | forbidden JSON keys 0; `export --redact` home prefix 0 | 0 / 0 (verified non-vacuously, §5) | PASS |
| Adapter regression | Codex 19, OpenCode 14, all pass | Codex 19/19, OpenCode 14/14 | PASS |

## Environment

| Item | Value (from `evidence/test-logs/t012-environment.log`) |
|---|---|
| OS | `Linux htch-runtime 7.0.0-44-generic #1 SMP PREEMPT_DYNAMIC Fri Nov 6 01:23:31 UTC 2026 x86_64 x86_64 x86_64 GNU/Linux` |
| Node / npm / git | `v24.22.1` / `10.9.4` / `git version 2.43.0` |
| Platform | `linux x64` |
| Memory at start | Mem total 7934 MB, free 161 MB, available 1950 MB; Swap 1023 MB, used 408 MB |
| Load at start | `load average: 1.97, 1.59, 1.60`, uptime 2:05 |
| Machine during perf runs | load ~1.6–2.1 on 1.5 shared CPUs; memory pressure present (see §3 caveat — context only, not an excuse for the verdict) |

## 1. Full regression

All commands run from the repo root on branch `t012-regression` at `BASE_COMMIT`. Logs are on disk in `evidence/test-logs/` (gitignored `*.log`, not committed — see note at end of this section).

| # | Exact command | Exit | Duration | Log |
|---|---|---|---|---|
| 1 | `npm ci` | 0 | 0.87 s (npm: "added 3 packages in 719ms") | `evidence/test-logs/t012-npm-ci.log` |
| 2 | `npm run typecheck` | 0 | 3.53 s | `evidence/test-logs/t012-typecheck.log` |
| 3 | `npm test` | 0 | 16.87 s | `evidence/test-logs/t012-npm-test.log` |
| 4 | `npm run build` | 0 | 3.18 s | `evidence/test-logs/t012-build.log` |
| 5 | `node dist/cli.js doctor` | 0 | 0.18 s | `evidence/test-logs/t012-doctor.log` |
| 6 | `node dist/cli.js timeline --last 30` | 0 | 0.11 s | `evidence/test-logs/t012-timeline.log` |

Commands 5–6 ran with `RUNSCOPE_STORE_DIR=/tmp/t012-store`, a store seeded with all 40 traces' events (140 events; seed script `/tmp/t012-seed.mjs`, scratch, not committed). Doctor output: all 5 checks OK (Node v24.22.1, store writable, git 2.43.0, adapter files exist, permissions). Timeline output head: `RunScope timeline — 30 event(s) · 19 session(s) · 0 finding(s)` — see observation O-1 in §7 (timeline reads stored findings; the same 140 events yield 10 findings when `report` runs the analyzer).

**`npm test` full-suite result (verbatim from `t012-npm-test.log`):** `ℹ tests 410 / ℹ pass 410 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0 / duration_ms 16568.282415`.

Note: `evidence/test-logs/*.log` is gitignored (`*.log` in `.gitignore`), so logs live on disk only and are NOT in the result commit. Log paths are listed in this report and in the handoff receipt.

## 2. 40-trace confusion matrix

Command: `node --test "tests/oracle/*.test.ts" "tests/integration/trace-suite.test.ts"` — exit 0, 0.66 s, 91 tests pass / 0 fail (`evidence/test-logs/t012-oracle-tracesuite.log`).

Verbatim confusion-matrix line from that log:

```text
T007 confusion matrix: abnormal 20/20 hit, normal 0/20 false positives, missed=[NONE], false-positives=[NONE]
```

| Class | Hit / FP | Threshold | Verdict |
|---|---|---|---|
| Abnormal (20) | **20/20 hit** | ≥ 19/20 | PASS |
| Normal (20) | **0/20 false positives** | 0/20 | PASS |
| Missed groups | none | — | — |
| False-positive traces | none | — | — |

Production analyzer and independent oracle agree on all 40 traces (asserted per trace in `trace-suite.test.ts`).

## 3. Performance

Measurement script: `evidence/performance/measure-performance.mjs` (committed; fixed deterministic inputs, imports built `dist/`, no network). Full output: `evidence/performance/results.json`. Run log: `evidence/test-logs/t012-performance.log` (exit 0, 11.99 s).

### 3a. Warm capture — THRESHOLD FAILED

Definition: `codexHookToEvent` (PreToolUse, fixed payload, cwd = repo root, command `pwd`) + `JsonlStore.appendEvent`, 200 warmup iterations discarded, then N=2000 measured iterations.

| Run | n | mean | p50 | **p95** | p99 | max | Threshold 10 ms |
|---|---|---|---|---|---|---|---|
| **Canonical run 1** | 2000 | 5.557 ms | 5.156 ms | **11.304 ms** | 16.764 ms | 30.955 ms | **FAIL** |
| Re-run (combined, in decomposition script) | 2000 | 4.811 ms | 4.769 ms | 8.417 ms | 13.282 ms | 21.332 ms | pass |

The re-run passing does NOT overturn run 1: the result is marginal and run-to-run variable on this loaded VM, and the decomposition below shows a systematic, size-dependent exceedance. Per the task card ("p95 ≥ 10 ms 即门槛失败，写 FAIL; 不许改期望凑数"), the gate is FAIL.

### 3b. Decomposition (diagnosis only — no product code touched)

Script: `evidence/performance/decompose-capture.mjs`; results: `evidence/performance/decomposition.json`; log: `evidence/test-logs/t012-performance-decompose.log` (exit 0, 20.75 s).

| Component (N=2000) | mean | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| (a1) `codexHookToEvent` alone | 0.030 ms | 0.026 ms | 0.043 ms | 0.084 ms | 0.435 ms |
| (a2) `JsonlStore.appendEvent` alone | 5.209 ms | 4.975 ms | 9.795 ms | 17.852 ms | 37.312 ms |
| (a2) first 500 appends | 2.488 ms | 2.168 ms | 4.850 ms | 7.999 ms | 37.312 ms |
| (a2) **last 500 appends** | 7.525 ms | 6.882 ms | **13.345 ms** | 20.204 ms | 21.850 ms |

Interpretation (evidence, not speculation): the hook conversion itself costs ~0.03 ms; essentially all warm-capture time is the store append, and append cost **grows with store size** (mean 2.49 ms for the first 500 appends → 7.53 ms for the last 500; p95 4.85 ms → 13.35 ms). Mechanism, read from `src/store/jsonl.ts` (not modified): every `appendEvent` calls `rebuildIndex()`, which re-reads the whole `events.jsonl` + `findings.jsonl` and atomically rewrites `index.json` — O(store size) work per append. So the 10 ms threshold is met on a small store and exceeded once the store holds roughly ~1,700+ events (last-500 bucket starts at ~1,700 events). Machine load/memory pressure (load ~2, ~160 MB free) contributes tail latency but does not explain the systematic growth with store size.

**Fix card (NOT fixed here — business source is frozen for T012): P035-T012-FIX-01** — warm capture p95 exceeds 10 ms as the store grows; candidate fix is an incremental index update in `JsonlStore.appendEvent` instead of a full `rebuildIndex()` rescan per append. To be dispatched as a separate fix task; T012 does not lower the threshold or patch the code.

### 3c. Analyzer on the 40 traces

| Measurement | Result |
|---|---|
| Per-trace `analyzeEvents` (40 traces, one call each) | n=40, mean 0.080 ms, p50 0.025 ms, p95 0.257 ms, p99/max 0.991 ms |
| Batch: all 40 traces, 140 events, one call | 1.575 ms, 10 findings (batch run; per-trace findings total also 10), 140 transitions |
| Total events across 40 traces | 140 |

No threshold is set for analyzer time in the plan; recorded for the record.

### 3d. CLI `timeline --last 30` end-to-end

Store seeded with all 40 traces' events (140 events), 3 runs: **123.589 ms / 116.430 ms / 106.878 ms; median 116.43 ms**; last run stdout 93 lines. No threshold is set for CLI wall time in the plan; recorded for the record. (The 0.11 s in §1 is the same command on the same seeded store; the 106–124 ms range here includes process spawn in both cases — consistent.)

Machine state during perf runs (from `results.json`): 6 CPUs (shared cell), total mem 7934 MB, free ~449 MB at decompose time, loadavg ~2.07/1.68/1.63, uptime ~2:07.

## 4. Offline smoke — PASS

### 4a. Static network-call scan of `src/` — 0 calls

Commands and results (log `evidence/test-logs/t012-network-grep.log`):

```text
$ grep -rnE 'fetch\(|http\.get|https\.get|net\.connect|dns\.|http\.request|https\.request|WebSocket|XMLHttpRequest' src/
NO MATCHES
$ grep -rnE "from 'node:(http|https|net|dns)'|require\('(http|https|net|dns)'\)" src/
NO MATCHES
$ grep -rnE 'socket|createConnection|request\(' src/
NO MATCHES
$ grep -rniE 'http' src/
src/adapters/opencode.ts:15: * WIRE FORMAT (OpenCode docs, `https://opencode.ai/docs/build/plugins/server`,
```

The single `https://` occurrence is a documentation URL inside a code comment, not a network call. Imported `node:` modules across `src/`: `child_process` (1), `crypto` (4), `fs` (6), `os` (3), `path` (3), `readline` (1), `url` (2), `util` (1) — no `http`/`https`/`net`/`dns`.

### 4b. No-network execution — PASS (real network namespace used)

`unshare -n` is available on this VM, so the namespace variant was used (no need for the `env -i`-only fallback). Inside the namespace the only interface is `lo` in state DOWN — no external connectivity. Full log: `evidence/test-logs/t012-offline-netns.log`.

| Command inside `unshare -n` (minimal env `PATH/HOME/RUNSCOPE_STORE_DIR`) | Exit |
|---|---|
| `node dist/cli.js doctor` ("doctor: all checks passed") | 0 |
| `node dist/cli.js timeline --last 30` (30 events, 19 sessions) | 0 |
| `node dist/cli.js report --out /tmp/t012-report-offline.html` (140 events, 38 sessions, 10 findings) | 0 |

(The `ping 8.8.8.8` probe in the same namespace fails with `Operation not permitted` — raw sockets are not permitted in this environment — so it is not used as evidence; the namespace interface list itself is the evidence.)

### 4c. HTML report remote-resource scan — 0

Report generated by the `report` command above (`/tmp/t012-report.html`, 38,191 bytes; offline copy `/tmp/t012-report-offline.html`, same size). Log: `evidence/test-logs/t012-html-scan.log`.

- `grep -oiE 'https?://...'` → NO REMOTE URLs.
- `grep -cE 'src="http|href="http|<link|<script src|@import|url\(http'` → 0.
- No `src`/`href` attributes at all in the file.
- `diff` online vs offline report: exactly **one line differs** — the footer generation timestamp (`Generated by RunScope at 2026-11-30T02:56:48.206Z` vs `...02:57:14.061Z`); all other content is byte-identical. The footer itself states: "Static single-file report: no network requests, no external styles, no scripts."

## 5. Privacy re-check — PASS

Forbidden JSON keys scanned: `command_text` / `stdout` / `stderr` / `env` / `prompt` / `transcript` (as `"field":` key form). Log: `evidence/test-logs/t012-privacy-scan.log`.

| Scan | Command (short form) | Result |
|---|---|---|
| Fixed fixtures + samples | `grep -rnE '"(command_text\|stdout\|stderr\|env\|prompt\|transcript)"\s*:' fixtures/ tests/fixtures/` | **0 matches** |
| Sample files (extra) | same pattern on `evidence/report-sample.html`, `tests/fixtures/report/events.json` | **0 matches** |
| Seeded store `events.jsonl` (140 events) | same pattern on `/tmp/t012-store/events.jsonl` | **0 matches** |
| Redacted export (140 events, `export --redact`, exit 0, 0.11 s; log `t012-export-redact.log`) | same pattern on `/tmp/t012-export-redacted.jsonl` | **0 matches** |
| Redacted export, home-prefix occurrences | `grep -c "$HOME"` (`HOME=/home/hatch`) | **0 occurrences** |

Non-vacuous check (the fixture cwds are synthetic `/work/...` and never contain the home prefix, so the 0 above would be vacuous on its own): a dedicated event with cwd `/home/hatch/secret-project` was appended to a scratch store and exported with `--redact` (log `evidence/test-logs/t012-home-redact.log`). Result: `cwd` and `repo_root` both became `~/secret-project`, home-prefix occurrences in the export = 0, `eventsExported: 1, skippedForbidden: 0`. The `--redact` path replacement works as specified.

## 6. Adapter regression — PASS (unit level); live-hook NOT verified

From the full `npm test` run (§1), re-run per file for exact counts:

| Adapter | File | Tests | Pass | Fail | Log |
|---|---|---|---|---|---|
| Codex | `tests/unit/codex-adapter.test.ts` | 19 | 19 | 0 | `evidence/test-logs/t012-codex-adapter.log` (exit 0, 1.11 s) |
| OpenCode | `tests/unit/opencode-adapter.test.ts` | 14 | 14 | 0 | `evidence/test-logs/t012-opencode-adapter.log` (exit 0, 0.38 s) |

**Live-hook status — NOT verified, stated as-is (not claimed as verified):**

- Codex: **LIVE_CHECK: FAILED** (T008, 2026-11-30 01:42–01:46 UTC, `evidence/adapters/codex-live-check.md`): this VM's Codex CLI 0.164.0-alpha.9 lacks `codex-code-mode-host`; 3 `codex exec` runs / 9 synthetic shell calls all failed at host spawn; **0 hook events observed**. Adapter correctness rests on the documented wire format + synthetic schema validation + the 19 unit tests above.
- OpenCode: **LIVE_CHECK: FAILED** (T009, 2026-11-30 02:04–02:31 UTC, `evidence/adapters/opencode-live-check.md`): `opencode run` hung 240 s at the model call (exit 124) and the probe plugin was never imported by the server in 4 `serve` probes; **0 hook events observed**. Adapter correctness rests on the documented `ShellCreateBefore` wire format + synthetic validation + the 14 unit tests above.
- T012 did not re-run any `codex exec` / `opencode run` live probe (per task card: conclusions already exist; re-running would burn tokens / hang). Live re-test remains a T013 item, on a machine with a working Codex host and a reachable OpenCode model + plugin loading.
- Windows: **WINDOWS_NOT_TESTED** (all T012 runs on the Linux VM above).

## 7. Observations (not threshold failures)

- **O-1 — `timeline` shows 0 findings on an events-only store.** `timeline --last 30` on the seeded store reports `0 finding(s)`, while `report` on the same store computes 10 findings from the same 140 events (5 `CD_NOT_PERSISTED` + 5 `PATH_PROBE_LOOP`, matching the 10 abnormal traces that carry session-level findings; repo-switch/anchor-return traces carry transitions, not findings). Timeline reads stored `findings.jsonl` (empty unless findings were appended); report runs the analyzer live. Worth a T013 review note: whether `timeline` should also compute findings from events. Not counted as a failure — no plan threshold covers it, and the finding counts themselves are verified in §2.
- **O-2 — Post `exit_code` / `duration_ms` are not persisted.** Per the `src/adapters/codex.ts` header (pre-existing, frozen store is append-only with no update-by-`tool_call_id`): a Post event creates nothing and its exit code/duration are dropped. Recorded here only; already documented by T008-FIX as a known limitation.
- **O-3 — Cold-path repo-root discovery was not separately timed.** The plan's §9.2 mentions a cold-path p95 < 100 ms target, but the T012 card's completion definition only sets the warm-capture threshold; cold-path timing is left for T013/follow-up. Not claimed as measured.

## KNOWN_LIMITATIONS

1. **Warm capture p95 exceeds 10 ms as the store grows (FAIL — fix card P035-T012-FIX-01).** Canonical run p95 11.304 ms; append-only p95 grows 4.85 ms (first 500 appends) → 13.35 ms (last 500). Root cause identified (per-append full `rebuildIndex()` rescan); fix is a separate task, not done here.
2. **Live-hook paths of both adapters are unverified** (Codex + OpenCode live checks FAILED in T008/T009 with 0 hook events observed; see §6). Unit/synthetic evidence only.
3. **Windows not tested** (WINDOWS_NOT_TESTED).
4. **Cold-path repo-root discovery p95 not measured** (see O-3).
5. **Timeline shows stored findings only** (see O-1); findings are verified via analyzer/oracle/report, not via timeline rendering.
6. Performance numbers are VM-specific (shared 1.5-CPU cell, memory pressure, load ~2); the size-dependent growth in §3b is the robust finding, the absolute p95 varies run to run (8.4 ms vs 11.3 ms across two identical runs).

## Files changed / not touched

- **Changed (this branch only):**
  - `TEST_REPORT.md` (this file)
  - `evidence/performance/measure-performance.mjs` (measurement script)
  - `evidence/performance/decompose-capture.mjs` (decomposition script)
  - `evidence/performance/results.json` (canonical perf results)
  - `evidence/performance/decomposition.json` (decomposition results)
- **Logs (disk only, gitignored, not committed):** `evidence/test-logs/t012-*.log` (19 files: environment, npm-ci, typecheck, npm-test, build, doctor, timeline, report, oracle-tracesuite, codex-adapter, opencode-adapter, performance, performance-decompose, network-grep, html-scan, offline-netns, export-redact, privacy-scan, home-redact). Scratch stores/reports in `/tmp` (`/tmp/t012-store`, `/tmp/t012-report*.html`, `/tmp/t012-export-redacted.jsonl`, `/tmp/t012-home-*`) are not committed.
- **Not touched:** `src/`, `fixtures/`, `tests/`, `integrations/`, `package.json`, `package-lock.json`, `tsconfig*.json`, and all other files (verified: `git status` shows only `evidence/performance/` untracked before this report was written; no business source modified).

## Handoff

- **Next task:** P035-T013 (independent code review) + fix card **P035-T012-FIX-01** (warm-capture p95: replace per-append full `rebuildIndex()` rescan with an incremental index update in `JsonlStore.appendEvent`; re-measure with `evidence/performance/measure-performance.mjs` at store sizes ≥ 2,000 events; do not lower the 10 ms threshold). Per the T012 fail-closed rule, the performance gate returns to the corresponding task; the coordinator decides ordering vs T013.
- **Required context:** this report + `evidence/performance/` scripts/results + `evidence/test-logs/t012-performance*.log`; BASE_COMMIT `8ff46f2b3638a08c480470b518f5c6b2560115d7`; branch `t012-regression`.

---

## Appendix A — FIX-01 re-measurement (P035-T012-FIX-01)

> **Scope note:** everything above this appendix is the original T012 record, preserved verbatim — its §3 numbers, its FAIL verdict on the warm-capture gate, and its handoff are untouched. This appendix only records the FIX-01 repair and its re-measurement. The T012 FAIL is not rewritten; the performance gate is re-measured here and **passes** (see A.3).

- **TASK_ID:** P035-T012-FIX-01
- **BASE_COMMIT:** `ee5e85faf52bb82f7d83c103295ebf3bf7e53d16` ("P035-T012: end-to-end regression, performance and offline tests (STATUS: FAIL — warm capture p95)")
- **BRANCH:** `t012-fix-01` (all outputs committed here; NOT merged to main)
- **DATE (UTC):** 2026-11-30 03:05–03:07
- **THRESHOLD:** warm capture p95 < 10 ms — **unchanged, not lowered**. Canonical measurement script `evidence/performance/measure-performance.mjs` untouched (verified: `git diff` shows no change to it).

### A.1 Fix (only `src/store/jsonl.ts` index-update path + store tests)

Root cause (T012 §3b, confirmed): every `appendEvent` called full `rebuildIndex()` — re-read all of `events.jsonl` + `findings.jsonl` and atomically rewrote `index.json`, O(store size) per append.

Change (`src/store/jsonl.ts`, `JsonlStore` only; `rebuildIndex()` kept, export and semantics unchanged — still the authoritative full rebuild for `init()`, first-use seeding, and corrupt-cache recovery):

- Each store instance seeds an in-memory `indexCache` (+ `lastSequence`) **once** — via one full `rebuildIndex()` scan on `init()` or on its first append (`ensureIndexLoaded()`). That scan never trusts a possibly stale on-disk cache; it derives true counts from the files.
- Every later append in that instance does an O(1) incremental update (`writeIndexIncremental()`): atomically rewrite the small `index.json` with counts + 1 and the new `lastSequence`. No JSONL re-read. All inside the existing `enqueue` serialization; no new concurrency model, single-writer assumption unchanged.
- A failed index write never loses an appended record (same guarantee as before) and invalidates the in-memory cache, so the next append re-derives true counts from a full scan instead of building on a stale base.
- `appendFinding` got the identical incremental treatment (same defect, same index path). `deleteAll()` also resets the cache.
- New tests (`tests/unit/store.test.ts`, 8 added): incremental index equals a freshly computed full `rebuildIndex()` field-by-field (events / findings / lastSequence / version; `updatedAt` excluded as wall-clock) after 25 events + 7 findings; fresh instance without `init()` on a pre-seeded store; missing/corrupt on-disk index; 50 concurrent appends; deleteAll + re-append; hand-appended corrupt lines; findings-only appends; `init()` seeding. `readEvents`/`readFindings` round-trip asserted alongside.

### A.2 Acceptance commands (all exit 0; logs on disk, gitignored `*.log`)

| # | Exact command | Exit | Log |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | `evidence/test-logs/t012fix01-typecheck.log` |
| 2 | `node --test tests/unit/store.test.ts` | 0 | `evidence/test-logs/t012fix01-store-test.log` (30 pass / 0 fail: 22 existing + 8 new) |
| 3 | `npm test` | 0 | `evidence/test-logs/t012fix01-npm-test.log` (**418 pass / 0 fail**, was 410) |
| 4 | `npm run build` | 0 | `evidence/test-logs/t012fix01-build.log` |
| 5 | `node dist/cli.js doctor` | 0 | `evidence/test-logs/t012fix01-doctor.log` ("doctor: all checks passed") |
| 6 | `node evidence/performance/measure-performance.mjs` (run 1) | 0 | `evidence/test-logs/t012fix01-performance-run1.log` |
| 7 | `node evidence/performance/measure-performance.mjs` (run 2) | 0 | `evidence/test-logs/t012fix01-performance-run2.log` |
| 8 | `node evidence/performance/measure-performance-5000.mjs` | 0 | `evidence/test-logs/t012fix01-performance-5000.log` |
| 9 | `node evidence/performance/decompose-capture.mjs` | 0 | `evidence/test-logs/t012fix01-performance-decompose.log` |

5000-scale method (task option 1): `evidence/performance/measure-performance-5000.mjs` is a copy of the canonical script; `diff` vs the canonical shows only the header note, N 2000 → 5000, the log label, and the output file `results-5000.json`. Same fixed inputs, warmup (200), percentile method, analyzer/CLI sections. Results in `evidence/performance/results-5000.json`.

Machine during re-measurement (from `results.json` / `results-5000.json`): 4 CPUs (shared cell), total mem 7934 MB, free ~1457–1525 MB, loadavg ~2.9–3.2 / 1.9 / 1.6 — comparable load to T012, so the improvement is not a quiet-machine artefact.

### A.3 Results — warm capture p95 < 10 ms: PASS

Canonical run, N=2000 after 200 warmup (definition unchanged from T012 §3a):

| Run | n | mean | p50 | **p95** | p99 | max | Threshold 10 ms |
|---|---|---|---|---|---|---|---|
| FIX-01 run 1 | 2000 | 0.595 ms | 0.453 ms | **1.420 ms** | 3.442 ms | 6.762 ms | **PASS** |
| FIX-01 run 2 | 2000 | 0.516 ms | 0.404 ms | **1.022 ms** | 2.635 ms | 12.544 ms | **PASS** |
| T012 canonical run 1 (before) | 2000 | 5.557 ms | 5.156 ms | **11.304 ms** | 16.764 ms | 30.955 ms | FAIL |

`evidence/performance/results.json` now holds run 2 (`generated_at_utc` 2026-11-30T03:06:16Z, verdict PASS); run 1's full JSON line is preserved in `evidence/test-logs/t012fix01-performance-run1.log`. Both runs pass with ~7–10× margin, not a borderline flip.

5000-scale run (N=5000 after 200 warmup, 5,200 events appended):

| Run | n | mean | p50 | **p95** | p99 | max | Threshold 10 ms |
|---|---|---|---|---|---|---|---|
| FIX-01 5000-scale | 5000 | 0.529 ms | 0.405 ms | **1.072 ms** | 2.957 ms | 26.470 ms | **PASS** |

The p95 at 5,200 events (1.072 ms) is the same as at 2,200 events (1.02–1.42 ms): p95 no longer grows with store size. (The 26.47 ms max is a single-sample tail on the loaded shared VM; the threshold metric is p95, and p99 is 2.957 ms.)

Decomposition re-run (`evidence/performance/decomposition.json`, T012 §3b method unchanged):

| Component (N=2000) | mean | p50 | **p95** | Before (T012) p95 |
|---|---|---|---|---|
| (a1) `codexHookToEvent` alone | 0.030 ms | 0.025 ms | 0.044 ms | 0.043 ms (unchanged — untouched code) |
| (a2) `JsonlStore.appendEvent` alone | 0.319 ms | 0.274 ms | **0.575 ms** | 9.795 ms |
| (a2) first 500 appends | 0.269 ms | 0.232 ms | **0.490 ms** | 4.850 ms |
| (a2) **last 500 appends** | 0.269 ms | 0.235 ms | **0.465 ms** | **13.345 ms** |
| (a) combined re-run | 0.465 ms | 0.422 ms | **0.801 ms** | 8.417 ms |

First-500 vs last-500 append p95: **0.490 ms vs 0.465 ms** (mean identical at 0.269 ms) — the systematic size-dependent growth is gone; T012 showed 4.85 ms → 13.35 ms (mean 2.49 → 7.53 ms).

Unchanged side measurements (same runs): analyzer per-trace p95 0.111–0.116 ms, batch 1.6–1.9 ms, 10 findings / 98 transitions; CLI timeline median 108–117 ms. No regression elsewhere in the suite (418/418).

### A.4 Verdict

**Performance gate (warm capture p95 < 10 ms): PASS after FIX-01** — canonical p95 1.420 ms and 1.022 ms on two runs, 1.072 ms at 5,000 scale, decomposition first/last-500 p95 flat at ~0.47–0.49 ms. The original T012 FAIL record above stands as the pre-fix measurement; this appendix is the re-measurement evidence for coordinator review / T013.

### A.5 Known limitations (FIX-01)

1. **Per-instance cache, single-writer assumption unchanged.** An instance that stays alive across an external rewrite of the JSONL files (prune, hand edit) would build its next incremental index on pre-rewrite counts. No production path does this — the CLI creates a fresh `JsonlStore` per invocation and `cmdPrune` never appends in the same process — and a fresh instance always re-derives from a full scan. Same scope as the pre-existing cached-`lastSequence` behaviour; cross-process sequence race (T004 known limitation) is untouched.
2. **First append of a fresh instance still does one full scan** (`rebuildIndex()`), O(pre-existing store size), once per instance lifetime. `init()` already paid that cost in the perf scripts, so measured iterations contain no scan. A hook process that appends exactly once per invocation pays one scan per invocation — same as the old code paid per append, strictly less.
3. **Single-sample max tails remain** (12.5 ms run 2, 26.5 ms at 5000 scale) on this loaded shared VM; p95/p99 are comfortably under threshold, but max is not bounded by this fix.
4. Windows not tested (WINDOWS_NOT_TESTED, as in T012); cold-path repo-root p95 still unmeasured (T012 O-3).

---

## Appendix B — FIX-01b re-measurement (P035-T012-FIX-01b)

> **Scope note:** everything above this appendix is the original T012 record plus the FIX-01 appendix, preserved verbatim (Appendix A untouched — this appendix is appended only). This appendix records the FIX-01b repair and its re-measurement. It **closes Appendix A §A.5 item 2** ("first append of a fresh instance still does one full scan"): that is no longer true — a fresh instance now seeds from the on-disk `index.json` in O(1) and scans only as a fallback. The T012 FAIL and the FIX-01 PASS above stand as their own measurements.

- **TASK_ID:** P035-T012-FIX-01b
- **BASE_COMMIT:** `c68dcbd3682e48b3a5ecdf6a04e26e49088a784f` ("P035-T012-FIX-01: incremental index update in JsonlStore")
- **BRANCH:** `t012-fix-01` (all outputs committed here; NOT merged to main)
- **DATE (UTC):** 2026-11-30 03:10–03:18
- **THRESHOLD:** first-append p95 < 10 ms at 10,000 events, and warm capture p95 < 10 ms — **unchanged, not lowered**. Canonical measurement script `evidence/performance/measure-performance.mjs` untouched (verified: `git status`/`git diff` show no change to it; only `results.json` was regenerated by re-running it).

### B.1 Fix (only the seed path in `src/store/jsonl.ts`, the prune index refresh in `src/store/retention.ts`, + store tests)

Residual gap (coordinator measurement, FIX-01): a fresh instance's first append still did one full `rebuildIndex()` scan — median of 5 fresh instances 8.13 ms at 2,000 events, 17.18 ms at 5,000, 35.40 ms at 10,000 (linear in store size). The Codex hook path (one `node dist/adapters/codex.js` process per hook call, one append per invocation) paid that scan on every call; the long-lived OpenCode plugin process was already O(1) after FIX-01.

Change:

- **Seed from the on-disk `index.json` (O(1)), scan only as fallback** (`src/store/jsonl.ts`): new `isValidStoreIndex()` — strict shape check (`version` exactly 1; `events` / `findings` / `lastSequence` all non-negative integers; `updatedAt` a string; anything else rejected) — and new `readIndexCacheFile()` (one small-file read, never throws for a missing/unparseable/invalid index, never scans the JSONL files). New private `seedIndexFromDiskOrScan()` is used by both `ensureIndexLoaded()` (first append) and `init()`: adopt the valid on-disk index as the seed (`lastSequence` becomes the sequence base), else fall back to the existing full `rebuildIndex()` scan, which also rewrites a correct `index.json`. `readIndex()` (`getIndex()`) now uses the same strict validator + fallback (previously it accepted fractional counts). Seeding stays inside the existing `enqueue` serialization; no new concurrency model, single-writer assumption unchanged.
- **`pruneStore` rebuilds the index after a pruning rewrite** (`src/store/retention.ts`): `pruneStore` previously rewrote `events.jsonl` without touching `index.json`. Under FIX-01 that was self-healing (every fresh instance re-scanned); under FIX-01b a stale index would be adopted as-is and its over-counted `events` would persist indefinitely. So `pruneStore` now calls `rebuildIndex(dir)` when `pruneEventsFile` reports `rewritten: true`, and leaves the index untouched when nothing was deleted (still true, no rebuild). `PruneStoreResult` is unchanged (same fields and values); only the on-disk index is refreshed. `pruneEventsFile` itself is untouched.
- **New tests** (`tests/unit/store.test.ts`, 6 added): (1) fresh instance seeds from a valid index without scanning — proven by moving `events.jsonl` away (fresh append gets sequence 4, not 1) and moving `findings.jsonl` away (findings count 1 + 1 = 2, not 0 + 1); (2) missing / unparseable / invalid index falls back to a full scan — 7 variants in sequence (deleted, non-JSON, missing fields, negative events, wrong version, fractional events, negative `lastSequence`), each time a fresh instance recovers with true sequence/counts and the fallback rewrites a valid index, no event lost (9 events at the end); (3) `isValidStoreIndex` / `readIndexCacheFile` direct unit checks (accept valid; reject wrong version, negative, fractional, missing `updatedAt`/`findings`, non-object); (4) `init()` also seeds from the on-disk index (events file moved away, `init()` still reports the true counts, next append continues from `lastSequence`); (5) prune rebuilds the index — after pruning 1 of 3 events the on-disk index reads `{events: 2, findings: 1, lastSequence: 3}`, a fresh instance appends sequence 4 with exact counts, and a no-op prune leaves the index byte-identical; (6) the documented single-writer boundary — a valid event hand-appended to the JSONL file with sequence 99 and no index update is NOT discovered by the seed (fresh append gets sequence 3); this locks the boundary in, it does not bless the external write.

### B.2 Acceptance commands (all exit 0; logs on disk, gitignored `*.log`)

| # | Exact command | Exit | Log |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | `evidence/test-logs/t012fix01b-typecheck.log` |
| 2 | `node --test tests/unit/store.test.ts` | 0 | `evidence/test-logs/t012fix01b-store-test.log` (36 pass / 0 fail: 30 existing + 6 new) |
| 3 | `npm test` | 0 | `evidence/test-logs/t012fix01b-npm-test.log` (**424 pass / 0 fail**, was 418) |
| 4 | `npm run build` | 0 | `evidence/test-logs/t012fix01b-build.log` |
| 5 | `node dist/cli.js doctor` | 0 | `evidence/test-logs/t012fix01b-doctor.log` ("doctor: all checks passed") |
| 6 | `node evidence/performance/measure-first-append.mjs` (run 1) | 0 | `evidence/test-logs/t012fix01b-performance-first-append-run1.log` |
| 7 | `node evidence/performance/measure-first-append.mjs` (run 2) | 0 | `evidence/test-logs/t012fix01b-performance-first-append-run2.log` (see B.3 tail note) |
| 8 | `node evidence/performance/measure-first-append.mjs` (run 3) | 0 | `evidence/test-logs/t012fix01b-performance-first-append-run3.log` |
| 9 | `node evidence/performance/measure-performance.mjs` (canonical re-run) | 0 | `evidence/test-logs/t012fix01b-performance-canonical.log` |

New measurement script `evidence/performance/measure-first-append.mjs` (fixed inputs, reproducible): for each scale 2,000 / 5,000 / 10,000 events, 5 independently seeded stores (deterministic JSONL write + the product's own `rebuildIndex` to write the true `index.json`); per sample one fresh `JsonlStore` instance, timed region is exactly one `appendEvent` (event pre-built with `codexHookToEvent` before timing); each sample verified outside the timed region (sequence = N + 1, on-disk index counts N + 1). Percentiles nearest-rank, same as the canonical script; with 5 samples p95 is the max. One untimed warm-up (100-event store + one fresh append) runs first so cold module/filesystem effects do not land in sample 1. Results in `evidence/performance/first-append-results.json` (run 3's file is committed; runs 1–2 preserved in their logs).

Machine during re-measurement (from `first-append-results.json` / `results.json`): 4 CPUs (shared cell), total mem 7934 MB, free ~1003–1157 MB, loadavg ~1.1–1.2 / 1.4–1.5 / 1.5–1.6 — comparable load to FIX-01, so the improvement is not a quiet-machine artefact.

### B.3 Results — first-append p95 < 10 ms at 10,000 events: PASS

Fresh-instance first append, 5 samples per scale (all 5 values listed; p95 = max of 5):

| Scale (events pre-seeded) | Run 1: 5 samples (ms) | Run 1 p50 / **p95** | Run 2: 5 samples (ms) | Run 2 p50 / **p95** | Run 3: 5 samples (ms) | Run 3 p50 / **p95** | Pre-fix coordinator median |
|---|---|---|---|---|---|---|---|
| 2,000 | 1.016, 1.582, 0.989, 0.816, 0.557 | 0.989 / **1.582** | 1.685, 1.180, 1.297, 1.508, 4.002 | 1.508 / **4.002** | 0.953, 0.903, 0.771, 0.797, 3.594 | 0.903 / **3.594** | 8.13 |
| 5,000 | 0.678, 0.548, 0.632, 0.893, 0.722 | 0.678 / **0.893** | 26.886, 1.116, 1.897, 1.322, 1.122 | 1.322 / **26.886** * | 0.572, 0.838, 0.672, 0.851, 0.886 | 0.838 / **0.886** | 17.18 |
| 10,000 | 1.069, 1.196, 0.949, 1.063, 0.754 | 1.063 / **1.196** | 0.837, 1.599, 1.281, 0.993, 2.405 | 1.281 / **2.405** | 0.611, 0.777, 1.042, 1.042, 1.119 | 1.042 / **1.119** | 35.40 |

\* **Run 2, 5,000 scale — single-sample tail, disclosed, not hidden:** one sample measured 26.886 ms while the other four in the same run were 1.1–1.9 ms and the 10,000-scale samples in the same run were all ≤ 2.405 ms. It is a scheduling/GC tail on the loaded shared VM (same class as FIX-01 Appendix A §A.5 item 3: single-sample max tails of 12.5 ms / 26.5 ms), not size-dependent growth — the 10,000 scale in that same run is 10× faster than the spiked sample, and runs 1 and 3 at 5,000 are 0.893 / 0.886 ms. With n = 5, p95 is the max, so one tail flips that scale's p95; the task's gate scale (10,000) passed in all three runs (1.196 / 2.405 / 1.119 ms). No re-run was used to hide the spike: all three runs are logged and the spike is reported here.

Gate verdict: **10,000-event first-append p95 = 1.196 ms (run 1), 2.405 ms (run 2), 1.119 ms (run 3) — all < 10 ms, ~4–9× margin, and flat across scales** (2,000-scale p95 1.58–4.00 ms, 5,000-scale 0.89 ms in the two clean runs, 10,000-scale 1.12–2.41 ms: no linear growth with store size, vs pre-fix medians 8.13 → 17.18 → 35.40 ms). The Codex once-per-invocation path is now O(1) like the long-lived OpenCode path.

Canonical script re-run (`evidence/performance/results.json`, `generated_at_utc` 2026-11-30T03:16:36Z): warm capture p95 **1.059 ms** (n = 2000, mean 0.542, p50 0.473, p99 1.482, max 5.484) — **PASS, no regression** vs FIX-01 (1.420 / 1.022 ms). Unchanged side measurements: analyzer per-trace p95 0.126 ms, batch 1.771 ms, 10 findings / 98 transitions; CLI timeline median 113.354 ms. No regression elsewhere in the suite (424/424).

### B.4 Verdict

**First-append gate (p95 < 10 ms at 10,000 events): PASS after FIX-01b** — 1.196 / 2.405 / 1.119 ms across three runs; warm-capture gate still PASS at 1.059 ms. Appendix A §A.5 item 2 is closed. The original T012 FAIL and FIX-01 records above stand as their own measurements.

### B.5 Known limitations (FIX-01b)

1. **Seed trusts a valid on-disk index (single-writer assumption, unchanged).** An external rewrite of the JSONL files that does NOT update `index.json` (hand edit, another writer, a prune-like tool that is not `pruneStore`) is not discovered by the seed: counts/`lastSequence` come from the index until the next fallback trigger (missing/corrupt/invalid index, failed index write, `deleteAll`). Consequences are bounded: a stale-high `lastSequence` only creates a sequence gap on the next append; a stale-low one (external appends) can duplicate a sequence — same family as the pre-existing T004 cross-process race and the FIX-01 live-instance cache behaviour. The one in-repo rewriter, `pruneStore`, now rebuilds the index, so the production prune path stays true. No production path hand-edits the JSONL files.
2. **Fallback scan is still O(store size), once per trigger.** A missing/corrupt/invalid index (or a failed index write) costs one full scan on the next seed — same cost as FIX-01's every-instance scan, but only on those triggers, not on every fresh instance.
3. **Single-sample max tails remain** (26.886 ms once at 5,000 scale in run 2; 3.594–4.002 ms maxes at 2,000 scale in runs 2–3) on this loaded shared VM; with n = 5, p95 is the max, so a tail can flip a non-gate scale's p95. The gate scale passed all three runs; max is not bounded by this fix (same note as FIX-01 A.5 item 3).
4. Windows not tested (WINDOWS_NOT_TESTED, as in T012); cold-path repo-root p95 still unmeasured (T012 O-3).

---

## Appendix C — FIX-R2-03: OpenCode 路径诊断移出本次发布范围（2026-12-01）

> **Scope note:** everything above this appendix is the original T012 record plus the FIX-01 / FIX-01b appendices, preserved verbatim (Appendices A–B untouched — this appendix is appended only). This appendix records the FIX-R2-03 scope removal and its re-measurement. The T012 FAIL, the FIX-01 / FIX-01b PASS records, and the §6 adapter table above stand as their own measurements of their own time; they describe an adapter that no longer ships.

- **TASK_ID:** P035-FIX-R2-03
- **BASE_COMMIT:** `5f0d924` ("Merge P035-FIX-R1-07: final freeze rc3 + true review packs + archive sync (R1-07)")
- **BRANCH:** `fix-r2-03`
- **DATE (UTC):** 2026-12-01
- **DECISION:** OpenCode path diagnostics removed from this release (SPEC_AMENDMENT_A; R2 §3.5 branch condition met by the FIX-R2-01 probe, RUN4.md SHA-256 `ee41988e…`).

### C.1 What was removed

- `src/adapters/opencode.ts`, `integrations/opencode/` (plugin + 7-file vendor bundle), `tests/unit/opencode-adapter.test.ts`, `tests/integration/opencode-plugin-install.test.ts`.
- `runscope install opencode` subcommand and the whole install/uninstall plugin machinery in `src/cli.ts` (including the F-04 content guard and the `opencode.json(c)` declaration merge); `Adapter` narrowed to `'codex' | 'exec'`; `OpenCodeShellCreateBeforeInput` removed from `src/core/types.ts`; report fixture `rep_e10` adapter changed `opencode` → `exec` (byte-identical otherwise).
- No timeline-only downgrade: R2 §3.4 rejected it (a record without a real cwd is not a path timeline). FIX-R2-02 (correlation verification) is NOT APPLICABLE — there is no `shell.started` event to correlate against.
- Codex adapter, core analyzer, privacy and performance code untouched.

### C.2 Test count after removal

| Suite | Before (rc3) | After (rc4) | Delta |
|---|---|---|---|
| Full `npm test` | 475/475 | **438/438, 0 fail** | −37 = 21 unit (`opencode-adapter.test.ts`) + 4 (`opencode-plugin-install.test.ts`) + 13 CLI install/uninstall tests − 1 new uninstall-invalid-JSON test |
| 40-trace confusion matrix | 20/20 abnormal, 0/20 normal FP | **20/20, 0/20 (unchanged)** | 0 |

Log: `evidence/verify/fix-r2-03-test.log` (Node v24.22.1). Full gate re-run on the frozen tree: `npm ci` 0, `npm run typecheck` 0, `npm test` 438/438, `npm run build` 0, warm capture p95 **1.410 ms** (n=2000, < 10 ms, PASS), six-field privacy re-scan 0 hits in sample JSONL (logs `evidence/verify/fix-r2-03-*.log`).

### C.3 What the §6 table means now

The §6 adapter table (Codex 19/19, OpenCode 14/14 at T012) is a historical record of the T012 run. The OpenCode row has no successor: the adapter file it tested is deleted, and the 14 tests grew to 21 by rc3 before the whole file was removed in this task. The Codex row's live status is superseded by FIX-R1-03 (9 real calls, 28/28 assertions; see `LIMITATIONS.md` §1 and `ADAPTER_MATRIX.md` §2). The §5 offline-grep excerpt quoting `src/adapters/opencode.ts:15` is likewise historical — that file no longer exists, and the current `src/` tree contains no `http`/`https`/`net`/`dns` import (re-verified by the FIX-R2-03 gate run; the offline smoke test still passes).
