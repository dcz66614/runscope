# P035 RunScope — Test Matrix (T002)

Frozen by T002 on branch `t002-schema`. Sources: `PROJECT_BOOK.md` v1.0.0
§7, `IMPLEMENTATION_PLAN.md` v1.0.0 §3. Test runner: Node 24 built-in
`node:test` + `node:assert/strict` (zero dependencies; chosen per T001 —
`node:test` is available with no install). No second framework is maintained.

Run: `npm run typecheck` (tsc, incl. compile-time `@ts-expect-error`
rejections) and `npm test` (`node --test tests/unit/schema.test.ts`).

## 1. `runscope.event/v1` — field matrix

| # | Field | Type | Required / nullable | Test |
|---|---|---|---|---|
| E01 | `schema` | `'runscope.event/v1'` | required literal | event fields present |
| E02 | `event_id` | string (UUID) | required, non-empty | event fields present |
| E03 | `timestamp` | ISO-8601 UTC string | required | event fields present |
| E04 | `adapter` | `'codex' \| 'exec'` | required | enums |
| E05 | `workspace_id` | string | nullable (`null` when unknown) | nullable fields |
| E06 | `session_id` | string | nullable; never guessed/synthesized | nullable fields |
| E07 | `session_quality` | `'exact' \| 'inferred' \| 'workspace' \| 'unknown'` | required | session quality |
| E08 | `tool_call_id` | string | nullable (`null` when adapter has none) | nullable fields |
| E09 | `execution_id` | string | **required, never null/undefined** | event fields present; `@ts-expect-error` drop |
| E10 | `os_pid` | number | nullable; only a directly observed child PID; hook/plugin-host PID is forbidden | PID semantics; `@ts-expect-error` string |
| E11 | `cwd` | string (canonical absolute) | nullable (`null` when unresolvable) | nullable fields |
| E12 | `cwd_key` | string | nullable; platform-normalized comparison key | event fields present |
| E13 | `cwd_status` | `'resolved' \| 'missing' \| 'denied' \| 'invalid'` | required | enums |
| E14 | `repo_root` | string | nullable (`null` when none/not determinable) | nullable fields |
| E15 | `repo_root_status` | `'found' \| 'not_git' \| 'unavailable' \| 'timed_out'` | required | enums |
| E16 | `command_kind` | `'PATH_PROBE' \| 'CD_INTENT' \| 'OTHER' \| 'UNKNOWN'` | required | enums |
| E17 | `command_family` | allowlist of 11 values (see §4) | required | enums |
| E18 | `exit_code` | number | nullable (Post hook / wrapper only) | nullable fields |
| E19 | `duration_ms` | number | nullable | nullable fields |
| E20 | `sequence` | integer | required, monotonic per store | event fields present |

## 2. `runscope.finding/v1` — field matrix

| # | Field | Type | Required / nullable | Test |
|---|---|---|---|---|
| F01 | `schema` | `'runscope.finding/v1'` | required literal | finding shape |
| F02 | `finding_id` | string | required | finding shape |
| F03 | `rule_id` | `'PATH_PROBE_LOOP' \| 'CD_NOT_PERSISTED' \| 'REPO_SWITCH' \| 'ANCHOR_RETURN'` | required | finding shape |
| F04 | `severity` | `'info' \| 'warning'` | required | finding shape |
| F05 | `session_id` | string | nullable; loop rules always carry a reliable session id | finding shape |
| F06 | `event_ids` | string[] | required, minimal witness set | finding shape (3 ids) |
| F07 | `cwd` | string | nullable | finding shape |
| F08 | `evidence` | `ProbeLoopEvidence \| CdNotPersistedEvidence \| TransitionEvidence` | required | finding shape |
| F09 | `confidence` | `'deterministic_rule'` | required | finding shape |
| F10 | `message` | string | required, human-readable | finding shape |

## 3. `runscope.config/v1` — field matrix

| # | Field | Type | Required / nullable | Test |
|---|---|---|---|---|
| C01 | `schema` | `'runscope.config/v1'` | required literal | config defaults |
| C02 | `storage` | `'platform-default'` | required | config defaults |
| C03 | `retention_days` | non-negative integer | required; default 30 | config defaults; validator rejects -1 / 1.5 |
| C04 | `capture.store_command_text` | literal `false` | **type-frozen to `false`** | config defaults; validator; `@ts-expect-error` |
| C05 | `capture.store_output` | literal `false` | **type-frozen to `false`** | config defaults; validator; `@ts-expect-error` |
| C06 | `capture.store_environment` | literal `false` | **type-frozen to `false`** | config defaults; validator |
| C07 | `analysis.probe_loop_min_count` | integer ≥ 2 | default = `RULES.PATH_PROBE_LOOP.min_consecutive_probes` (3) | config defaults; validator rejects 1 |
| C08 | `analysis.probe_loop_max_gap_seconds` | number > 0 | default = `RULES.PATH_PROBE_LOOP.max_window_seconds` (90) | config defaults; validator rejects 0 |
| C09 | `analysis.probe_loop_consecutive_only` | boolean | default `true` | config defaults |
| C10 | `workspace_roots` | string[] | required; default `[]` | config defaults; validator rejects non-strings |

`createDefaultConfig()` must return an independent deep copy (mutating the
copy never affects `DEFAULT_CONFIG` or another copy). `isValidConfig()` is a
pure structural guard: it rejects privacy-on configs instead of coercing
them, and rejects wrong schema / storage / retention / analysis values.

## 4. Command family allowlist

`pwd`, `ls`, `Get-Location`, `gl`, `dir`, `Get-ChildItem`, `cd`,
`Set-Location`, `Push-Location`, `other`, `unknown` — 11 values, no more.
Anything not on this list is classified `other` / `unknown` by T005; no new
family may be invented without an ADR.

## 5. Session quality

| Value | Meaning | Session-level finding allowed? |
|---|---|---|
| `exact` | adapter-supplied session id (Codex `session_id`) | yes |
| `inferred` | documented deterministic link | yes |
| `workspace` | no session id; grouped by workspace only | **no — timeline only** |
| `unknown` | no session information | **no — timeline only** |

`isReliableSessionQuality()` returns true only for `exact` / `inferred`.
(Former OpenCode events were `unknown` / `workspace`; the adapter was
removed in FIX-R2-03, SPEC_AMENDMENT_A — no event is produced without a
reliable session link anymore.)

## 6. PID semantics

- `os_pid: number` — only when the `runscope exec` wrapper directly
  observed the `spawn()` child PID.
- `os_pid: null` — Codex hooks (upstream exposes no
  shell PID). A hook-process PID must never be written
  here. Enforced at runtime by tests and at compile time by
  `@ts-expect-error` (string PID rejected).

## 7. Privacy — forbidden persisted fields

`command_text`, `stdout`, `stderr`, `env`, `prompt`, `transcript` — none of
these keys may appear in a persisted event/finding (or its JSONL line).
Enforced three ways:

1. **Type level:** the persisted interfaces have no such property;
   `@ts-expect-error` cases in `tests/unit/schema.test.ts` prove tsc
   rejects them (also `prompt` on findings, string `os_pid`).
2. **Runtime helper:** `findForbiddenPersistedFields(record)` in
   `src/core/types.ts` returns every forbidden own-key present; tests cover
   the clean case, each field individually, and all six together.
3. **Serialization:** tests assert the JSON string of the example event and
   finding contains none of the six keys.

Adapter *inputs* (`CodexHookInput`) may
transiently carry `tool_input` / `command` / `env`; adapters must classify
in memory and drop them before building a `RunScopeEvent`.

## 8. Rule constants (single source of truth)

Defined only in `src/core/types.ts` as `RULES` (`as const`); nothing else
may restate the numbers.

| Rule | Constant | Value |
|---|---|---|
| `PATH_PROBE_LOOP` | `min_consecutive_probes` | 3 |
| `PATH_PROBE_LOOP` | `max_window_seconds` | 90 |
| `PATH_PROBE_LOOP` | `same_cwd_key` | true |
| `PATH_PROBE_LOOP` | `reliable_session_required` | true |
| `CD_NOT_PERSISTED` | `recognized_syntax_only` | true |
| `CD_NOT_PERSISTED` | `next_call_same_base_cwd` | true |
| `CD_NOT_PERSISTED` | `reliable_session_required` | true |

`PATH_TRANSITIONS` is exactly the seven values, in order:
`SAME_DIR`, `DESCENDANT`, `ANCESTOR`, `SIBLING`, `REPO_SWITCH`,
`ANCHOR_RETURN`, `UNRESOLVED`.

## 9. Schema examples

### Event (Codex, `PATH_PROBE`, PID unobserved)

```json
{
  "schema": "runscope.event/v1",
  "event_id": "evt_01J0000000000000000000001",
  "timestamp": "2026-11-29T10:03:24.000Z",
  "adapter": "codex",
  "workspace_id": "workspace_01",
  "session_id": "session_9f2abc",
  "session_quality": "exact",
  "tool_call_id": "tool_004",
  "execution_id": "exec_01J0000000000000000000001",
  "os_pid": null,
  "cwd": "/work/monorepo",
  "cwd_key": "/work/monorepo",
  "cwd_status": "resolved",
  "repo_root": "/work/monorepo",
  "repo_root_status": "found",
  "command_kind": "PATH_PROBE",
  "command_family": "pwd",
  "exit_code": 0,
  "duration_ms": 4,
  "sequence": 6
}
```

### Finding (`PATH_PROBE_LOOP`)

```json
{
  "schema": "runscope.finding/v1",
  "finding_id": "finding_01",
  "rule_id": "PATH_PROBE_LOOP",
  "severity": "warning",
  "session_id": "session_9f2abc",
  "event_ids": ["evt_004", "evt_005", "evt_006"],
  "cwd": "/work/monorepo",
  "evidence": { "probe_count": 3, "window_seconds": 4, "same_cwd": true },
  "confidence": "deterministic_rule",
  "message": "同一可靠 session 在同一目录连续执行了 3 次路径探测。"
}
```

### Config (defaults)

```json
{
  "schema": "runscope.config/v1",
  "storage": "platform-default",
  "retention_days": 30,
  "capture": {
    "store_command_text": false,
    "store_output": false,
    "store_environment": false
  },
  "analysis": {
    "probe_loop_min_count": 3,
    "probe_loop_max_gap_seconds": 90,
    "probe_loop_consecutive_only": true
  },
  "workspace_roots": []
}
```

## 10. Out of scope for this card

- Adapter implementations (`src/adapters/*` — T008/T009), HTML report
  (T011), fixtures (`fixtures/*` — T007): not touched.
- Store I/O (atomic write, load, prune, delete): T004; this card only
  freezes the config *types*, defaults and the pure validator.
- Windows: `WINDOWS_NOT_TESTED` (Linux VM only, per S0).
- Runtime `Object.freeze` of `RULES` is not applied here; the freeze is
  type-level (`as const`) plus single-ownership. A runtime freeze, if
  wanted, belongs to a later hardening pass — not silently added now.

## 11. FIX-R1-07 补记：`exec` 适配器的实际位置（终审 R1 §4 文档差异）

`IMPLEMENTATION_PLAN.md` §2.1 的固定工作区列出 `src/adapters/exec.ts`，
但该文件从不存在于源码树中——不是被删了，而是 `exec` 从一开始就不是
独立适配器文件。实际布局（按源码为准，不改代码去凑文档）：

- `adapter: 'exec'` 是 `runscope.event/v1` 的枚举值（见上文 §1 E04；
  `src/core/types.ts`）。
- 实现是 `runscope exec` 子命令 `cmdExec`，位于 `src/cli.ts:1373–1470`：
  Node `spawn()` 启动子进程，记录真实子进程 PID、退出码与耗时
  （`adapter: 'exec'`，`src/cli.ts:1439`），显式包装模式，不声称透明
  拦截任意第三方工具。
- `src/adapters/` 实际只有一个文件：`codex.ts`（T008）。`opencode.ts`
  （T009）已随 FIX-R2-03 删除（SPEC_AMENDMENT_A）。`RELEASE_MANIFEST.json`
  的 30 个源码文件清单与此一致，其中无 `src/adapters/exec.ts`。
- 适配器能力矩阵见仓库根目录 `ADAPTER_MATRIX.md`；性能数字见
  `PERFORMANCE_REPORT.md`。
