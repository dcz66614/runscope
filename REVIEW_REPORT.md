# P035 RunScope — T013 独立代码审查报告

- **任务：** P035-T013｜独立代码审查与定向修复（审查部分；修复由另派会话完成）
- **审查员：** 独立审查会话（全新会话，与之前所有施工会话独立）
- **审查对象：** `~/workspace/projects/P035-runscope/`，分支 `t013-review`
- **BASE_COMMIT：** `8e97fec34490fa232952e9bee9f14f55b08b888c`（"P035-T012-FIX-01b"，main 当前 HEAD）
- **审查日期：** 2026-11-30（UTC）
- **规格依据：** `PROJECT_BOOK.md v1.0.0`、`IMPLEMENTATION_PLAN.md v1.0.0 §5（P035-T013）`

## REVIEW: P0 0 项 / P1 4 项 / P2 9 项

| 级别 | 数量 | 状态 |
|---|---|---|
| P0（错误行为/数据丢失/隐私泄露/安全问题，必须修） | 0 | — |
| P1（违反规格或验收口径、可能误报/漏报、安装器破坏用户配置风险，必须修） | 4 | 全部 OPEN，见 F-01～F-04 |
| P2（文档/文案/小瑕疵/可观察但无害，登记） | 9 | 全部登记，见 F-05～F-13 |

**P1 清单（逐项）：**

- **F-01** — `writeFileAtomic` 在 Windows 路径上必然算错目录与临时文件名（`src/store/jsonl.ts:204-205`）：Windows 下全部原子写（config/index/export/prune）失效。
- **F-02** — `timeline --last N` 先切片后分析，跨切片 finding 静默丢失，同一 store 下 timeline 与 report 结论不一致（`src/cli.ts:765-787`）。
- **F-03** — OpenCode 安装路径在实测的 OpenCode 1.19.6 上不工作：裸 copy 到 `.opencode/plugins/` 不被自动发现，且插件头文件写的配置键/形态与 1.19.6 实际解析规则不符（`src/cli.ts` `cmdInstallOpencode`、`integrations/opencode/runscope.plugin.ts:7-15`）。
- **F-04** — `uninstall` 无条件删除 `.opencode/plugins/runscope/index.ts`，不校验内容、不确认，会删掉用户自己写的同名插件（`src/cli.ts:715`）。

**P2 清单（仅标题）：** F-05 report 行 "1 sessions" 单复数；F-06 `init` 静默覆盖损坏/无效 config 且无备份；F-07 `exec` 信号杀死的子进程返回 127 并误报 "command not found"；F-08 config `analysis.*` 阈值被校验却从不被消费；F-09 仅缺 `tool_use_id` 时 session_quality 被降为 `inferred`，与 `types.ts` 定义矛盾；F-10 HTML 首行无条件标 `SESSION_ANCHOR`；F-11 `export --redact` 在 Windows 下漏脱敏 `cwd_key`；F-12 README 过时、缺 `PRIVACY.md`/`LIMITATIONS.md`；F-13 Codex hook 写 store 失败时静默丢失事件。

**总体结论：核心规则、隐私门禁、适配器不变式、性能修复均经亲自复核成立；424 测试全过；但 4 项 P1 必须修复后才能进入 T014 发布冻结（其中 F-02、F-04 影响 Linux 默认路径；F-01 影响任何 Windows 声明；F-03 影响 OpenCode 适配器的可用性声明）。无 P0。**

> 审查独立性声明：本报告所有关键结论均由审查员亲自从源码、命令复核得出，未照抄工人自述。每个数字均为本会话实跑命令的输出；复现命令与日志路径见 §1 与各 finding。

---

## 1. 验收命令（真实运行）

工作区 `~/workspace/projects/P035-runscope/`，分支 `t013-review`（自 BASE_COMMIT 建出）。计划书写作 `npm test -- --run`，本仓库用 `node:test`，以 `npm test` 全量为准。

| # | 命令（exact command） | exit_code | 日志 |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | `evidence/test-logs/t013-typecheck.log` |
| 2 | `npm test` | 0 | `evidence/test-logs/t013-test.log` |
| 3 | `npm run build` | 0 | `evidence/test-logs/t013-build.log` |
| 4 | `node evidence/performance/measure-performance.mjs` | 0 | `evidence/test-logs/t013-perf-warm.log` |
| 5 | `node evidence/performance/measure-first-append.mjs` | 0 | `evidence/test-logs/t013-perf-first-append.log` |
| 6 | `node /tmp/t013-probe/probe.mjs`（审查探针，见 §8） | 0 | `evidence/test-logs/t013-cli-probes.log` |
| 7 | 冷路径 repo-root 探针（10 + 5 次全新 `node` 进程） | 0 | `evidence/test-logs/t013-cold-reporoot.log` |
| 8 | OpenCode 插件发现规则探针（`opencode debug config` / `serve`，无模型调用） | 0 / 124（超时，见 F-03） | `evidence/test-logs/t013-opencode-discovery.log` |
| 9 | `node dist/cli.js doctor --store-dir /tmp/t013-doc` | 0 | `evidence/test-logs/t013-doctor.log` |

**TEST_SUMMARY：424 passed / 0 failed**（`node:test`：`ℹ tests 424 / pass 424 / fail 0`，耗时约 15.4 s）。Node v24.22.1，npm 10.9.4。

注：性能脚本会覆写 `evidence/performance/results.json` 与 `first-append-results.json`；复核后已用 `git checkout --` 恢复原文件（分支内仅 `REVIEW_REPORT.md` 为新增文件；其余工作区文件零修改，`git status` 除 gitignored 日志外干净）。OpenCode 发现探针的命令与输出原文见 `evidence/test-logs/t013-opencode-discovery.log`（会话工具输出的逐字转录；探针目录 `/tmp/t013-oc-probe` 因 VM 服务重启后 `/tmp` 命名空间回收而丢失，结论以日志为准）。

---

## 2. 审查覆盖率（逐文件）

产品源码 14 个文件 + OpenCode 插件 + 全部测试与 fixture 均已审读；无未审产品文件。

| 文件 | 行数 | 已审 | 结论 |
|---|---|---|---|
| `src/core/types.ts` | 388 | ✅ | 冻结契约完整；见 §3.1（F-09 术语问题除外） |
| `src/core/analyzer.ts` | 377 | ✅ | 两规则与 §3.5 一致；见 §3.1 |
| `src/core/transition.ts` | 167 | ✅ | 优先级与余项 SIBLING 与任务卡一致；见 §3.1 |
| `src/core/command-classifier.ts` | 294 | ✅ | 严格形式与大小写口径符合 §3.5；见 §3.1 |
| `src/core/path-normalize.ts` | 241 | ✅ | `path.relative()` 包含、Windows key 正确；见 §3.1 |
| `src/core/repo-root.ts` | 389 | ✅ | 64 层 walk、bare/指针/权限 fail-closed；见 §3.1 |
| `src/store/jsonl.ts` | 884 | ✅ | 门禁、原子写、FIX-01/01b；**F-01**；见 §3.3、§7 |
| `src/store/config.ts` | 89 | ✅ | 校验严格；**F-08**（死旋钮） |
| `src/store/retention.ts` | 231 | ✅ | prune 逐字保留、删后重建 index；见 §3.3 |
| `src/adapters/codex.ts` | 571 | ✅ | 一次调用一个事件全链路成立（实测）；见 §5 |
| `src/adapters/opencode.ts` | 380 | ✅ | 一次调用一个事件、session 恒 null、只读；见 §5 |
| `integrations/opencode/runscope.plugin.ts` | 99 | ✅ | 只注册 `create.before`；**F-03**（安装形态） |
| `src/cli.ts` | 1132 | ✅ | 安装合并/备份/幂等成立；**F-02、F-04、F-05、F-06、F-07** |
| `src/report/html.ts` | 282 | ✅ | 转义、脱敏、零远程资源；**F-10** |
| `src/report/timeline.ts` | 144 | ✅ | §5.3 格式、无 ANSI/红色；"1 session(s)" 是 `(s)` 写法，非缺陷 |
| `tests/`（全部 15 个测试文件 + `fixture-loader.ts` + `tests/oracle/oracle.ts`） | — | ✅ | 见 §9；oracle 独立性有守卫测试 |
| `fixtures/traces/`（40 组）+ `tests/fixtures/report/events.json` | 40 + 1 | ✅ | 全部固定、`synthetic: true`；见 §9 |

未逐行审读：`evidence/adapters/opencode-live-probe/proj/.opencode/node_modules/`（63 MB 第三方依赖，未入 git，仅为 T009 探针装的 `@opencode-ai/plugin` SDK；产品代码不依赖它）与 `node_modules/`。`TEST_REPORT.md`、`docs/TEST_MATRIX.md`、`evidence/adapters/*.md` 已全文核对。

文件哈希见附录 A（`src/`、`tests/`、`integrations/` 共 32 个文件，`git ls-files` 清单的 SHA-256）。

---

## 3. 核心实现审查（必审清单 §1）

### 3.1 `types.ts` — 冻结契约遵守 ✅（除 F-09 外）

- Event/finding/config 三 schema 与产品书 §7 一致；`execution_id` 必填、`os_pid` 仅实测 PID、`session_quality` 四值、`FORBIDDEN_PERSISTED_FIELDS` 六字段齐全；`capture.*` 三开关在类型层冻结为字面量 `false`。
- `RULES` 是唯一规则常量来源：`analyzer.ts:238-239` 与 `html.ts:207-208` 均引用 `RULES`，未见散落字面量阈值。`isReliableSessionQuality` = `exact`/`inferred`，与 §3.5 一致。
- 唯一问题：**F-09**（P2）——`inferred` 的类型注释（`types.ts:39`）定义为"session id derived from a documented, deterministic link"，但 `codex.ts:341` 在仅缺 `tool_use_id` 时也降为 `inferred`，而此时 session_id 本身就是适配器直接提供的。无行为影响（分析器对两者同等对待），属术语/注释矛盾。

### 3.2 `analyzer.ts` — 两规则与产品书 §3.5 一致 ✅

亲自逐行核对并结合测试与探针验证：

- **CD_NOT_PERSISTED**：仅 `CD_INTENT` 事件与其**立即后继**比较 `cwd_key`（`analyzer.ts` `findingsForReliableGroup`），任一 cwd 为 null 即 fail-closed 不发 finding；witness 恰为 `[cd, next]` 两事件；severity `warning`。与 §3.5 A 一致。`1×cd + 1×pwd` 边界在 T008-FIX 证据与本审查探针 G 中均为真阳性。
- **PATH_PROBE_LOOP**：仅可靠 session 组；最大连续 probe run 内滑动 `minProbes=3` 窗口、同 `cwd_key`、首尾 ≤90 s，命中第一个满足窗口即停，**每 run 恰一 finding**；witness 恰为窗口内 3 事件。与 §3.5 B 一致（"最近连续"读作 run 内滑动窗口；oracle 采用同一读法并独立实现，见 §9）。
- **session 级 finding 仅限可靠 session**：`groupKeyForEvent` 把无可靠 session 但有 `workspace_id` 的事件归入 workspace 组，只算 transition、不产生 finding；既无 session 又无 workspace 的事件不参与 transition/finding 计算（`transition` 记 UNRESOLVED 的语义由"无 TransitionRecord"实现，与 T006 卡原文一致）。
- **REPO_SWITCH / ANCHOR_RETURN 不发 finding**：分析器只发出 `CD_NOT_PERSISTED` 与 `PATH_PROBE_LOOP` 两种 finding；前两者仅以 transition 形式记录。符合 §3.5 C"只记录事实，不自动判为错误"。
- 排序防御：输入副本按 `(timestamp, sequence)` 排序，不改输入；不可解析时间戳按 epoch 0 处理（fail-closed 的排序回退，非第二日期解析器）。
- 锚点：每组首个非空 cwd；显式 `workspaceRoot` 覆盖全部组，与 §3.4 一致。CLI 只取 `workspace_roots[0]`（`cli.ts` `loadEventsForTimeline` / `cmdReport`），多根配置下其余根被忽略——属配置语义未文档化的小缺口，记入 F-08 修复卡一并处理，不另立 finding。

### 3.3 `transition.ts` — 优先级 ✅

优先级与任务卡逐字一致：`REPO_SWITCH`（双 repo_root 非空且不同，按 key 比）> `ANCHOR_RETURN`（下一 cwd 是锚点且上一 cwd 不是；上一 cwd 为 null 时也算 return——锚点优先于 UNRESOLVED 是任务卡明示的顺序）> `UNRESOLVED`（任一 cwd 为 null）> `SAME_DIR` > `DESCENDANT` > `ANCESTOR` > `SIBLING`（余项全覆盖，无 `UNRELATED` 值；模块头有书面决策说明）。包含判断一律经 `getRelativePath`（`path.relative()`），无字符串前缀判断。`shareParentDirectory` 仅供测试命名原型 SIBLING，不参与分类。

### 3.4 `command-classifier.ts` — 严格形式与大小写口径 ✅

- PATH_PROBE 仅限无参数的 `pwd` / `pwd -P` / `Get-Location` / `gl` / `ls` / `dir` / `Get-ChildItem`；带参、复合语法一律 `UNKNOWN`/`OTHER`，fail-closed。
- CD_INTENT 仅限 `cd <literal>` / `cd -- <literal>` / `Set-Location|Push-Location <literal>`；字面路径拒绝引号、`%VAR%`、`~`、glob/管道/重定向等；`cd -- -weird` 的前导 `-` 例外处理正确。
- 大小写：POSIX 词（`pwd`/`ls`/`dir`/`cd`）大小写敏感（`PWD` 不认）；PowerShell 名（`Get-Location`/`gl`/`Get-ChildItem`/`Set-Location`/`Push-Location`）大小写不敏感、返回规范拼写。口径在模块头书面说明，与任务卡一致。`dir` 在 POSIX 按大小写敏感处理是 fail-closed 选择（`DIR` 在 CMD 下本是合法探测，但分类器无法从字符串知 shell），已文档化，不作 finding。
- 审查中发现一处重复注释：`leadingWord` 的文档注释在 `command-classifier.ts:107-122` 连续出现两次（同一段文字粘贴重复）。纯注释重复，无行为影响，记入 F-12 修复卡顺带清理，不另立 finding。

### 3.5 `path-normalize.ts` + `repo-root.ts` ✅（除 F-01 的相邻文件问题外）

- `resolveCwd`：`path.resolve()` → `realpathSync`（symlink）→ 目录检查；失败返回 null + status（ENOENT/ENOTDIR→`missing`、EACCES/EPERM→`denied`、其余→`invalid`）；文件非目录判 `invalid`。`makeCwdKey`：Windows 去 `\\?\` 前缀 + 小写 + 去尾部分隔符，POSIX 保持大小写。`getRelativePath` 以 `path.relative()` 判定包含，跨盘/UNC 无相对路径返 null。
- `repo-root.ts`：向上 walk，`.git` 目录须含 `HEAD` 文件才认；`.git` 文件须 `gitdir:` 目标存在且为目录，损坏指针直接 `unavailable`（不向外层 repo 穿透）；`GIT_DIR`/`GIT_WORK_TREE` 非空即 `unavailable`；bare repo（HEAD + `objects/` + `refs/`）判 `unavailable`；64 层上限计数核对无误（cwd 本身 + 64 层父目录，`parentsExamined > 64` 时停）。`timed_out` 仅在调用方传 `timeoutMs` 时产生。Windows 文件系统行为为 `WINDOWS_NOT_TESTED`（纯字符串逻辑经 fake fs 测试），如实标注。
- **T004 遗留 `writeFileAtomic` 字符串切分问题仍在**，但位置不在本文件而在 `src/store/jsonl.ts:204-205`：见 **F-01（P1）**。`src/cli.ts:182` 的 `writeFileAtomicLocal` 用 `dirname` + `split(/[\\/]/)` 做了正确实现，可作修复参照。

---

## 4. 隐私审查（必审清单 §3）

### 4.1 `src/store/jsonl.ts` — 门禁 ✅、原子写 ❌（F-01）、index 种子边界 ✅（已披露）

- **禁用字段门禁（亲自复核）**：`appendEvent`/`appendFinding` 写前双重检查——顶层键（`findForbiddenPersistedFields`）+ 序列化文本扫描（`scanSerializedForForbiddenFields`，仅匹配 `"field":` 键形）；违规抛 `ForbiddenFieldError`，拒绝写入、不静默剥离。`readJsonlFile` 读盘时含禁用字段的行按损坏行跳过并计数。`exportRedacted` 导出时逐条重检，违规行跳过计数。
- **全仓库扫描（亲自跑）**：`grep -rn '"command_text"\s*:\|"stdout"\s*:\|"stderr"\s*:\|"transcript"\s*:\|"prompt"\s*:' src tests fixtures integrations evidence/adapters/*.jsonl evidence/environment/` —— 命中仅 `jsonl.ts` 内两处文档注释；`"env":` 作 JSON 键仅出现在 `tests/unit/privacy.test.ts:202` 的故意脏行字符串（测试输入，非落盘数据）。样本文件 `evidence/adapters/codex-hook-samples.jsonl`、`opencode-samples.jsonl`、`tests/fixtures/report/events.json` 中六个禁用字段作键出现 **0 次**。
- **原子写**：`writeFileAtomic` 用 tmp + rename，失败清 tmp；但路径切分写死 `/`，见 **F-01**。
- **FIX-01/FIX-01b 复核**：增量 index（每 append 只重写小 index 文件，失败则失效缓存、下次全量重建）、种子读盘（`isValidStoreIndex` 严格校验 version/非负整数/字符串时间戳，失败回退全量扫描）、prune 后重建 index（`retention.ts:211`）均与代码一致。单写者假设在模块头与 `readIndex` 注释中**明确披露**，且仓库内唯一的 JSONL 重写者就是 `pruneStore`（已重建 index）；除 `jsonl.ts` 外无其他文件写 `events.jsonl`/`findings.jsonl` 内容（`cli.ts:280` 仅在缺失时建空文件）。跨进程 append 的 sequence 竞态同样已披露。结论：**种子信任边界成立于单写者假设之下，且假设已被书面披露并由代码保证（prune 路径）；不作 finding**，见 §10。
- **其余**：`sequence` 由 store 在进程内队列中单调分配；损坏行跳过计数、永不导致整库不可读；`deleteAllData` 只删自有文件与 `.*.tmp-*` 残留，`includeConfig` 默认 false；`exportRedacted` 的 `--redact` 在 Linux 下实测有效（T012 日志 + 本审查探针 E 节的红action路径一致）。Windows 下 `cwd_key` 脱敏缺口见 **F-11（P2）**。

### 4.2 `src/report/html.ts` — 转义、脱敏、零远程资源 ✅（除 F-10 外）

- 全部动态字段经 `escapeHtml`（`&<>"'` 五项）；证据值先 `formatEvidenceValue` 再转义；`home` 前缀替换为 `~`。模板内无 `<script>`、无 `<link>`、无任何 `http(s)://` 引用（`grep` 零命中）；样本报告 `evidence/report-sample.html` 中 `http` 出现 0 次。正常 transition 永不标红（仅 finding 卡片用 amber）；规则阈值读 `RULES`。
- 唯一问题：**F-10（P2）**——时间线首行无条件标 `SESSION_ANCHOR`（`html.ts:151`），workspace-only 或未分组事件的首行也会被标成会话锚点；`timeline.ts` 按组标注是正确的。

### 4.3 `src/cli.ts` export --redact ✅（除 F-11 外）

`export --redact` 走 `store.exportRedacted`，逐条重检 + home 前缀替换；`--redact` 与否均不导出禁用字段。见 F-11（Windows `cwd_key` 大小写问题）。

---

## 5. 适配器审查（必审清单 §2）

### 5.1 Codex（`src/adapters/codex.ts`）✅

- **一次调用一个事件（亲自端到端实测，探针 G）**：真实 hook 入口 `node dist/adapters/codex.js` + 真实 store，同一 `tool_use_id` 的 Pre 与 Post 各一次 → `events.jsonl` 恰 1 行；Pre/Post 均 exit 0、stdout 0 字节；事件字段 `session_quality=exact`、`tool_call_id=call_live_1`、`os_pid=null`、`exit_code=null`、`command_kind=PATH_PROBE`。Post 为解析后 no-op；无对应 Pre 的 Post 也不建事件；进程内 tracker 已删除（每次 hook 调用是独立进程，tracker 在真实路径上永远配对不到东西——注释论证成立）。
- **tool_use_id 缺失推断**：缺失时 `tool_call_id=null`、session 在场则 quality 降为 `inferred`（`codex.ts:341`，测试 `codex-adapter.test.ts:246` 断言该行为）；不发明 id、不尝试配对。术语问题见 F-09。
- **只读**：入口永不返回 `permissionDecision`/`updatedInput`、永不写输入对象、exit 0 且 stdout 为空；唯一写操作是向自有 JSONL append。`exit_code`/`duration_ms` 解析后丢弃（append-only store 无按 `tool_call_id` 更新操作）——模块头书面说明，属已披露的已知局限，不作 finding。
- **隐私**：命令只进 `classifyCommand`（内存）即丢弃；`tool_response` 只读 `exit_code` 数值；事件经 `findForbiddenPersistedFields` 自检。
- **live 0 hook 事件**：文档如实写明（模块头 + `evidence/adapters/codex-live-check.md` + `TEST_REPORT.md §6`），未写成已验证。复测仍 OPEN（外部依赖：本 VM 缺 `codex-code-mode-host`），见 §8。

### 5.2 OpenCode（`src/adapters/opencode.ts` + 插件）✅ 代码 / ❌ 安装形态（F-03）

- **一次调用一个事件**：仅 `create.before` 建事件；`handleOpenCodeShellHook` 对任何其他 hook 名返回 no-op；未注册 `tool.execute.before/after`（会二次计数）。`ShellCreateBefore` 无 completion hook，故无第二事件可抑制——论证成立。
- **session 恒 null**：`session_id` 恒 null，quality 为 `workspace`（有 workspaceId）/`unknown`；任何 `sessionID`/`session_id`/`pid` 杂散字段被刻意忽略（未评审的 session 链接不予信任）；分析器因此永不对 OpenCode 事件发 session 级 finding（测试断言覆盖）。
- **只注册 `create.before`**：插件（`runscope.plugin.ts`）只调用一次 `ctx.shell.hook("create.before", …)`；输入对象永不赋值；store 失败时 handler 返回 `ignored` 而不抛错（不阻塞 shell 创建）；无 storeDir 时仅警告一次、事件照建不落盘。
- **live 0 hook 事件 + 插件未被 import**：文档如实写明 LIVE_CHECK: FAILED（模块头 + `evidence/adapters/opencode-live-check.md` + `TEST_REPORT.md §6`），未写成已验证。但**未被 import 的原因**本审查已进一步查明，见 **F-03（P1）**。

### 5.3 F-03 的查明过程（T009 复核项，本审查新增证据）

任务要求"对照官方文档发现规则查明（只读文档/代码，不重跑 240 秒模型调用）"。本审查未重跑 `opencode run`；所用手段均为本地已安装的 OpenCode 1.19.6 自身的只读诊断（`debug config`）与一次 15 秒 `serve`（无模型调用，T009 同款探针形态），另加二进制字符串取证：

1. **目录形态不是原因**：T009 探针用 `.opencode/plugins/runscope-live/index.ts`；OpenCode 二进制内置帮助文本写明 "Add `.ts` files to `.opencode/plugins/` for event hooks"（复数目录名），与文档引用一致。
2. **裸 drop-in 不被自动发现（新证据）**：在 `/tmp/t013-oc-probe/proj` 放置同款插件（模块顶层写日志行）后，`opencode debug config`（cwd=探针项目）解析结果为 `"plugin": []`——目录存在但未注册。结合 T009 的 5 次运行 0 次 import，结论是：**1.19.6 不自动发现裸 `.opencode/plugins/` 目录**。
3. **声明键是 `plugin`（单数），不是插件头文件写的 `plugins` 数组**：在项目 `opencode.json` 写 `"plugin": ["./.opencode/plugins/runscope-live"]` 后，`debug config --pure` 解析出 `"plugin": ["file:///tmp/t013-oc-probe/proj/.opencode/plugins/runscope-live/index.ts"]` 及 `plugin_origins: [{spec, source: opencode.json, scope: "local"}]`——目录形态本身可被解析为 `index.ts`，键名与条目形态（字符串路径）与插件头文件（`runscope.plugin.ts:7-15`）写的 "`plugins` 数组 + `{\"package\": ..., \"options\": ...}` 对象"不符。
4. **声明后加载仍挂起（根因未定，OPEN）**：去掉 `--pure` 后，`debug config` 在加载配置后挂起 ≥25 秒（两次，timeout 124），`serve`（15 秒）停在全局配置加载后、未达 listening；两种插件变体（`Plugin.define` + SDK import、plain object 无 SDK import）的模块顶层日志行均未出现，即**模块一次也未被 import**。挂起发生在 import 之前（与插件文件内容无关），疑似插件解析/安装环节在本 VM 阻塞；未进一步用网络/安装追踪定位，列为外部待查项，不归咎于产品代码。
5. **结论**：T009"插件未被 import"的原因已查明一半——**安装形态错误（缺声明）是主因**；声明后的挂起是第二道未解问题。产品 `install opencode`（只 copy 文件、不写配置）装出的插件在 1.19.6 上必然不加载，故 F-03 定为 P1。修复卡见 §11。

---

## 6. 安装器与 CLI 审查（必审清单 §4）

逐条命令在临时目录实跑（探针日志 `evidence/test-logs/t013-cli-probes.log`；探针目录 `/tmp/t013-probe`，未动真实 `~/.codex`、`~/.config`）：

| 命令 | 结论 |
|---|---|
| `init` | ✅ 建 config + 空 JSONL；二次 init 保留既有 config；但 **F-06**（损坏/无效 config 静默覆盖、无备份） |
| `doctor` | ✅ 5 项检查（Node≥24、store 可写、git、适配器文件存在、权限）；探针环境全过 |
| `install codex` | ✅ 只合并自有条目（纯函数 `mergeCodexHooksConfig`）、改前备份（`*.runscope-bak-<timestamp>`，同秒加后缀）、幂等（二次安装零改动）、形状异常拒写并给手动指引；测试覆盖备份/幂等/拒绝路径 |
| `install opencode` | ❌ **F-03**：copy 文件即完成，不写任何配置声明；且拒绝覆盖已有插件（与 uninstall 的无条件删除不对称，见 F-04） |
| `uninstall` | 部分 ✅：Codex 侧只删自有条目、保留用户条目、空组删除、`--restore` 可恢复备份、非 TTY 下默认不恢复；❌ **F-04**（OpenCode 侧无条件删除任意同名文件）；`hooks.json` 非法 JSON 时直接 return 1，插件删除被跳过（顺序问题，记入 F-04 修复卡） |
| `timeline` | ✅ §5.3 格式、无 ANSI/红色；❌ **F-02**（先切片后分析，finding 丢失）；"1 session(s)" 是 `(s)` 写法，非缺陷 |
| `report` | ✅ 全量分析、HTML 正确；❌ **F-05**（"1 sessions" 字面单复数，探针 B1 输出原文） |
| `export` | ✅ `--redact` 有效、禁用字段重检；**F-11**（Windows `cwd_key`） |
| `prune` | ✅ 仅删过期有效事件、损坏行逐字保留、删后重建 index；`retention_days=0` 停用 |
| `data delete` | ✅ 须 `--all` + 交互输入 `DELETE` 或 `--yes`；非 TTY 且无 `--yes` 时 EOF 按空答案处理、拒绝删除（`askLine` 的 EOF 回退是 fail-closed 的）；config 默认保留 |
| `exec` | ✅ 真实 PID 与退出码透传（探针 F2：`exit 3` → 3，`os_pid=3744`，事件落盘）；❌ **F-07**（信号杀死时返 127 并误报未找到命令） |

补充核对：`buildCodexHookCommand` 用 `quoteArg` 转义；`isRunScopeHookCommand` 要求同时含 `RUNSCOPE_STORE_DIR` 与 `adapters/codex.(ts|js)`；`mergeCodexHooksConfig` 在 `hooks.<event>` 非数组、`hooks` 非对象、根非对象时拒写；`backupFile` 同秒冲突加序号后缀；`findLatestBackup` 用 `split('/')` 取 basename——Windows 反斜杠路径下会算错（与 F-01 同族，记入 F-01 修复卡一并修）。

---

## 7. 性能修复复核（必审清单 §5）

- **FIX-01 / FIX-01b 代码复核**：增量 index、种子读盘（严格校验 + 回退全量扫描）、prune 后重建 index、失败写 index 不丢已 append 记录且失效缓存——均与代码一致（见 §4.1）。
- **独立重跑（本审查实测）**：
  - `measure-performance.mjs`：warm capture p95 **0.959 ms**（n=2000，mean 0.507，p99 1.767，max 4.978），阈值 10 ms，**PASS**。分析器 40 轨迹 p95 0.101 ms。
  - `measure-first-append.mjs`：首次 append p95 **0.971 ms（2000 事件）/ 3.353 ms（5000）/ 1.523 ms（10000）**，阈值 10 ms，**PASS**（5 样本，p95 即 max）。
  - 与 FIX-01b 宣称值（warm 1.06 ms；首次 1.12/2.41/1.20 ms）同一量级，结论一致。
- **`TEST_REPORT.md` 原 FAIL 记录未被改写**：`git log -- TEST_REPORT.md` 仅三提交（T012、FIX-01、FIX-01b）；原文 §7 "STATUS: FAIL"、§3a 11.304 ms、§6 两项 LIVE_CHECK: FAILED 均原样保留；Appendix A/B 均为追加（各带 scope note 声明"原文 preserved verbatim"）。✅
- **T012 O-3（冷路径 repo-root p95 未测）**：本审查已补测并**关闭**（见 §8）：60 层深路径、`.git` 在顶层，全新进程每次调用 3.559–4.136 ms（n=10，p95≈4.14 ms）；无 git 深路径走至根 1.335–1.671 ms（n=5）；目标 <100 ms，**PASS**。日志 `evidence/test-logs/t013-cold-reporoot.log`。
- **5000 规模 26.886 ms 单样本毛刺**：已在 Appendix B（行 355）披露为单样本调度/GC 尾、未隐藏；本审查重跑的 5000 规模样本为 [3.009, 3.353, 0.762, 1.181, 0.694] ms，无毛刺复现。维持"已披露、无需处理"的裁决。

---

## 8. 历史遗留复核项裁决（必审清单 §6）

| # | 遗留项 | 裁决 |
|---|---|---|
| 1 | T008 live-hook 待有 code-mode host 的机器复测 | **仍 OPEN（外部依赖）**。本 VM 仍缺 `codex-code-mode-host`（T008 证据）；live 触发 0 次的结论未变。不阻塞终审，但须写进发布局限（`LIMITATIONS.md`，T014）。适配器正确性依据仍是文档 wire format + 合成验证 + 19 个单元测试 + 本审查的真实入口端到端探针（Pre 1 事件 / Post 0 事件）。 |
| 2 | T009 OpenCode 插件未被 import 的原因 | **已查明一半，见 F-03（P1）**：主因是安装形态缺 `opencode.json` 的 `plugin` 声明（裸 drop-in 在 1.19.6 上不被发现）；声明后加载挂起的根因未定，仍 OPEN，需后续以安装追踪定位（不重跑 240 秒模型调用）。 |
| 3a | T010 "1 sessions" 单复数 | **属实，P2（F-05）**：`report` 行字面输出 "1 sessions"（`cli.ts:833`，探针 B1 原文）。timeline 头行是 "1 session(s)" 的 `(s)` 写法，不属此项。 |
| 3b | T010 `timeline --last 30` 只分析切片内事件 | **确认为缺陷，P1（F-02）**：探针 B1/B2 实测，跨切片 finding 会漏（loop 漏 1 条、cd 对漏整条），timeline 与 report 同库不同结论。 |
| 4 | T012 O-3 冷路径 repo-root p95 未测；5000 规模 26.886 ms 毛刺 | **O-3 已关闭**（本审查补测，p95≈4.14 ms < 100 ms，见 §7）；毛刺已披露、无复现，维持原裁决。 |
| 5 | T004 遗留 Windows `writeFileAtomic` 字符串切分问题 | **仍在，P1（F-01）**：`jsonl.ts:204-205` 原样未修；探针 A 以字符串运算复现。 |
| 6a | S0 保留条件：Codex Hooks live 3 次合成调用未验证 | **仍 OPEN（外部依赖）**，同第 1 项。 |
| 6b | S0 保留条件：OpenCode session ID 不可靠（workspace 级时间线） | **按设计关闭**：适配器恒置 `session_id=null` / `workspace`，分析器不发 session 级 finding；文档与代码一致、如实标注，不构成缺陷。后续若 OpenCode 提供可靠 session 关联，需经评审的适配器变更（代码注释已明示）。 |

---

## 9. 测试质量审查（必审清单 §7）

- **Oracle 独立性 ✅**：`tests/oracle/oracle.ts` 头注释明示仅可 import `src/core/types.ts` 与 Node 内置；`tests/oracle/oracle.test.ts:25` 有独立性守卫测试（扫描 import）；本审查 grep 未发现 oracle 对生产 analyzer/transition/path-normalize/repo-root/classifier/store 的 import。Oracle 对两规则是表驱动重实现（与生产实现逐项对照的规则文本一致），不是生产函数的包装。
- **Trace-suite 双重断言 ✅**：`tests/integration/trace-suite.test.ts` 对每条 fixture 同时比对 manifest 期望与 oracle 预测（`findingsMatch` 比 rule + witness ids + evidence），另有跨 session 误报、单次合法检查不告警、持久化文件禁用字段扫描三组专项测试。混淆矩阵实测 **abnormal 20/20、normal 0/20**（测试日志原文 `T007 confusion matrix: abnormal 20/20 hit, normal 0/20 false positives, missed=[NONE], false-positives=[NONE]`）。
- **安装器测试 ✅**：`cli.test.ts` 覆盖 init 二次保留配置、install 合并+备份+幂等、install 拒绝非法 hooks.json、uninstall 仅删自有条目 + `--restore` 恢复、`install opencode` 拒绝覆盖既有插件、data delete 确认门、`exec` 真实 PID/退出码透传。未覆盖的路径正是本报告的 F-04（uninstall 删外来插件）、F-06（init 覆盖损坏 config）、F-02（切片 finding 丢失）——三项均无测试守护，修复卡要求补测试。
- **隐私扫描 ✅**：`privacy.test.ts`（10 测试）+ `store.test.ts`（36 测试）覆盖门禁拒绝、脏行跳过、导出重检、回退测试（损坏 index 回退全量扫描，`store.test.ts:706`）。回退路径有测试守护。
- **Fixtures 固定 ✅**：40 组 fixture 全部含 `synthetic: true`（grep 40/40）；`tests/fixtures/report/events.json` 头部注明"All ids, timestamps and paths are fixed — no randomness, no clock reads"，事件 id 固定（`rep_e01`…），含一处注入 payload 用于断言 HTML 转义。
- **自证风险评估**：未发现"只断言自身输出"的空转测试。唯一接近自证的是 oracle 与 analyzer 对 PATH_PROBE_LOOP 滑动窗口采用同一读法（见 §3.2 说明）；该读法有产品书"最近连续"文义支撑，且 oracle 是独立重实现而非 import 生产函数，风险可接受，不作 finding。

---

## 10. 已审阅并接受的披露与局限（不作 finding）

- 单写者假设（index 种子信任、跨进程 sequence 竞态）：已书面披露，仓库内唯一重写者 `pruneStore` 已重建 index；接受。
- Post hook 的 `exit_code`/`duration_ms` 不回填（append-only store 无更新操作）：已书面披露；接受为已知局限（后续 store 变更再议）。
- Codex `session_quality='inferred'` 降级之外的行为：无影响；术语问题另立 F-09。
- Windows 文件系统行为 `WINDOWS_NOT_TESTED`：如实标注；F-01 的 Windows 缺陷仍须修（与"未测试"不矛盾——代码在该平台是确定性错误，不是未验证）。
- `evidence/` 内 63 MB 未入 git 的探针 `node_modules`（T009 装的 SDK）：仅占磁盘，不入版本库；建议 T014 清理或移出证据目录，不作 finding。
- 性能数字均在共享 VM（6 CPU、负载 ~2）上测得，存在抖动；结论以 p95 < 10 ms 的量级余量（实测 ≤3.4 ms）为准。

---

## 11. Findings 与修复任务卡

约定：每卡含文件、行号、复现步骤、验收标准；修复由独立新会话在独立 worktree 完成，先测后合并。P0/P1 卡为必修；P2 卡登记、可修可不修，但 F-05、F-06、F-11 建议随 P1 同批修（均小）。

### F-01（P1）— `writeFileAtomic` 在 Windows 路径上必然算错目录与临时文件名

- **文件：行：** `src/store/jsonl.ts:204-205`（函数 `writeFileAtomic`）。
- **复现（无需 Windows，字符串运算即证）：**
  ```js
  const targetPath = 'C:\\Users\\sam\\AppData\\Local\\RunScope\\config.json';
  targetPath.slice(0, targetPath.lastIndexOf('/')); // → 'C:\Users\sam\...\config.jso'（原路径去尾字符，非目录）
  `.${targetPath.slice(targetPath.lastIndexOf('/') + 1)}.tmp-…`; // → '.C:\Users\sam\...\config.json.tmp-…'（含反斜杠与冒号，非合法文件名）
  ```
  审查探针 A（`evidence/test-logs/t013-cli-probes.log` §A）原文输出一致：`lastIndexOf("/") = -1`。Node 在 Windows 下 `path.join` 产生反斜杠路径，故 `configPath`/`indexPath`/`eventsPath` 传入的任何目标都会触发。
- **影响：** Windows 下 `saveConfigFile`（`init`）、`rebuildIndex`、`writeIndexIncremental`（每次 append 的 index 写，失败时仅失效缓存、事件本身不丢）、`exportRedacted`、`pruneEventsFile` 的原子写全部走此函数；其中 config 保存与 index 重建失败即抛错，`init` 在 Windows 上无法完成。Linux 不受影响（`/` 路径计算正确）。产品书要求 Windows/Linux 源码兼容（PLAN §0.1 规则 2）。
- **修复卡 P035-T013-FIX-01：**
  - 改 `writeFileAtomic`：用 `node:path` 的 `dirname`/`basename`（或 `split(/[\\/]/)`）替代手写 `lastIndexOf('/')` 切分；参照已正确的 `src/cli.ts:178-196` `writeFileAtomicLocal` 实现。顺带修 `src/cli.ts:552-554` `findLatestBackup` 的 `split('/')` 取 basename（同族问题）。
  - 补单元测试：Windows 风格目标路径（`C:\…\config.json`、UNC `\\server\share\…`）下 `writeFileAtomic` 在 fake fs / 平台参数下算出正确 dir 与 tmp 名；另加 `saveConfigFile` 在 Windows 风格 `dir` 下的回归测试（允许以注入 path 模块或字符串断言方式实现，不要求在 Linux 上跑真实 Windows fs）。
  - 验收：`npm run typecheck`、`npm test` 全过；新增测试在 Linux 上通过；`grep -n "lastIndexOf('/')"` 在 `src/` 零命中（除注释说明外）。

### F-02（P1）— `timeline --last N` 先切片后分析，跨切片 finding 静默丢失

- **文件：行：** `src/cli.ts:765-787`（`loadEventsForTimeline`：`sorted.slice(-last)` 后才 `analyzeEvents(sliced)`）。
- **复现（审查探针 B1/B2，`evidence/test-logs/t013-cli-probes.log`）：** 40 事件 store，session 内 probe loop 在事件 8–10、cd 对在 11–12：`timeline --last 30` 报 `1 finding(s)`（仅 CD），`report` 报 `2 findings`；cd 对在事件 10–11 时：`timeline --last 30` 报 `0 finding(s)`（`Findings: none`），`report` 报 `1 finding`。同一 store、同一规则，两命令结论不同。
- **影响：** `timeline` 是产品书 §5.2/§5.3 的主查看命令；用户用它排障会漏掉真实存在的 loop / cd 未持久化证据；漏报取决于 `--last` 与事件位置，静默且不可预测。违反 §3.5（finding 定义在 session 事件流上，非显示切片上）。
- **修复卡 P035-T013-FIX-02：**
  - 改 `loadEventsForTimeline`：对**全量**事件做 `analyzeEvents`，再对显示做切片（取最后 N 个事件及其关联 transition/finding 行）；finding 列表应以全量分析为准（或明确只展示切片内 witness 完整的 finding 并标注"切片外证据未计入"——二选一，默认前者）。
  - 补测试：在 `tests/integration/cli.test.ts` 加两例——loop 跨切片、cd 对跨切片——断言 `timeline --last 30` 与 `report` 的 finding 数一致。
  - 验收：探针 B1/B2 的两组 store 上 `timeline --last 30` 与 `report` finding 数一致；`npm test` 全过。

### F-03（P1）— OpenCode 安装路径在 OpenCode 1.19.6 上不工作

- **文件：行：** `src/cli.ts` `cmdInstallOpencode`（copy 文件即完成，不写配置声明）；`integrations/opencode/runscope.plugin.ts:7-15`（头注释安装说明）；`src/cli.ts:672`（同款提示语）。
- **复现（本审查实测，无模型调用）：**
  1. 探针项目仅放 `.opencode/plugins/runscope-live/index.ts`（模块顶层写日志，T009 变体 3 同款）：`opencode debug config`（cwd=探针项目）解析出 `"plugin": []`；T009 的 1 次 `run` + 4 次 `serve` 共 0 次 import。
  2. 项目 `opencode.json` 写 `"plugin": ["./.opencode/plugins/runscope-live"]` 后，`debug config --pure` 解析出 `"plugin": ["file://…/.opencode/plugins/runscope-live/index.ts"]`（`plugin_origins` 标 `scope: "local"`）——证明声明键是单数 `plugin`、条目为字符串路径；但去掉 `--pure` 后 `debug config` 挂起 ≥25 秒（两次，exit 124）、`serve` 15 秒未达 listening，模块顶层日志始终未出现（plain-object 变体与 SDK-import 变体均然）。
  3. 插件头文件写的 "`plugins` 数组 + `{\"package\": \"./integrations/opencode\", \"options\": {...}}`" 与第 2 步实测的解析规则不符。
- **影响：** `install opencode` 装出的插件在实测版本上永不加载；产品书 FR-02 / §5.1 的 OpenCode 安装路径名不副实。适配器代码本身无错，错在安装接线与文档。
- **修复卡 P035-T013-FIX-03：**
  - 改 `cmdInstallOpencode`：copy 文件后，在项目 `opencode.json(c)` 的 `plugin` 数组中声明插件路径（字符串形式；缺文件则创建，存在则合并、不覆盖用户已有条目；改前备份原文件，复用 `backupFile`）；同步修正 `runscope.plugin.ts` 头注释与 CLI 提示语中的安装说明（键名 `plugin`、字符串条目）。
  - 查明声明后加载挂起的根因：用 `--log-level DEBUG` + 进程/安装追踪定位挂起环节（疑似插件解析/安装阻塞；不重跑 240 秒模型调用；可在 `serve` 形态下复现）。若挂起是本 VM 环境问题（如安装时网络阻塞），书面记录并给出复测条件；若是插件形态问题（如目录需 `package.json`），一并修正安装形态。
  - 验收：`debug config`（非 `--pure`）在 ≤30 秒内返回且 `"plugin"` 含 RunScope 条目；`serve` 达 listening 且插件模块顶层日志出现（import 证据）；`npm test` 全过；`install opencode` 后 `uninstall` 能干净移除声明（与 F-04 协调）。

### F-04（P1）— `uninstall` 无条件删除同名 OpenCode 插件文件

- **文件：行：** `src/cli.ts:715`（`await rm(pluginPath, { force: true })`，无内容校验、无确认）。
- **复现（审查探针 C）：** 探针项目放用户自写 `.opencode/plugins/runscope/index.ts`（内容 `// USER'S OWN PLUGIN - NOT installed by RunScope`）+ 含用户条目的 `.codex/hooks.json`；`runscope uninstall --no-restore` exit 0，输出 "Removed RunScope OpenCode plugin …"，事后文件**已不存在**，用户 hooks.json 完好。install 侧拒绝覆盖已有插件，uninstall 侧却无条件删除——不对称。
- **影响：** 用户在该路径放的任何自有插件会被一次 `uninstall` 永久删除（无备份、无确认）。符合 P1 定义"安装器破坏用户配置风险"。
- **修复卡 P035-T013-FIX-04：**
  - 改 `cmdUninstall`：删除前校验文件内容确为 RunScope 插件（匹配 `OPENCODE_PLUGIN_ID` / 插件文件特征标记，如 `runscope` id 与 adapter import 行；或校验文件哈希与安装源一致）；非 RunScope 内容时跳过删除并提示手动处理。另修顺序问题：`hooks.json` 非法 JSON 时当前直接 return 1、插件删除被跳过——改为两路独立处理、分别报告。
  - 补测试：外来插件文件在 `uninstall` 后仍存在；RunScope 插件被删除；`hooks.json` 非法时插件分支仍处理。
  - 验收：探针 C 的外来文件保留；`npm test` 全过。

### F-05（P2）— `report` 行输出 "1 sessions" 单复数错误

- **文件：行：** `src/cli.ts:833`：`` `Report written to ${dest} (${sorted.length} events, ${sessions} sessions, ${analysis.findings.length} findings)` ``。
- **复现：** 探针 B1 输出原文：`Report written to /tmp/t013-probe/s1-report.html (40 events, 1 sessions, 2 findings)`。
- **修复卡：** 数量为 1 时用单数（或统一改用 `(s)` 写法，与 timeline 头行一致）；补断言。

### F-06（P2）— `init` 静默覆盖损坏/无效 config，无备份

- **文件：行：** `src/cli.ts:258-270`（`cmdInit`：`loadConfigFile` 非 `file` 来源即 `saveConfigFile(createDefaultConfig())`，不区分缺失/损坏/无效）。
- **复现（探针 E1/E2）：** 损坏 JSON 的 config 被替换为默认且无 `*.bak`；`retention_days=99` + `workspace_roots=['/custom/root']` 且 privacy 开关为 true 的无效 config 被替换为默认（`retention_days` 99→30、roots 清空），同样无备份。
- **修复卡：** 损坏/无效 config 覆盖前先 `backupFile`（复用既有函数）；或对"文件存在但无效"拒绝覆盖并提示手动处理（缺失时照常创建）。补测试。

### F-07（P2）— `exec` 信号杀死的子进程返回 127 并误报"未找到命令"

- **文件：行：** `src/cli.ts:942-956`（`close` 回调 `code=null` 时与 `spawnFailed` 同等处理，返 127 并打印 `failed to start … (command not found or not executable)`）。
- **复现（探针 F1）：** `sh -c 'kill -TERM $$'` → exit **127**，stderr 称命令未找到；实际子进程已启动并被信号杀死。正常 `exit 3` 透传正确（探针 F2：exit 3、`os_pid=3744`、事件落盘）。
- **修复卡：** 区分 spawn `error` 与信号终止：信号终止时返回 128+信号号（或文档化的约定值）并如实打印信号名；被信号杀死的已运行命令是否记事件，按书面规则定（建议：已启动即记事件，`exit_code=null` + 信号字段说明；不改 schema，只记 `exit_code=null` 并打印提示）。

### F-08（P2）— config `analysis.*` 阈值被校验却从不被消费

- **文件：行：** `src/store/config.ts:27-29, 58`（默认值抄 `RULES`，注释称"用户可收紧"）；消费点：无（`analyzer.ts` 只读 `RULES`；CLI 只传 `workspaceRoot`）。
- **影响：** 用户按注释改 `probe_loop_min_count`/`max_gap_seconds` 后行为零变化；文档承诺与实现不符。
- **修复卡：** 二选一并书面定：(a) 把 config `analysis` 接入 `AnalyzerOptions`（`analyzeEvents` 接受阈值覆盖，CLI 传入；`isValidConfig` 的下限 2 保持）；或 (b) 删去三字段/标注为"信息性、当前未生效"。同时明确 `workspace_roots` 多根语义（当前 CLI 只取 `[0]`）。

### F-09（P2）— 仅缺 `tool_use_id` 时 session_quality 降为 `inferred`，与类型定义矛盾

- **文件：行：** `src/adapters/codex.ts:341`；`src/core/types.ts:39`（`inferred` 定义为"session id derived from a documented, deterministic link"）。
- **影响：** 无行为影响（分析器对 `exact`/`inferred` 同等对待；测试 `codex-adapter.test.ts:246` 断言当前行为）。纯术语/契约一致性。
- **修复卡：** 二选一：`session_id` 在场时恒为 `exact`（缺 `tool_use_id` 只影响 `tool_call_id`）；或修订 `types.ts:39` 的 `inferred` 定义以覆盖本情形。同步更新测试断言。

### F-10（P2）— HTML 首行无条件标 `SESSION_ANCHOR`

- **文件：行：** `src/report/html.ts:151`（`index === 0 ? 'SESSION_ANCHOR' : …`）。
- **影响：** workspace-only 或未分组事件的首行也被标成会话锚点；`timeline.ts` 按组标注是正确的。
- **修复卡：** 按组判定首行（仅 session 组首事件标 `SESSION_ANCHOR`；workspace 组标 `WORKSPACE_START` 或 `RECORDED`）。

### F-11（P2）— `export --redact` 在 Windows 下漏脱敏 `cwd_key`

- **文件：行：** `src/store/jsonl.ts:597-610`（`redactPathValue`，精确 `startsWith(homeDir)` 比较）；`:644`（对 `cwd_key` 同样调用）。
- **复现（代码推导，Linux 不受影响）：** Windows 下 `cwd_key` 经 `makeCwdKey` 小写化（如 `c:\users\sam\work`），而 `homeDir` 保持原大小写（`C:\Users\sam`），`startsWith` 失配，`cwd_key` 中的 home 前缀不被替换为 `~`，用户名随导出泄露。`cwd`/`repo_root`（展示大小写）不受影响。
- **修复卡：** win32 下比较前对两侧做大小写折叠（或直接从已脱敏的 `cwd` 派生 `cwd_key`）；补 Windows 平台参数的单元测试。

### F-12（P2）— README 过时、缺 `PRIVACY.md`/`LIMITATIONS.md`

- **文件：** `README.md`（"状态：S0 门禁待过（T001）"，与当前 T012/FIX-01b 进度不符）；`docs/` 仅有 `TEST_MATRIX.md`。
- **修复卡（T014 范围）：** 刷新 README 状态行；新建 `PRIVACY.md`、`LIMITATIONS.md`（须写入：Codex live 未验证、OpenCode 插件未验证及 F-03 的安装形态问题、Windows 未测试、F-01 的 Windows 缺陷在修复前不得声称 Windows 可用）；顺带清理 `command-classifier.ts:107-122` 重复的 `leadingWord` 文档注释。

### F-13（P2）— Codex hook 写 store 失败时静默丢失事件

- **文件：行：** `src/adapters/codex.ts:561-570`（入口 `.catch(() => process.exit(0))`，失败原因丢弃；`runCodexHookMain` 的 store 异常同样被吞）。
- **影响：** hook 必须永不阻塞 Codex（exit 0 正确），但写盘失败（如 store 目录不可写）无任何诊断落点，事件静默丢失。OpenCode 侧 handler 至少把原因返回给调用方。
- **修复卡：** 失败时向 stderr 写一行诊断（不改变 exit 0 与空 stdout 的契约）；或将失败计数写入 store 目录旁的诊断文件。补测试（store 目录不可写时 exit 仍为 0 且 stderr 有诊断）。

---

## 12. 总表与移交

| Finding | 级别 | 状态 | 修复任务卡 |
|---|---|---|---|
| F-01 `writeFileAtomic` Windows 切分错误 | P1 | OPEN | P035-T013-FIX-01 |
| F-02 `timeline --last` 先切片后分析 | P1 | OPEN | P035-T013-FIX-02 |
| F-03 OpenCode 安装路径在 1.19.6 上不工作 | P1 | OPEN | P035-T013-FIX-03 |
| F-04 `uninstall` 无条件删同名插件 | P1 | OPEN | P035-T013-FIX-04 |
| F-05 `report` "1 sessions" | P2 | 登记 | 随 P1 同批修 |
| F-06 `init` 静默覆盖无效 config | P2 | 登记 | 随 P1 同批修 |
| F-07 `exec` 信号退出码 127 误报 | P2 | 登记 | 随 P1 同批修 |
| F-08 config `analysis.*` 死旋钮 | P2 | 登记 | 随 P1 同批修 |
| F-09 `inferred` 降级术语矛盾 | P2 | 登记 | 随 P1 同批修 |
| F-10 HTML 首行 `SESSION_ANCHOR` 误标 | P2 | 登记 | 随 P1 同批修 |
| F-11 `export --redact` Windows 漏脱敏 `cwd_key` | P2 | 登记 | 随 P1 同批修 |
| F-12 README 过时、缺隐私/局限文档 | P2 | 登记 | T014 |
| F-13 Codex hook 写失败静默丢失 | P2 | 登记 | 随 P1 同批修 |
| T012 O-3 冷路径 repo-root p95 | — | **已关闭**（本审查补测 PASS，§7） | — |
| T008/T009 live 未验证、S0 保留条件 | — | **仍 OPEN（外部依赖）**，见 §8 | 复测任务（需可用 host/模型环境） |

**审查会话修改文件：** 仅 `REVIEW_REPORT.md`（本文件）。`src/`、`fixtures/`、`tests/`、`integrations/`、`package.json`、`tsconfig*.json` 零修改（`git status` 除 gitignored 日志外干净）。审查探针脚本仅放 `/tmp`，不入 commit。

---

## 附录 A — 审查对象文件哈希（BASE_COMMIT）

`git ls-files src tests integrations | xargs sha256sum`（32 个文件；`git ls-files -s src tests integrations | sha256sum` = `1b2cb524196b69cc3881c4853b9d7521dca6488089dc92e1cb81bd7a600da610`）：

```text
5e7c58741a31a533506b1af6e7ff904340505b61a31badddbf503f35cbb256f1  integrations/opencode/runscope.plugin.ts
67585ce0992de9e4ea752ffe1fba0a02ea08e931c3785a2b536eaa589f2d0865  src/adapters/codex.ts
0769eb7934a4ebe98692bf280cdbc1656ba7e143fe29900ce332a08fa5c0737b  src/adapters/opencode.ts
ff26997efca56d65ac934a0a6d7da601e36f1939fdddb40aa16f5a87e82d26cf  src/cli.ts
c030b342b09c290f86b5d1790ef566dce823be16a23f7f8cda551466e2bfdcc0  src/core/analyzer.ts
4c862e2ddaba67ec64669ac7e4371bfc058a5c4d01b642e2e93f7db38199fc3f  src/core/command-classifier.ts
2be793a672208a0b97be1070c1ad34168246736b2959cd607f0cb83d2286783f  src/core/path-normalize.ts
aa47cab9e3e587ee9be2a96a8ddf318d7486bce0fae92a5ce6686ad9fff75295  src/core/repo-root.ts
ca6c72f135a8019f114fb73456770dc0ed24c3799a62ffdda7b668e8bd8c9150  src/core/transition.ts
41bee89604b34bb496094716325163505d962cd249d268e07edd8e935506def4  src/core/types.ts
7bc7a73ddbe4b4872132551873bbdcd08344ffe86eb2e73724283308cd3eb1b5  src/report/html.ts
f814edeccf4cb854040246e8bb4ccc4e4aa4b3380295b8e372f28579de7abd83  src/report/timeline.ts
d8ec3b59a3d378652bccb702fc4a370a1fc567be91cc95435dc06a42b4210eb6  src/store/config.ts
482dd18b335180fc86dc8e6fc3cead0d5d2a9017ab37497c5c6e162d6c99993f  src/store/jsonl.ts
a5ec47ea145b2fa044433f84e44a2a6859d4f6e2fe50ab554ed8129988288977  src/store/retention.ts
859b6a882393020af3c4c3f360bdcab776cf3f38d728d3c61f1bf5ac12fa0930  tests/fixture-loader.ts
7630fdb0f9c2ea0f67a7085c4b2f1c5aa91133c43a1455fc2705495257a44b76  tests/fixtures/report/events.json
c4faab29ac7aeb572085fd7404c95ab2332f28e01baa69fcfbd7220203927112  tests/integration/cli.test.ts
cf63e831db3ad628d58b312f813436d9e043ccefe7066401456ded969c93f188  tests/integration/report.test.ts
72fa650a34748d6a2209a1547ea5178ae5001a55b7c35e882c827396b1a936eb  tests/integration/trace-suite.test.ts
e52dc77e380bce0cd86421fcaf2262b41ca2a8636e7107522533b99f37488e5b  tests/oracle/oracle.test.ts
0cbf704a0fcd8aa9227b50f9dc5db08fb81c32588eaf6b27a1429a88a53bb6cd  tests/oracle/oracle.ts
deaf33d9f539018ff9095125c6859eb372b657e6054d9a99dbcd3f73d18853e5  tests/unit/analyzer.test.ts
69b40369179e69463cb5c0b390637a0fee3ac28eb243a30e7535fd6b83941e3e  tests/unit/codex-adapter.test.ts
4b9cc0fee3602663ec2c549337a99c1fe3fba00906498de019b2bd748024e039  tests/unit/command-classifier.test.ts
9a2fd14ca45e9ef8c9026fcf9c371492a9f4ee3d7fa86b85aeebfcdf938e6e6f  tests/unit/opencode-adapter.test.ts
5980d72d462b83e6b6d599816163c74e63afc655fa2204385e325e279880021e  tests/unit/path-normalize.test.ts
aae68061719f483c8fd89e9a193582f1772a808c8103a29d57455d096f5112ea  tests/unit/privacy.test.ts
dbbb9375c3a1cab036ecc06957eee578bdb2f7f1bd6da72d372d952f889c93af  tests/unit/repo-root.test.ts
b5b6e356f2f7d31b2f904f10ee586e6099a08e2c571e24869dc5d9c3c62a8eb5  tests/unit/schema.test.ts
a51fc9d27be71a7a1291ce94ff7af4b19b9f7349146418b773448928808943c6  tests/unit/store.test.ts
1e0a2f697c6e5320657040f5690adf884f1ec95da33d753299850cbcc285853d  tests/unit/transition.test.ts
```

## 附录 B — 审查探针与日志索引

| 探针 / 日志 | 路径（仓库内，`*.log` 已 gitignore，不入 commit） | 内容 |
|---|---|---|
| 类型检查 | `evidence/test-logs/t013-typecheck.log` | `npm run typecheck`，exit 0 |
| 全量测试 | `evidence/test-logs/t013-test.log` | `npm test`，424/424 |
| 构建 | `evidence/test-logs/t013-build.log` | `npm run build`，exit 0 |
| 性能 warm | `evidence/test-logs/t013-perf-warm.log` | warm p95 0.959 ms，PASS |
| 性能首次 append | `evidence/test-logs/t013-perf-first-append.log` | 首次 p95 0.971 / 3.353 / 1.523 ms，PASS |
| CLI 综合探针 | `evidence/test-logs/t013-cli-probes.log` | §A–§G：F-01 字符串复现、F-02 切片、B1/B2、F-04 外来插件删除、F-05、F-06、F-07、F-02 正常透传、Codex Pre/Post 端到端 |
| 冷路径 repo-root | `evidence/test-logs/t013-cold-reporoot.log` | O-3 补测，p95≈4.14 ms，PASS |
| OpenCode 发现探针 | `evidence/test-logs/t013-opencode-discovery.log` | `debug config`（`[]` 与声明后解析）、`serve` 挂起；命令与输出原文逐字转录 |

审查探针脚本本身放 `/tmp`（`/tmp/t013-probe/probe.mjs`、`/tmp/t013-cold/cold.mjs`、`/tmp/t013-oc-probe/`），不入 commit；其中 `/tmp` 内容已随 VM 服务重启回收，复现请按本报告所列命令重建。
