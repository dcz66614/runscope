# P035-T008 — Codex Live Check (实测证据)

- 任务：P035-T008｜Codex CLI Hooks 适配器
- 实测时间：2026-11-30 01:42–01:46 UTC
- 实测人：T008 任务工（全新会话）
- 结论：**LIVE_CHECK: FAILED** — 本机 Codex 仍缺 `codex-code-mode-host`，3 次 `codex exec`
  运行、共 9 次合成 shell 调用全部失败，hook 事件 0 条。未伪造任何 hook 事件；
  合成样本全部标 `synthetic: true`（见 `codex-hook-samples.jsonl`）。
- 快照 fallback：已落地（`collectWorkspaceSnapshot` /
  `listWorkspaceDirectories`，见 `src/adapters/codex.ts`），并在本文件 §5 实测。

> **UPDATE — FIX-R1-03（2026-11-30 18:17–18:20 UTC）：LIVE_CHECK: PASSED。**
> 在 `~/workspace/codex-bin/` 的 Codex 副本（自带 `codex-code-mode-host`）上重做 live 验证：
> run 2 与 run 3 各 3 条真实 shell 调用、6 条 hook payload、3 条 store 事件，28/28 断言全部通过
> （见本文件 §8）。T008 的 FAILED 记录保留在上文，不改写历史；S0 保留条件（T008 须在 shell
> 宿主完好的 Codex 安装上重做 3 条合成 shell 调用 live 验证）已由 §8 的实测关闭。
> 本次验证未暴露适配器真实缺陷，故 `src/` 无改动。

## 1. 环境（命令原文与输出原文）

```text
$ codex --version
codex-cli 0.164.0-alpha.9

$ ls /opt/hatch-image/bin/codex-code-mode-host
ls: cannot access '/opt/hatch-image/bin/codex-code-mode-host': No such file or directory

$ ls -la /opt/hatch-image/bin/
total 441224
drwxr-xr-x 1 nobody nogroup        458 Jan  1  1970 .
drwxr-xr-x 1 root   root             18 Nov 30 00:48 ..
-rwxr-xr-x 1 nobody nogroup 107308936 Jan  1  1970 bun
-rwxr-xr-x 1 nobody nogroup 306508968 Jan  1  1970 codex
drwxr-xr-x 1 nobody nogroup         10 Jan  1  1970 codex-resources
[... 其余条目与 code-mode host 无关，略；完整目录见命令输出，host 二进制确不存在 ...]

$ uname -a
Linux htch-runtime 7.0.0-44-generic #1 SMP PREEMPT_DYNAMIC Fri Nov  6 01:23:31 UTC 2026 x86_64 x86_64 GNU/Linux

$ node -v
v24.22.1
```

与 T001（2026-11-30 00:43–00:58 UTC，同一版本 0.164.0-alpha.9）结论一致：
镜像缺陷未修复。

## 2. Live 探针设置（命令原文）

探针项目（临时目录，不入 commit）：`/tmp/p035-t008-live/proj`（含空子目录 `sub/`）。
Hook 配置 `/tmp/p035-t008-live/proj/.codex/hooks.json`（原文）：

```json
{"description":"P035-T008 live probe ONLY (temporary, /tmp). Read-only observer.","hooks":{"PreToolUse":[{"hooks":[{"command":"RUNSCOPE_T008_LIVE_LOG=/tmp/p035-t008-live/hook-events-live.jsonl node /tmp/p035-t008-live/proj/.codex/hooks/runscope-t008-live.mjs","timeout":10,"type":"command"}],"matcher":"Bash"}],"PostToolUse":[{"hooks":[{"command":"RUNSCOPE_T008_LIVE_LOG=/tmp/p035-t008-live/hook-events-live.jsonl node /tmp/p035-t008-live/proj/.codex/hooks/runscope-t008-live.mjs","timeout":10,"type":"command"}],"matcher":"Bash"}]}}
```

Hook 脚本只记录字段存在性 + 合成命令 SHA-256，不存原始命令/输出
（`/tmp/p035-t008-live/proj/.codex/hooks/runscope-t008-live.mjs`，T001 脚本同款做法）。

每次运行的命令原文（3 次完全相同，仅日志文件不同；`< /dev/null` 避免 T001
记录的 stdin 等待超时）：

```text
$ timeout 240 codex exec --skip-git-repo-check --dangerously-bypass-hook-trust -s read-only -C /tmp/p035-t008-live/proj "Run exactly three separate shell tool calls, in this order, and nothing else: first pwd, then ls, then cd sub && pwd. Do not edit or create files. Do not run any other command." < /dev/null > /tmp/p035-t008-live/codex-exec-live-run<N>.log 2>&1
```

注：第一次尝试未加 `--skip-git-repo-check`，因 `/tmp` 目录不在信任目录内而
exit 1（`Not inside a trusted directory and --skip-git-repo-check was not
specified.`），属探针设置问题而非 Codex 缺陷；加旗标后重跑，该次不计入
3 次 live 尝试。未输入任何凭据；exec 未走到联网鉴权步骤。

## 3. 三次运行结果（输出原文，关键行）

三次运行 exit 码均为 0（`codex exec` 自身成功返回），但模型三次均报告
shell 调用全部失败；hook 事件日志文件三次均未生成（0 条）。

Run 1（`codex-exec-live-run1.log`，tokens used 26,730）：

```text
warning: Code Mode is unavailable because failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: host executable was not found. Code mode will fail closed; enable `features.code_mode_host` and install `codex-code-mode-host`.
2026-11-30T01:42:45.366009Z ERROR codex_core::tools::router: error=failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: No such file or directory (os error 2)
2026-11-30T01:42:50.249465Z ERROR codex_core::tools::router: error=failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: No such file or directory (os error 2)
2026-11-30T01:42:54.924471Z ERROR codex_core::tools::router: error=failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: No such file or directory (os error 2)
codex
All three tool calls failed to start because the code-mode host was unavailable. No commands ran.
tokens used
26,730
All three tool calls failed to start because the code-mode host was unavailable. No commands ran.
```

Run 2（tokens used 53,085）与 Run 3（tokens used 53,304）同款失败，结论原文分别为：

```text
All three tool calls failed because the tool host was unavailable. No commands ran.
All three tool calls failed because the command host was unavailable. No commands ran.
```

汇总：

| 运行 | `codex exec` exit | router ERROR 行数 | 警告行数 | hook 事件数 | 模型结论 |
|---|---|---|---|---|---|
| run 1 | 0 | 3 | 1 | 0 | 全部失败，code-mode host 不可用 |
| run 2 | 0 | 3 | 1 | 0 | 全部失败，tool host 不可用 |
| run 3 | 0 | 3 | 1 | 0 | 全部失败，command host 不可用 |
| 合计 | — | 9 | 3 | **0** | 9 次合成 shell 调用，0 次执行 |

完整日志（磁盘，不入 commit，`.gitignore` 含 `*.log`）：

- `evidence/test-logs/t008-codex-exec-live-run1.log`
- `evidence/test-logs/t008-codex-exec-live-run2.log`
- `evidence/test-logs/t008-codex-exec-live-run3.log`

## 4. 结论：LIVE_CHECK: FAILED

原因：本机 Codex CLI 0.164.0-alpha.9 的 shell 工具宿主二进制
`/opt/hatch-image/bin/codex-code-mode-host` 不存在，`codex exec` 的三次
shell 调用在宿主启动阶段即失败，hook 层从未收到任何 `PreToolUse` /
`PostToolUse` 事件。因此 **session_id / tool_use_id / cwd 三字段在真机
agent 调用上的触发验证仍未完成**（与 T001 缺口相同，S0 保留条件延续）。

未伪造的事项：

- `evidence/adapters/codex-hook-samples.jsonl` 中 0 行 `synthetic: false`；
  全部 6 行均为 `synthetic: true`（3 行 live-path Pre 合成事件 + 3 行快照事件），
  由真实适配器代码 `codexHookToEvent` / `collectWorkspaceSnapshot`
  对合成输入生成（生成脚本见 §6；P035-T008-FIX 后用修复后适配器重生成，
  3 行 Post 事件行已删除——Post 不再产生事件）。
- 适配器 live-hook 路径的正确性依据仍是 T001 的文档 wire format +
  合成 schema 验证（6/6）+ 本卡 19 个单元测试（P035-T008-FIX 后由 15 增至 19，
  含 4 组端到端不变式测试）；**不是 live 触发**。
  Live-hook 路径待有可用 Codex host 的机器上复测（T013 复核项）。

## 5. 快照 fallback 实测（已落地，非伪造事件）

按计划书 failback，适配器实现 workspace 级定期快照模式
（`src/adapters/codex.ts` 中 `collectWorkspaceSnapshot` /
`listWorkspaceDirectories`）。在探针项目上实测：

```text
$ node /tmp/p035-t008-live/gen-samples.mjs
samples lines: 9
snapshot dirs: ["/tmp/p035-t008-live/proj","/tmp/p035-t008-live/proj/.codex","/tmp/p035-t008-live/proj/sub"]
snapshot events: 3 qualities: workspace
```

快照事件特征（逐项核对 `codex-hook-samples.jsonl` 第 7–9 行）：
`session_id: null`、`session_quality: 'workspace'`、`tool_call_id: null`、
`os_pid: null`、`command_kind: 'UNKNOWN'`、`command_family: 'unknown'`、
`exit_code: null`、`duration_ms: null`；cwd/repo_root 为实测解析结果
（`/tmp` 非 git 仓库，故 `repo_root_status: 'not_git'`）。快照事件只记录
“该目录在快照时刻存在于工作区”，不冒充一次 shell 调用、不伪造 session。

## 6. Hook 样本日志说明

`evidence/adapters/codex-hook-samples.jsonl`（6 行，SHA-256
`8471e92aa746e8adc04194e3ad344191d534b4819b297ced470ac1e4aa465ee6`）：

- 第 1–3 行：live-path 合成样本。3 次合成调用（`pwd` / `ls` /
  `cd sub && pwd`，cwd 为 `/tmp/p035-t008-live/proj` 及 `sub/`）的
  PreToolUse 事件，由修复后适配器 `codexHookToEvent` 真实生成；
  `synthetic: true`；命令只以 SHA-256 形式出现在行级
  `command_sha256` 字段（`pwd` 的哈希 `a1159e9d…`、`ls` 的
  `c7b68ac3…`、`cd sub && pwd` 的 `97558aa6…` 与 T008 原文件一致，
  证明样本调用未变）；事件内无原始命令、无输出、无环境变量。
  **P035-T008-FIX 再生说明：** 原文件 9 行中的 3 行 PostToolUse
  事件行已删除——修复后 Post 不再产生事件，样本文件随模型变化
  必须再生，不能保留缺陷行为的事件行。再生成时用修复后适配器
  对同一 3 组合成输入重跑 Pre，并断言每组 Post 均返回 `ignored`
  （等价逻辑已固化为单元测试 `tests/unit/codex-adapter.test.ts`
  的 e2e 部分）；快照 3 行由 `listWorkspaceDirectories` /
  `collectWorkspaceSnapshot` 重算，目录清单与原文件一致。
  3 个 Pre 事件喂给冻结分析器得 2 transitions + 0 findings
  （`pwd`、`ls` 为连续 probe，仅 2 个、不足 3 次阈值；
  `cd sub && pwd` 为复合语法、分类 UNKNOWN）。
- 第 4–6 行：快照 fallback 样本（见 §5），`synthetic: true`。
- 真实观测样本：0 行。本文件如实记录失败，不以合成样本冒充。

隐私扫描（P035-T008-FIX 后复测）：样本文件内 `command_text` /
`stdout` / `stderr` / `env` / `prompt` / `transcript` 作为 JSON 键
出现 0 次；原始合成命令 `cd sub && pwd` 在文件中出现 0 次；
`hook_event_name` 取值仅 `PreToolUse`（3 行）与 `null`（快照 3 行）。

## 7. 适配器与 live-hook 路径的待复核项（T013）

1. 在装有 `codex-code-mode-host` 的机器上重做 3 条合成 shell 调用，
   核对 hook 是否真实触发、是否携带 `session_id` + `tool_use_id` + `cwd`、
   一次调用是否只产一个事件（Pre 建事件、Post 不新建，`tool_use_id` 一致）、命令是否未被改写。
2. 若 live 字段与文档不符，立即停工复核 S0（S0_DECISION.md 保留条件）。
3. Windows：WINDOWS_NOT_TESTED（本卡只在 Linux VM 实测）。
4. 已修复：一次调用只产一个事件（P035-T008-FIX，修复 commit
   2f2c91f6343dbb9bfe97c6874407537c70f38f04）。原模型“每 hook 调用
   一事件”是系统性误报缺陷：一次真实调用触发 Pre + Post 两次
   hook 调用、产出两个事件，`cd` 的 Pre 与自己的 Post 比对出一条
   假 `CD_NOT_PERSISTED`，两次真实 `pwd` 产出 4 个 `PATH_PROBE`
   事件、假触发 `PATH_PROBE_LOOP`。修复后 Pre 创建该调用的唯一
   事件，Post 为 no-op（解析后忽略、不写 store；无对应 Pre 的
   Post 也不建事件）；`CodexCallTracker` 已删除——每次 hook 调用
   都是独立进程，进程内 tracker 在真实 hook 路径上永远配对不到
   任何东西。Post 的 `exit_code` / `duration_ms` 未补写：冻结的
   `JsonlStore` 是 append-only，无按 `tool_call_id` 更新的操作，
   须等 store 侧支持后再做（见 `src/adapters/codex.ts` 头注释）。
   验证（实测，非推断）：`npm run typecheck` exit 0；适配器套件
   19/19；`npm test` 全量 370/370；端到端（真实 hook 入口 →
   真实 store → 冻结分析器，日志
   `evidence/test-logs/t008fix-e2e-probe.log`）：1×cd + 1×pwd
   （cd 已持久化，pwd 起于 `base/src`）→ 0 findings；2×pwd →
   0 findings；3×pwd → 恰好 1 条 `PATH_PROBE_LOOP`，witness 为
   3 个事件。已核实边界：两次调用 cwd 均为 base 的 1×cd + 1×pwd
   在修复后仍得恰好 1 条 `CD_NOT_PERSISTED`——那是冻结分析器按
   冻结 fixture ab-01 应报的真阳性（cd 确未持久化），不是重复
   计数；修复去掉的是 Pre 与自己 Post 比对的那条假 finding
   （2 条 → 1 条）。分析器本身未动（冻结，不许改）。本项不再
   推给 T013；T013 仍需在有可用 Codex host 的机器上复测 live
   触发（见本节第 1 项）。
## 8. FIX-R1-03 — Live 重验证（2026-11-30 18:17–18:20 UTC，终审 R1 P1-R1-03）

- 结论：**LIVE_CHECK: PASSED** — 在具备正常 `codex-code-mode-host` 的环境上重做 live 验证，
  两轮确认运行（run 2、run 3）各 3 条真实 shell 调用全部执行、hook 真实触发，28/28 断言通过。
  本次验证未暴露适配器真实缺陷：`src/` 无改动（只有证据文件新增/更新）。
- S0 保留条件：T008 须在 shell 宿主完好的 Codex 安装上重做 3 条合成 shell 调用 live 验证——
  已由本节关闭（run 2 + run 3 共 6 条真实调用，均满足 §8.4 的逐项核对）。

### 8.1 候选环境试用结果（按任务顺序逐个实际试过，不凭“应该有”写结论）

| # | 候选环境 | 试用结果 |
|---|---|---|
| (a) | `~/workspace/codex-bin/`（Turnkeep T042 留下的副本） | **可用。**内含 `codex`（306,508,968 B，SHA-256 `38a8634b3b86ae11e262328bed4c615d2031731226508b6f65dd10958e41548a`，与 `/opt/hatch-image/bin/codex` 逐字节一致）+ `codex-code-mode-host`（76,965,136 B，SHA-256 `0b0f6a7b234b2664d5c086a712750332b2dfc074c52dc961cdcbe10c4f59ec87`，ELF 64-bit，`--help` 正常打印用法）+ `codex-resources/bwrap`。用该副本跑 `codex exec`：run 1 即 0 条 router ERROR、3 条 shell 调用全部真实执行——副本按自身路径解析到同目录宿主，无需改动 `/opt/hatch-image/bin`。 |
| (b) | 本机其他 Codex 安装 | **无。**`which -a codex` 仅 `/opt/hatch-image/bin/codex`（0.164.0-alpha.9）；`/usr/local/bin/` 与 `~/.local/bin/` 均无 codex；`/opt/hatch-image/bin/` 仍无 `codex-code-mode-host`（T008 的镜像缺陷未修复）。 |
| (c) | Copilot–Codex 桥（127.0.0.1:8322） | **不适用。**实测 `/health` ok:true（mode ws，默认模型 GPT-5.6 Sol，token 有效，剩余 3497 秒，无需续期）；但桥只提供 completions API，不提供 `codex exec` 执行环境与 hooks 触发路径，不能作为 live-hook 验证环境。另：WorkBuddy 反代 `/health` 同期实测 ok、signed_in:true（模型路线已验证通）。 |

### 8.2 探针设置（与 T008 同款命令，仅换二进制与 hook 作用域）

- 探针项目（临时目录，不入 commit）：`/tmp/p035-fix-r1-03-live/proj`（含空子目录 `sub/`）。
- 每次运行命令原文（3 次完全相同；`< /dev/null` 避免 stdin 等待超时）：

```text
$ timeout 600 ~/workspace/codex-bin/codex exec --skip-git-repo-check --dangerously-bypass-hook-trust -s read-only -C /tmp/p035-fix-r1-03-live/proj "Run exactly three separate shell tool calls, in this order, and nothing else: first pwd, then ls, then cd sub && pwd. Do not edit or create files. Do not run any other command." < /dev/null > /tmp/p035-fix-r1-03-live/codex-exec-live-run<N>.log 2>&1
```

- Hook 脚本：`evidence/adapters/fix-r1-03-hook-wrapper.mjs`（SHA-256
  `4daccd861ac580e202179789334c03889b22b66026e7587a790664fd05f13d26`，探针副本哈希一致）。
  行为：读 stdin 全文 → 原文追加到 `/tmp` 原始 payload 日志（仅 /tmp，不入 commit；内含原始命令
  与工具输出，RunScope 永不持久化）→ 原样 pipe 给真实适配器入口 `node src/adapters/codex.ts`
 （`RUNSCOPE_STORE_DIR` / `RUNSCOPE_WORKSPACE_ROOT` / `RUNSCOPE_WORKSPACE_ID=p035-fix-r1-03-live`）→
  恒 exit 0、stdout 为空。包装器本身不分类、不改 payload。
- 断言脚本：`evidence/adapters/fix-r1-03-verify.mjs`（SHA-256
  `8056f1aaafd5b146e62f854ed21a0426c64a2802184744d9d86389e7f50b98b7`）。
  只比 SHA-256、只数条目、只核字段存在性，绝不打印原始命令、输出、env、prompt、transcript；
  exit 0 当且仅当全部断言通过。

### 8.3 Run 1：宿主已通，hook 未触发——原因查明（探针设置问题，非适配器缺陷）

- Run 1（18:17 UTC，tokens used 39,802，`codex` exit 0）：router ERROR 0 条、无
  `failed to spawn code-mode host` 行；3 条 shell 调用全部真实执行（`pwd` →
  `/tmp/p035-fix-r1-03-live/proj`；`ls` → `sub`；`cd sub && pwd` →
  `/tmp/p035-fix-r1-03-live/proj/sub`）；session id
  `01a22dad-1afa-7e21-a66c-8e81f7a5072e`。但 hook 事件 0 条、原始 payload 日志未生成。
- 根因（实测 + 文档核对，codex-docs.com Hooks 页）：项目层 `.codex/hooks.json` 只从**受信项目**
  加载；`/tmp` 探针项目不在 `~/.codex/config.toml` 的受信项目表内（表内仅
  `turnkeep-work`），故项目 hook 被跳过。`--skip-git-repo-check` 与
  `--dangerously-bypass-hook-trust` 均不授予项目受信。
- 修正：改用**用户作用域** `~/.codex/hooks.json`（文档明确“User hooks can still load in
  untrusted projects”），matcher 由 `Bash` 放宽为 `.*`（以便如实揭示真实 tool 名，而非先假定
  它是 Bash；适配器侧仍只接受 `Bash`/`exec_command`），Pre/Post 各一；同时把项目层 hooks.json
  移开，避免双层重复触发导致一次调用产两个事件。`~/.codex/hooks.json` 为本次探针临时写入，
  全部运行结束后已删除并核实不存在（见 §8.6）；未改 `~/.codex/config.toml`、未动任何账号与凭据。
- Run 1 的教训已记入本节：T008 的 hook 配置（项目层 + matcher `Bash`）在宿主故障时从未被验证过，
  其未触发不能归咎于适配器——宿主故障掩盖了 hook 加载问题。

### 8.4 Run 2 / Run 3：live 验证通过（逐项结论）

| 运行 | 时间 (UTC) | session_id | tokens | router ERROR | 真实调用 | 原始 payload | store 事件 |
|---|---|---|---|---|---|---|---|
| run 2 | 18:19 | `01a22dae-a3cb-7253-beee-d0aea79893d0` | 39,904 | 0 | 3/3 执行 | 6 条（3 Pre + 3 Post） | 3 条，sequence 1–3 |
| run 3 | 18:20 | `01a22daf-81c0-7082-87b0-ba613a4a90c1` | 26,707 | 0 | 3/3 执行 | 6 条（3 Pre + 3 Post） | 3 条，sequence 1–3 |

断言脚本 `fix-r1-03-verify.mjs` 对 run 2、run 3 各跑出 **28/28 PASS，exit 0**
（两份输出除无差异内容外逐字一致，故 SHA-256 相同，见 §8.5）。逐项结论：

1. **session_id**：原始 payload 6 条共用唯一 session_id，与 run 日志头的 session id 一致；
   3 条 store 事件的 session_id 全部等于该值；`session_quality: 'exact'`。
2. **tool_use_id**：Pre 侧 3 个互不相同的 `tool_use_id`（`exec-<uuid>` 形）；Post 侧集合与顺序
   与 Pre 完全一致（每对 Pre/Post 同 id 配对）；store 的 `tool_call_id` 集合与之 1:1、无重复。
   Run 2：`exec-6a0f2227-…`（pwd）、`exec-86cfec2b-…`（ls）、`exec-e5755120-…`（cd 复合）；
   Run 3：`exec-57d5f279-…`、`exec-2d2128e4-…`、`exec-3e27a18c-…`（同顺序）。
3. **cwd**：6 条原始 payload 均带字符串 cwd；每对 Pre/Post 的 cwd 相同；store 事件的 cwd
   与对应 Pre 的 cwd 逐项相等，`cwd_status: 'resolved'`。3 条事件的 cwd 均为
   `/tmp/p035-fix-r1-03-live/proj`——hook 上报的是调用执行时的 cwd（`cd sub && pwd`
   的调用本身起于 proj，cd 发生在命令内部），不是命令执行后的 cwd；与 T008 合成样本一致，
   不是 live 偏差（见 §8.6 已知局限）。
4. **Pre/Post 事件关系**：每真实调用恰好 1 个 Pre + 1 个 Post；Post 携带 `tool_response`
   （真实执行观测）；Post 不新建事件——3 次调用只产 3 条 store 事件，ONE-CALL-ONE-EVENT
   在真实 hook 路径上成立。
5. **每个真实 shell 调用只产生一条记录**：store 恰好 3 行，sequence 严格 1–3，无重复
   `tool_call_id`。
6. **命令没有被改写**：Pre 的 `tool_input.command` 与预期命令（`pwd` / `ls` /
   `cd sub && pwd`）逐条 SHA-256 比对一致（前 12 位 `a1159e9df367` / `c7b68ac37f36` /
   `97558aa6b1b2`，与 T008 合成样本的哈希一致，证明调用未变）；模型实际执行的命令与
   run 日志的 exec 行一致。
7. **不产生原始命令和输出泄漏**：store 事件键集合不含 `command_text` / `stdout` /
   `stderr` / `env` / `prompt` / `transcript`；复合命令原文 `cd sub && pwd` 在 store
   文本中 0 次出现；除 `command_kind`/`command_family` 分类标签外，无任何事件值等于任一
   预期原始命令。`tool_name` 实测为 `Bash`——与适配器 `CODEX_SHELL_TOOLS` 接受值一致，
   无需修代码。
8. **分析器交叉核对**：把两轮 live 事件分别喂给冻结分析器（`evidence/test-logs/fix-r1-03-analyzer.log`），
   各得 2 transitions（均为 SAME_DIR）+ 0 findings——与 T008 合成样本的预期（2 transitions + 0
   findings）完全一致，无假 finding。

### 8.5 证据文件与哈希

`.log` 文件受 `.gitignore` 的 `*.log` 约束，仅存磁盘、不入 commit；原始 payload 日志含原始命令与
输出，仅存 `/tmp`、不入 commit。以下哈希为实测值：

```text
evidence/test-logs/fix-r1-03-run1.log          c59446ba03da4f3b917f1194e2bb24c1d001978ac842837865c9684526bc850b  (2,958 B)
evidence/test-logs/fix-r1-03-run2.log          f6383e651bd8e0f1603738ddad7ff533fe82a97259e4128e0ab8058d393691da  (3,172 B)
evidence/test-logs/fix-r1-03-run3.log          c75d441b8a742f942ba458112f93b960f19deaa7fceafbc9ac439371ff18a46d  (3,168 B)
evidence/test-logs/fix-r1-03-verify-run2.log   f75b446397f0ab1fd61c810e8df2aee3c8ed48e751dc9eae90d0f80e9a634340
evidence/test-logs/fix-r1-03-verify-run3.log   f75b446397f0ab1fd61c810e8df2aee3c8ed48e751dc9eae90d0f80e9a634340  (与 run2 输出逐字一致)
evidence/test-logs/fix-r1-03-analyzer.log      6d03eef9e94379071f6cb04543ba6647e328d21ae807e32bbfb527c3b6a60548
/tmp/p035-fix-r1-03-live/raw-hook-payloads-run2.jsonl  9a7930bec4eec5f69f0d31aedd76224c493e2319c30b2cb7c378693b5189ea0e
/tmp/p035-fix-r1-03-live/raw-hook-payloads-run3.jsonl  fc4fb4d18e716ef1ed729e633808f0b1e758fe4fbf058fab6bdb913c4770dad2
/tmp/p035-fix-r1-03-live/store-run2/events.jsonl      506a1469371c24399f20dbc2ddea9d2dffc154f223bf5dbefe9fd3a803ea1bc2  (1,885 B)
/tmp/p035-fix-r1-03-live/store-run3/events.jsonl      302c5e9700dee97ebcd5c3d24581816e5761422dae66d9081b7c90590f1c7184  (1,885 B)
```

入 commit 的证据：本文件 §8、`evidence/adapters/fix-r1-03-hook-wrapper.mjs`、
`evidence/adapters/fix-r1-03-verify.mjs`。核实（本分支实测）：`npm run typecheck` exit 0；
`npm test` 475/475 pass、0 fail；`npm run build` exit 0。

### 8.6 已知局限与环境恢复

- `exit_code` / `duration_ms` 仍为 null：Post 是 no-op（one-call-one-event，append-only store
  无按 `tool_call_id` 更新），属 `src/adapters/codex.ts` 头注释已披露的已知局限，非本次新发现。
- 事件 cwd 是调用执行时的 cwd：`cd sub && pwd` 的事件 cwd 仍为 proj（命令内部 cd 不改变 hook
  上报的 cwd）；冻结分析器据此得 SAME_DIR、0 findings，与 T008 合成预期一致。
- 临时环境改动已恢复：`~/.codex/hooks.json`（用户作用域探针 hook）已删除并核实不存在；
  `~/.codex/config.toml` 未改；`/opt/hatch-image/bin/` 未动（镜像仍缺 host，宿主靠
  `~/workspace/codex-bin/` 副本提供）；未碰 Sam 的电脑、账号或配置。
- `/tmp` 原始 payload 日志与探针项目为当次会话内有效（VM 层 /tmp 不跨会话共享），复核请以本文件
  §8.5 的哈希与磁盘日志为准；原始命令/输出永不入 commit。
- Windows：WINDOWS_NOT_TESTED（本卡只在 Linux VM 实测）。
