# P035 RunScope

AI Agent shell 调用的路径连续性诊断（不是通用 shell history）。

- SPEC: `~/workspace/verify/p035/PROJECT_BOOK.md` v1.0.0 (`SPEC_FROZEN`)
- PLAN: `~/workspace/verify/p035/IMPLEMENTATION_PLAN.md` v1.0.0
- License: MIT（自有代码）；零运行时依赖
- **状态：发布候选 RC（Release Candidate）——S0 门禁 PASS、T013 独立审查通过（P0 0 / P1 4 / P2 9，全部已修）、终审 R1 FAIL 后 FIX-R1-01–07 返工完成、终审 R2 FAIL 后 FIX-R2-01 有界探针证实 OpenCode 无法稳定提供 cwd、FIX-R2-03 正式把 OpenCode 路径诊断支持移出本次发布范围（见规格修订 `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`，与冻结规格同目录存放、一并提交）、全套测试 438/438；终审 R3 FAIL 后 FIX-R3-01 文档与证据冻结返工完成（rc6，见 [`REVIEW_INDEX.md`](REVIEW_INDEX.md) §11）；终审 R4 FAIL 后 FIX-R4-01 最终打包元数据核对返工完成（rc7，见 [`REVIEW_INDEX.md`](REVIEW_INDEX.md) §12）；终审 R5 FAIL 后 FIX-R5-01 提交拓扑与 README 返工完成（rc8，见 [`REVIEW_INDEX.md`](REVIEW_INDEX.md) §13）；待新对话“P035 RunScope 终审续审”第 1 轮（R6）`FINAL_VERDICT: PASS` 后才能发布（原立项对话五轮已满，R5 为最后一轮）。**
- **版本：`0.1.0`；冻结基线：`4e4fe01`（FIX-R2-06 合并点；产品源码冻结 commit `69d99b7`，rc8 内容冻结与打包 commit 见 [`REVIEW_INDEX.md`](REVIEW_INDEX.md) §1 与 §13）。**
- **未验证的事没有写成已验证：** 见 [`LIMITATIONS.md`](LIMITATIONS.md)（Codex live hook 已验证；OpenCode 路径诊断已移出本次发布范围；Windows 真机验证通过，437/0/1，见 `LIMITATIONS.md` §5）。

## RunScope 是什么

RunScope 记录每次受支持的 shell 工具调用实际使用的绝对工作目录、Git 仓库根、会话/调用标识和路径变化，再用确定性规则识别：

1. `cd` 意图没有跨调用持久化，下一次调用又回到原工作目录（`CD_NOT_PERSISTED`）；
2. 代理在同一目录连续重复 `pwd`、`ls`、`Get-Location` 等路径探测（`PATH_PROBE_LOOP`）；
3. 同一会话在多个仓库或目录之间反复切换（`REPO_SWITCH`，只记事实，不自动判错）；
4. 命令调用实际落点回到会话锚点（`ANCHOR_RETURN`，只记事实）。

它**不是**通用 shell history，不保存命令输出，不替代终端，不修改命令、工作目录、权限或审批，也不试图修复 Agent。它的价值是把零散命令调用转成一条可核对的路径轨迹，并给出可解释的异常见证。

## 安装

前置要求：Node.js >= 24、Git。本地优先，无网络运行时，无遥测。

```bash
git clone <runscope-repo> && cd runscope
npm ci
npm run build
```

安装后可直接用构建产物，或链接为全局命令：

```bash
node dist/cli.js --help
npm link   # 可选，此后可用 runscope 命令
```

从源码包安装（发布候选）：解压 `release/runscope-0.1.0-rc8.zip` 后同样执行 `npm ci && npm run build`。包内文件清单与哈希见 `RELEASE_MANIFEST.json` 与 `SHA256SUMS`。

## 使用（9 条命令）

```bash
runscope init                                  # 初始化本地配置与 JSONL 存储
runscope doctor                                # 检查 Node、存储目录、Git、适配器和权限
runscope install codex --project               # 合并 Codex 项目 hook 配置（改前备份，不覆盖用户条目）
runscope timeline --last 30                    # 输出最近调用路径时间线（全量分析后切片）
runscope report --out ./runscope-report.html   # 生成静态离线 HTML 轨迹报告（无远程资源）
runscope export --redact                       # 脱敏导出 JSONL（home 前缀替换为 ~）
runscope prune --days 30                       # 删除超过保留期的记录
runscope data delete --all                     # 删除 RunScope 本地记录和索引（需确认）
runscope exec --cwd <path> -- <command>        # 显式包装命令并记录真实子进程 PID
```

默认存储目录：Linux 优先 `$XDG_STATE_HOME/runscope`，否则 `~/.local/state/runscope`；Windows 为 `%LOCALAPPDATA%\RunScope`。可用 `--store-dir <path>` 或 `RUNSCOPE_STORE_DIR` 覆盖。

## 一个适配器 + 通用入口

| 适配器 | 状态 | 说明 |
|---|---|---|
| Codex CLI Hooks（主） | **live hook 已验证**（FIX-R1-03） | `PreToolUse` / `PostToolUse` 的 `session_id`、`tool_use_id`、`cwd`。同一 `tool_use_id` 的 Pre 与 Post 只产生一个事件；hook 只读，永不改写命令、不返回审批决策。9 条真实 shell 调用 live 验证通过（run 2 + run 3 共 6 条 + 协调员 run 4 共 3 条，28/28 断言），宿主为 `~/workspace/codex-bin/` 副本（`/opt` 镜像仍缺 host），见 `LIMITATIONS.md` §1。 |
| OpenCode V2 Server Plugin | **已移出本次发布范围**（FIX-R2-03） | 不提供路径诊断，不再安装，不再有适配器代码。原因：FIX-R2-01 有界探针（额度恢复后一次真实 `pwd` 调用）证实，99 条真实事件里 `session.next.shell.started` 出现 0 次，`tool.execute.before` payload 只有 `{"command": "pwd"}`、无 `workdir`——cwd 无法稳定获取；timeline-only 降级已被终审 R2 §3.4 否决。证据与规格修订见 `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md` 与 `LIMITATIONS.md` §2。 |

通用入口 `runscope exec` 由 Node `spawn()` 启动子进程，可记录真实子进程 PID。它是显式包装模式，不声称能透明拦截任意第三方工具。

## 隐私

RunScope 默认**不保存**原始命令文本、stdout、stderr、环境变量、prompt 或对话 transcript，只保存路径、仓库根、时间、调用 ID、命令类别（`command_kind` / `command_family`）与退出码/耗时。落盘前有双重禁用字段门禁（顶层键检查 + 序列化文本扫描），违规拒绝写入。完整说明见 [`PRIVACY.md`](PRIVACY.md)；导出脱敏用 `runscope export --redact`。

## 局限

全部已知局限见 [`LIMITATIONS.md`](LIMITATIONS.md)，包括：Codex live 已验证（FIX-R1-03）、OpenCode 路径诊断已移出本次发布范围（FIX-R2-03）、Windows 真机验证通过（437/0/1，见 `LIMITATIONS.md` §5；符号链接解析仍未验证）、单写者假设、Post hook 的 `exit_code`/`duration_ms` 不回填、5000 规模单样本毛刺、性能数字在共享 VM 上测得、S0 保留条件（Codex 已关闭）。

## 测试与性能（实测，非门槛复述）

- 全套测试：**438/438 通过，0 失败**（`npm test`，Node v24.22.1；日志 `evidence/verify/fix-r3-01-rc5-test.log`；rc3 为 475/475，-37 来自 FIX-R2-03 删除的 OpenCode 测试：单元 21 + 插件安装 4 + CLI 13，减去新增的 1 个 uninstall 异常测试）。Windows 真机（rc5，本机两轮，独立核验 PASS）：**437 通过 / 0 失败 / 1 跳过（设计内）**，见 `LIMITATIONS.md` §5；Windows 数字不得写成 438/438。
- 40 组确定性合成轨迹混淆矩阵：**异常 20/20 命中，正常 0/20 误报**（独立 oracle，双重断言）。
- 热路径 capture p95：**1.694 ms**（FIX-R3-01 重跑，n=2000，阈值 < 10 ms；历史对照：rc5 封闭 1.724 ms、rc4 1.410 ms、rc3 1.709 ms、rc1 0.864 ms，均为共享 VM 波动）。详见 [`PERFORMANCE_REPORT.md`](PERFORMANCE_REPORT.md)。
- 首次 append p95（T013 重跑）：0.971 / 3.353 / 1.523 ms（2000 / 5000 / 10000 事件），阈值 < 10 ms。
- 冷路径 repo-root p95（T013 补测）：约 4.14 ms，目标 < 100 ms。
- 隐私扫描：禁用字段作 JSON 键在样本 JSONL 中出现 0 次（FIX-R3-01 六字段重扫，含 `env`；源码树带引号禁用键命中 7 处，全部核实非泄漏——`src/store/jsonl.ts` 注释 4 处、`tests/unit/privacy.test.ts` 注释 1 处与脏输入字面量 1 处、`tests/unit/store.test.ts` 断言 1 处；日志 `evidence/verify/fix-r3-01-rc5-privacy-scan.log`）。

## 发布与审查

- 发布 manifest：[`RELEASE_MANIFEST.json`](RELEASE_MANIFEST.json)（版本 `0.1.0`、状态 `RC`、冻结 commit、源码文件清单与 SHA-256、测试计数、证据路径、依赖清单）。
- 校验和：[`SHA256SUMS`](SHA256SUMS)（`sha256sum -c SHA256SUMS`）。
- 终审包索引：[`REVIEW_INDEX.md`](REVIEW_INDEX.md)；第 3 轮真实源码审查包：[`REVIEW_PACK_01.md`](REVIEW_PACK_01.md)、[`REVIEW_PACK_02.md`](REVIEW_PACK_02.md)（30 个 manifest 源码文件完整源码）。
- 性能报告：[`PERFORMANCE_REPORT.md`](PERFORMANCE_REPORT.md)；适配器能力矩阵：[`ADAPTER_MATRIX.md`](ADAPTER_MATRIX.md)；测试矩阵：[`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md)。
- 源码包：`release/runscope-0.1.0-rc8.zip`（最终冻结；SHA-256 与字节数见 `SHA256SUMS` 与 handoff；包内附 Git bundle `release/runscope-0.1.0-rc8.bundle`）。rc1 冻结证据（ZIP 329,661 B / SHA-256 `956949294b5db712…`）与 rc3 冻结证据（ZIP 2,001,299 B / SHA-256 `b5ef84911be48ed47f4acc3ce5cb7b50447839a27c84550acfd46fa7ff81d851`）不得改动，见 `REVIEW_INDEX.md` §9。rc6 与 rc7 冻结证据保留为历史，见 `REVIEW_INDEX.md` §11 与 §12。
- 审查报告：[`REVIEW_REPORT.md`](REVIEW_REPORT.md)（T013：P0 0 / P1 4 / P2 9，全部已修）；测试报告：[`TEST_REPORT.md`](TEST_REPORT.md)（T012 原文 FAIL 记录保留，FIX-01/FIX-01b 附录为重测 PASS）。
