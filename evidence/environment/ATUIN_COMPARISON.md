# P035-T001 — Atuin 差异核对（ATUIN_COMPARISON.md）

- 任务：P035-T001｜环境与竞争/采集可行性探测
- 核对时间：2026-11-30 00:44–00:58 UTC
- 核对对象版本：**Atuin 18.25.1**（commit `a4c2ee46b4341872e7b74688b604cb065da91e40`），官方 GitHub release tarball 直下实测；系统 PATH 原本未安装（`command -v atuin` exit 1）。
- 依据：
  1. 本地实测：`atuin --version` / `--help` / `stats|threads|history|search|hook` 子命令 help（日志 `spike-t001/logs/atuin-help.txt`、`atuin-subcommand-help.txt`）；tarball SHA-256 `bd586c8c5ba631c3e545b1665fdd0bfc1d8aa4954e6b6a488dc712c8d8a89f10` 与 release 公布值一致。
  2. 公开文档：https://github.com/atuinsh/atuin 、https://docs.atuin.sh/ （Threads 页 18.24）、https://atuin.sh/atuin-for-agents/
  3. tarball 内 `CHANGELOG.md`（164,095 B）与 `README.md` 全文 grep。
- 判定标准（计划书 §0.1 第一项）：Atuin 当前版本是否已提供与 RunScope 同等的 `CD_NOT_PERSISTED` / `PATH_PROBE_LOOP` 诊断及可复核报告。只看公开文档与可免费获得的版本，不猜测未公开能力。

## 1. Atuin 已有的能力（RunScope 不得当作创新点）

| 能力 | 证据 |
|---|---|
| 记录每条命令的 cwd、退出码、时长、hostname、session | README / docs：history 记录 exit codes, working directories, hosts, durations；`atuin search --cwd . --exit 0 <q>` 可按目录/退出码过滤 |
| Agent 会话（Threads）捕获：Claude Code、Codex、OpenCode、Copilot 等 | docs.atuin.sh Threads 页：daemon 记录 agent sessions 为 threads；`atuin threads list/show/search/tail/import/push/resume`；`atuin hook install codex/opencode` |
| 跨机器同步（端到端加密）与 MCP 历史检索 | `atuin mcp`、sync/login/register；`atuin search` 可作 agent 上下文 |
| 统计与去重 | `atuin stats`（top 命令、ngram-size 连续命令统计）、`atuin history dedup`（删同 command+cwd+hostname 重复条目） |
| Shell history 搜索 UI（Ctrl-R） | `atuin search --interactive`，按 session / directory / workspace 过滤 |

## 2. RunScope 专属诊断：Atuin 是否已有等价物

| RunScope 诊断 | Atuin 对应物 | 结论 |
|---|---|---|
| `CD_NOT_PERSISTED`：`cd` 意图未跨调用持久化，下次调用回到原 cwd | **无**。Atuin 只记录每条命令的 cwd，可供人事后翻查；无“cd 意图→下次调用 cwd 回落”的规则、无此类 finding、无报告。CLI help 与 CHANGELOG 全文 grep `diagnos|probe|persist|CD_NOT_PERSISTED` 均为 0 命中（仅 README 一处图片 alt 文含 `finding a command`，指搜索到命令，与诊断无关）。 | 未发现等价 |
| `PATH_PROBE_LOOP`：同一可靠 session、同 cwd、90 秒内连续 ≥3 次 `pwd/ls` 等路径探测 | **无**。`atuin stats --ngram-size` 统计连续命令出现频次（top-N 统计），不判定循环、不产 finding、不报时间窗口；`history dedup` 只删完全重复条目。两者都不是“同目录连续探测循环”诊断。 | 未发现等价 |
| 可复核报告（规则 + 证据事件 ID + 时间跨度 + cwd 的确定性报告） | **无**。Atuin 的输出形态是 history 搜索结果、thread 转录、`stats` 统计表，无按规则生成的诊断报告、无 finding schema、无 `PATH_PROBE_LOOP`/`CD_NOT_PERSISTED` 规则常量。 | 未发现等价 |
| 路径连续性时间线（session 锚点、REPO_SWITCH / ANCHOR_RETURN 转换事实） | **部分基础数据有，诊断层无**。Atuin 有 cwd + session + 时间戳，可拼出轨迹，但不做 transition 分类、不标 anchor、不做仓库切换判定。 | 基础层重叠，诊断层无等价 |

否定性核查方法（避免“没搜到就当没有”的草率结论）：
- 本地 CLI 全量 help（`--help` + 5 个核心子命令 help，共 234 行）grep `diagnos|loop|detect|anomal|report|finding|probe|persist`：**0 命中**。
- tarball 内 `CHANGELOG.md` grep `diagnos`：**0 命中**；`README.md` grep `diagnos`：**0 命中**；`diagnos|probe loop|cd_not_persisted|path_probe|anomal|finding` 全文 grep 仅 1 命中（README 图片 alt 文，与诊断无关）。
- docs 检索 `site docs.atuin.sh diagnose OR "path probe" OR "cd not persisted" OR loop detection`：返回结果无 Atuin 诊断页（仅 Threads/统计类页面）。

## 3. 功能对照表（摘要）

| 维度 | Atuin 18.25.1 | RunScope（规划，待施工） |
|---|---|---|
| 记录 cwd / session / 退出码 / 时长 | 有 | 有（JSONL，字段更少） |
| Agent thread 捕获与跨机续跑 | 有（threads + sync） | 无（非目标） |
| Shell history 搜索 / MCP 检索 | 有 | 无（非目标） |
| `CD_NOT_PERSISTED` 诊断 | 无 | 核心规则（T006） |
| `PATH_PROBE_LOOP` 诊断 | 无 | 核心规则（T006） |
| 确定性 finding + 证据报告 | 无 | 核心交付（T011） |
| 不存原始命令（隐私默认） | 否（存完整命令文本，属 history 产品） | 是（仅 `command_kind`/`command_family`） |
| 本地离线运行 | 可（sync 可选） | 是（无 sync、无遥测） |

## 4. 附带发现（非 Atuin，不改变 S0 结论，提请协调员注意）

- 检索中发现另一款工具 **onpath**（onpath.run）：本地 agent 监控，以 `onpath run -- <agent>` 包装运行，检测重复失败/编辑循环/无进展会话并出本地 Markdown 报告。它做的是“agent 陷入循环”检测（失败签名、编辑 churn），**不是路径连续性诊断**（无 cwd 锚点、无 `cd` 未持久化、无路径探测循环规则），且不在本卡 S0 核对范围内（S0 只问 Atuin）。记录在此供后续竞品跟踪参考，不影响本卡结论。

## 5. 结论

**Atuin 18.25.1 未提供与 RunScope 同等的 `CD_NOT_PERSISTED` / `PATH_PROBE_LOOP` 诊断及可复核报告。** 重叠仅限“记录 cwd/session/命令历史”的基础层，诊断层无等价物。S0 第一项 **PASS**，不触发 NO-GO。限制：结论基于当前公开版本 v18.25.1 与公开文档；Atuin 后续版本若补齐此类诊断，需在发布前重核（T014 核对项）。
