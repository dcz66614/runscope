# P035 RunScope — 隐私说明（PRIVACY.md）

版本 `0.1.0`（RC），冻结 commit `5f0d924`（完整 `5f0d9241d84e4344ab86513187fa86dc37654482`；FIX-R1-07 合并点，FIX-R2-03 的基线；内容冻结 commit 与打包 commit 见 `REVIEW_INDEX.md` §1 与 §9）。与项目书 `PROJECT_BOOK.md` v1.0.0 §10 一致；如有冲突，以本文件所写的可验证行为为准，冲突项见 `LIMITATIONS.md`。

## 1. 永不保存的字段（禁用字段）

RunScope **永不持久化**以下内容：

- 原始命令文本（`command_text` / `command`）
- stdout（`stdout`）
- stderr（`stderr`）
- 环境变量（`env`）
- prompt / 模型输出
- 对话 transcript（`transcript`）

命令只在内存中经过 `classifyCommand` 分类即丢弃，落盘只保留 `command_kind`（`PATH_PROBE` / `CD_INTENT` / `OTHER` / `UNKNOWN`）与 `command_family`（11 值 allowlist）等低敏元数据。`capture.store_command_text` / `capture.store_output` / `capture.store_environment` 在类型层冻结为字面量 `false`，配置校验会拒绝将其改为 `true`。

## 2. 保存什么

每条 `runscope.event/v1` 事件只保存：`execution_id`（RunScope 生成）、`tool_call_id`（适配器提供时）、`os_pid`（仅 `runscope exec` 确实观测到的子进程 PID；hook / 插件宿主 PID 永不冒充）、`session_id` 与 `session_quality`、规范化后的 `cwd` / `cwd_key` / `cwd_status`、`repo_root` / `repo_root_status`、`command_kind` / `command_family`、`exit_code` / `duration_ms`（适配器提供时）、`sequence`、时间戳。Finding 只保存规则、见证事件 ID、cwd 与计数证据。

## 3. Hook 与插件只读

- **Codex hook**：只读输入，永不返回 `permissionDecision` / `updatedInput`，永不写输入对象，exit 0 且 stdout 为空；唯一写操作是向 RunScope 自有 JSONL append。写 store 失败时向 stderr 写一行诊断（F-13 修复），仍 exit 0，不阻塞 Codex。
- **Codex hook 安装**走官方 review/trust 流程，不绕过用户审批；`install codex` 只合并 RunScope 自有条目，改前备份原文件，幂等，形状异常拒写。

## 4. Store 门禁（写前双重检查）

`src/store/jsonl.ts` 的 `appendEvent` / `appendFinding` 在写前做双重检查：

1. 顶层键检查（`findForbiddenPersistedFields`）：命中任一禁用字段即抛 `ForbiddenFieldError`，**拒绝写入、不静默剥离**；
2. 序列化文本扫描（`scanSerializedForForbiddenFields`）：匹配 `"field":` 键形，覆盖嵌套位置。

读盘时含禁用字段的行按损坏行跳过并计数；`exportRedacted` 导出时逐条重检，违规行跳过计数。隐私测试（`tests/unit/privacy.test.ts`，10 测试）与 store 测试覆盖门禁拒绝、脏行跳过与导出重检。

**实测扫描结果：** FIX-R2-03 重扫（2026-12-01，分支 `fix-r2-03`，基线 `5f0d924`；日志 `evidence/verify/fix-r2-03-privacy-scan.log`，exit 0）——`grep` 六个禁用字段作 JSON 键（`"command_text":` / `"stdout":` / `"stderr":` / `"env":` / `"prompt":` / `"transcript":`，顺序与 `src/core/types.ts` 的 `FORBIDDEN_PERSISTED_FIELDS` 一致）在 `src/`、`tests/`、`fixtures/`、`integrations/` 中命中 3 行，全部不是泄漏：`src/store/jsonl.ts:27` 与 `:167`（门禁本身的文档注释）、`tests/unit/privacy.test.ts:202`（故意构造的脏输入字符串，非落盘数据）。样本文件 `evidence/adapters/codex-hook-samples.jsonl`、`opencode-samples.jsonl`、`tests/fixtures/report/events.json` 中六个字段逐项计数均为 **0 次**（`tests/fixtures/report/events.json` 为单行 5681 字节 JSON、无换行符，0 命中非空文件假象；其 `rep_e10` 事件的 `adapter` 已由 FIX-R2-03 从 `opencode` 改为 `exec`）。FIX-R1-07 的六字段重扫同样为样本 0 次、树内 5 行非泄漏（含已随 FIX-R2-03 删除的 `integrations/opencode/vendor/store/jsonl.ts` 副本 2 行）；T014 的五字段重扫在样本中同样为 0 次（其字段表漏 `env`，正是 FIX-R1-06 修正的口径问题）；T012 的隐私扫描同样为 0 / 0（见 `TEST_REPORT.md` §5，该节字段表已含 `env`）。

## 5. 导出脱敏（`--redact`）

`runscope export --redact` 逐条重检禁用字段，并把路径中的 home 前缀替换为 `~`。Windows 下 `cwd_key` 的大小写折叠脱敏已修复（T013 F-11）：比较前对两侧做大小写折叠，避免小写化后的 `cwd_key` 漏脱敏导致用户名随导出泄露。

**路径本身仍可能泄露信息：** 路径可能包含用户名、客户名或项目名。HTML 报告与导出文件在分享前应使用 `--redact` 脱敏，或自行检查。报告页面明示此风险。

## 6. 本地存储与保留

- 所有数据只保存在本机用户数据目录：Linux 优先 `$XDG_STATE_HOME/runscope`，否则 `~/.local/state/runscope`；Windows 使用 `%LOCALAPPDATA%\RunScope`。可用 `--store-dir` 或 `RUNSCOPE_STORE_DIR` 覆盖。
- 默认保留 30 天（`retention_days`，可调；`0` 为停用）；`runscope prune` 只删过期有效事件，损坏行逐字保留。
- `runscope data delete --all` 只删除 RunScope 自有数据文件与缓存（config 默认保留，`--include-config` 才删）；**不得删除用户源码或 Agent 自己的历史**。删除需 `--all` + 交互输入 `DELETE` 或 `--yes`。
- **不联网、不遥测、不自动同步、不上传日志。** HTML 报告全部 CSS/JS 内嵌，无 CDN、远程字体或网络请求（样本报告中 `http` 出现 0 次）；离线运行经禁网 smoke test 验证（`unshare -n` 下 `doctor` / `timeline` / `report` 均 exit 0）。

## 7. 单写者假设（与 store 门禁的信任边界）

index 种子信任与跨进程 append 的 `sequence` 分配成立于**单写者假设**之下：仓库内唯一的 JSONL 重写者是 `pruneStore`（删后重建 index）；除 `src/store/jsonl.ts` 外无其他文件写 `events.jsonl` / `findings.jsonl` 内容。跨进程同时 append 的 sequence 竞态已书面披露（见 `LIMITATIONS.md`）。多进程并发写入同一 store 不在 MVP 保证范围内。
