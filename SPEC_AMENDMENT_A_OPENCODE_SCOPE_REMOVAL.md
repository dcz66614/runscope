# P035 RunScope — SPEC AMENDMENT A: OpenCode 路径诊断支持移出本次发布范围

- **修订编号：** SPEC_AMENDMENT_A
- **日期：** 2026-12-01
- **决定：** OpenCode 适配器的路径诊断支持正式移出本次发布（0.1.0-rc4）范围。Codex CLI Hooks 适配器与 `runscope exec` 显式包装模式不受影响，仍为本次发布的采集范围。
- **冻结规格原文不动：** `PROJECT_BOOK.md` v1.0.0（`SPEC_FROZEN`）与 `IMPLEMENTATION_PLAN.md` v1.0.0 的 `.md` 与 `.docx` 一字不动。本文件是唯一的修订记录；下文逐条列出受影响的规格章节旧表述 → 新表述（新表述以本文件为准）。

## 1. 决定依据（证据）

终审 R2 §3.5 批准的有界探针（FIX-R2-01，额度恢复后一次真实调用）已完成，结论是结构性的，不是额度问题：

- 探针：`evidence/adapters/opencode-cwd-probe/RUN4.md`（SHA-256 `ee41988e6cb2fa2d1dabc5979e543922e1f22ab341ca875e7d7f78415d9c818c`），2026-12-01 02:12:49–02:13:04 UTC，OpenCode 1.19.6，`opencode/hy4-flash-free`，一次真实 `pwd` 调用，exit 0。
- 99 条真实服务器事件里 `session.next.shell.started` 出现 **0 次**（字符串 `shell` 在捕获里出现 0 次）；当前适配器唯一监听的事件类型在真实 agent-loop 调用里根本不触发，RunScope store 保持为空（0 条事件）。
- `tool.execute.before` 真实 payload 只有 `{"command": "pwd"}`——字符串 `workdir` 在全部捕获里出现 **0 次**。`workdir` 是 bash tool 的可选参数，只在模型想用非默认目录时才出现；默认目录本身在任何 payload 里都不出现。按 payload 恢复 cwd 在最常见的默认目录情形下必然缺失。
- `callID`（`chatcmpl-tool-b16bced6da581ad2`）确实能把 `tool.execute.before` / `after` 与 message parts 关联起来，但关联的另一端 `shell.started` 不存在，FIX-R2-02 的关联验证因此无法按原设计继续——问题已被“缺席”回答，不是缺一次重跑。
- R2 §3.5 的分支条件已满足：“如果后续探针证实无法稳定获取 cwd，才正式将 OpenCode 适配器从本次发布范围移除，并修订项目规格、README、安装说明及适配器矩阵。”

## 2. timeline-only 不接受

R2 §3.4 已裁决：不接受当前实现作为合格的路径 timeline。计划书允许的 timeline-only 降级至少要求真实 cwd；当前实现连一条真实事件都记录不到（store 为空），更无 cwd。不得以“workspace 级 shell 活动记录”或任何 timeline-only 降级代替移除。本次修订是**移除**，不是降级。

## 3. FIX-R2-02 记为不适用

FIX-R2-02（OpenCode 关联验证：workdir、callID、去重、顺序）记为 **NOT APPLICABLE**：没有 `shell.started` 事件可供关联，去重问题因无第二事件流而不存在。不是“未完成”，是设计前提不存在。

## 4. 受影响的规格章节（旧表述 → 新表述）

### 4.1 PROJECT_BOOK.md v1.0.0

| 章节 | 旧表述（原文） | 新表述（以本修订为准） |
|---|---|---|
| 核心产品决定 | “**次要适配器：** OpenCode V2 Server Plugin，读取 `ShellCreateBefore` 的 `command` 与 `cwd`。公开类型未承诺提供 OS PID 或逐调用 session ID；无法可靠关联 session 时，必须标记 `session_quality=unknown`，并禁止跨 session 的自动异常判定。” | 本次发布无次要适配器。OpenCode V2 Server Plugin 已移出发布范围（见 §1 证据）；`Adapter` 枚举只剩 `codex` / `exec`。 |
| §3.1 采集 | “OpenCode 适配器使用官方 V2 `ctx.shell.hook("create.before")`，读取 `command`、`cwd`、`shell`。公开的 `ShellCreateBefore` 类型没有 session ID 或 OS PID 字段，因此默认使用本地生成的 `execution_id`，session 未可靠关联时不做 session 级异常判断。” | 整段删除。OpenCode 采集不在本次发布范围内；Codex 段与 `runscope exec` 段不变。 |
| §3.2 规范化 | “只有可靠 session ID 下才进行 session 级循环检测。OpenCode 未能关联 session 时，报告显示‘session 范围未知’，不发出高置信告警。” | “只有可靠 session ID 下才进行 session 级循环检测。”OpenCode 分句删除（无 OpenCode 事件可报告）。 |
| §3.5 安装步骤 4–5 | “4. 可选运行 `runscope install opencode --project`，安装 V2 插件；未确认 session 关联前，报告会标注其 session 范围限制。5. 在 Codex/OpenCode 中正常工作；RunScope 不改变命令执行流程。” | 步骤 4 删除；步骤 5 改为“5. 在 Codex 中正常工作；RunScope 不改变命令执行流程。”后续步骤顺延。 |
| §5.2 CLI 命令表 | 行“`runscope install opencode --project` \| 安装 OpenCode 插件，不覆盖已有同名插件” | 整行删除。`runscope install` 只接受 `codex`。`runscope uninstall` 不再处理 OpenCode 插件。 |
| §7 FR-02 | “FR-02 \| 采集 OpenCode shell cwd \| 从 V2 ShellCreateBefore 获取 cwd；session 不可关联时显式降级” | **FR-02 已撤销（REMOVED，编号保留不重排）：** OpenCode shell cwd 采集移出本次发布范围。无替代需求；不得以 timeline-only 实现代替。 |
| §7 说明 | “`os_pid` 只在 wrapper 确实取得 child PID 时填写；Codex/OpenCode hook 不暴露时为 null。” | “`os_pid` 只在 wrapper 确实取得 child PID 时填写；Codex hook 不暴露时为 null。” |
| §8 文件树 | `src/adapters/opencode.ts`、`integrations/opencode/runscope.plugin.ts` | 两项删除。`src/adapters/` 只剩 `codex.ts`（另注：`exec.ts` 从不存在，`exec` 实现在 `src/cli.ts`，见 `docs/TEST_MATRIX.md` §11）。 |
| §10 第 9 条 | “9. OpenCode 插件仅观察，不修改 shell command、cwd、timeout、env、权限或结果。” | 整条删除（无 OpenCode 插件可约束）。其余各条不变。 |
| §11 风险表 | 行“OpenCode shell hook 未公开 session ID/PID \| P1 \| session 关联未证实时降级为 workspace stream；不运行 session 级循环判定” | 整行删除，改为已关闭项记入修订历史：该风险随适配器移除而消除，不再跟踪。 |
| §12 交付物 | “3. OpenCode V2 插件（能力缺口明确标注）。” | 整项删除。本次发布交付物为：MIT 源码仓库及 lockfile、Codex CLI Hooks 适配器、通用 `runscope exec` 包装器、JSONL schema 与本地配置。 |

### 4.2 IMPLEMENTATION_PLAN.md v1.0.0

| 章节 | 旧表述（原文） | 新表述（以本修订为准） |
|---|---|---|
| §0.1 规则 6 | “6. Codex CLI Hooks 是第一完整适配器；OpenCode V2 是次要适配器。OpenCode 无可靠 session ID 时只能做 workspace 级路径时间线，不做 session 级 loop finding。” | “6. Codex CLI Hooks 是唯一完整适配器；OpenCode V2 适配器已移出本次发布范围（SPEC_AMENDMENT_A）。`runscope exec` 为通用显式包装入口。” |
| §2.1 文件树 | `src/adapters/opencode.ts`、`integrations/opencode/runscope.plugin.ts` | 两项删除；`src/adapters/` 只剩 `codex.ts`。 |
| 任务归属表 | “`src/adapters/opencode.ts`、`integrations/opencode/*` \| T009 \| 不编辑 Codex hooks” | T009 行改为：T009（OpenCode V2 Adapter）已撤销——代码、插件、vendor bundle 与全部测试已在 FIX-R2-03 删除；其余任务归属不变。 |
| §3 字段表 | `adapter` enum `codex / opencode / exec` | `adapter` enum `codex / exec`。 |
| S0 退出门槛 | “Atuin 不提供等价诊断；Codex Hooks 字段实测可用；OpenCode 限制明确；不改写命令” | “Atuin 不提供等价诊断；Codex Hooks 字段实测可用；OpenCode 已移出范围（SPEC_AMENDMENT_A）；不改写命令”。 |
| S2 退出门槛 | “Codex pre/post 正确配对；OpenCode 缺失 session/PID 时诚实降级；配置可安装/卸载” | “Codex pre/post 正确配对；配置可安装/卸载”。OpenCode 分句删除。 |
| T001 任务卡 | 验收“OpenCode 用 3 条合成调用验证 cwd 字段”；完成定义“明确 OpenCode session quality”；Day 1 步骤 3“OpenCode 建立最小 V2 plugin，核实 ShellCreateBefore 的 cwd……” | OpenCode 相关验收与步骤全部删除。T001 其余内容（Codex hook 字段验证、Atuin 对照）不变；历史证据 `evidence/environment/` 保留不动。 |
| T008 禁止修改 | “**禁止修改：** OpenCode adapter、core analyzer。” | “**禁止修改：** core analyzer。”（OpenCode adapter 已不存在，无可禁止。） |
| T009 任务卡 | 整卡“P035-T009｜OpenCode V2 Adapter（5h）”（输出 `src/adapters/opencode.ts`、`integrations/opencode/runscope.plugin.ts`、integration tests；失败回退“OpenCode 降级为 timeline-only；不阻塞 Codex 完整 MVP”） | 整卡撤销。失败回退条款同时作废——timeline-only 已由 R2 §3.4 否决，不得作为回退。 |
| §8 测试清单第 3 项 | “3. **Integration：** Codex hook stdin、OpenCode plugin event、CLI install/uninstall、JSONL persistence。” | “3. **Integration：** Codex hook stdin、CLI install/uninstall、JSONL persistence。” |
| 任务分工表 | “Codex/OpenCode 集成 \| T008–T009 \| 两个适配器分开会话，避免同文件并发” | “Codex 集成 \| T008 \| ——”。 |
| Day 7 | “**Day 7：** OpenCode V2 adapter；session 关联不稳定则保留 timeline-only。” | “**Day 7：** （已撤销，随 T009 删除；原 timeline-only 保留条款作废。）” |
| §9 进度回退 | “若进度落后，优先保留 Codex 完整路径诊断、40 轨迹 oracle、隐私和真实证据；OpenCode 可降级为 timeline-only，不能牺牲核心门槛换取表面功能数量。” | “若进度落后，优先保留 Codex 完整路径诊断、40 轨迹 oracle、隐私和真实证据；不能牺牲核心门槛换取表面功能数量。”（OpenCode 降级分句删除。） |
| 完成检查清单 | “Codex/OpenCode 适配器能力矩阵如实标注” | “Codex 适配器能力矩阵如实标注”。 |

## 5. 不受影响的部分（明确记录）

- **Codex 适配器**（`src/adapters/codex.ts` 及其测试、FIX-R1-03 的 9 条真实调用 live 验证）**范围、代码、证据一律不变。**
- 核心分析器（`src/core/analyzer.ts` 等）、40 组 oracle 轨迹、隐私门禁（六字段）、性能门槛（warm capture p95 < 10 ms）不变。
- 冻结规格原文（`.md` / `.docx`）不动；本修订文件与 `~/workspace/verify/p035/` 下的规格文件同目录存放，终审时与规格原文一并提交。
- 历史证据保留：`evidence/adapters/opencode-*.md`、`evidence/adapters/opencode-cwd-probe/`（含 RUN4.md 与 run1–run4 捕获）、`evidence/adapters/opencode-live-probe/`、`evidence/environment/` 里的 OpenCode 探针记录是历史证据，保留不动；终审 R3 稿须说明它们是移出决定的证据，不是现行功能。

## 6. 发布影响

- 版本仍为 `0.1.0`；发布候选由 `0.1.0-rc3` 推进为 `0.1.0-rc4`（FIX-R2-03：内容冻结 + 重新打包）。
- `runscope install opencode` 子命令删除；已安装的旧插件不在本次发布支持范围内，`runscope uninstall` 不再清理它（用户自行删除 `.opencode/plugins/runscope/` 与 `opencode.json(c)` 中的声明）。
- `Adapter` 枚举收窄为 `codex | exec`：旧 store 里已有的 `adapter: 'opencode'` 事件不再由新版本产生；历史 JSONL 文件仍可读（schema 校验只针对新写入事件；旧事件的读取与报告不受本次变更影响）。
