# P035-T001 — 环境发现与版本锁定（ENVIRONMENT.md）

- 任务：P035-T001｜环境与竞争/采集可行性探测
- 探测时间：2026-11-30 00:43–00:58 UTC（`date -u` 实测）
- 工作区：`~/workspace/projects/P035-runscope/`，分支 `t001-env-spike`
- BASE_COMMIT：`5b3e8e4a4c626394ee1930d32058cc456199e5e8`
- 原始日志：`spike-t001/logs/env-probe.log`（本节每条命令均出自该日志）
- 脱敏：家目录一律写作 `$HOME`；不记录真实用户名、密钥、真实项目路径。

## 1. 实测环境（计划书 §1.1 逐条命令）

| 项目 | 实测值 | 命令 | exit |
|---|---|---|---|
| OS / 内核 | `Linux htch-runtime 7.0.0-44-generic #1 SMP PREEMPT_DYNAMIC Fri Nov  6 01:23:31 UTC 2026 x86_64 x86_64 x86_64 GNU/Linux` | `uname -a` | 0 |
| Node.js | `v24.22.1`（目标 24.x，符合） | `node -v` | 0 |
| npm | `10.9.4` | `npm -v` | 0 |
| Git | `git version 2.43.0` | `git --version` | 0 |
| 平台/架构 | `linux x64` | `node -p "process.platform + ' ' + process.arch"` | 0 |
| Python（spike 脚本用） | `Python 3.12.3` | `python3 --version` | 0 |
| Codex CLI | `codex-cli 0.164.0-alpha.9`，位于 `/opt/hatch-image/bin/codex` | `codex --version`；`command -v codex` | 0 |
| OpenCode | **NOT_INSTALLED**（`command -v opencode` exit 1） | `command -v opencode` | 1 |
| Atuin | **NOT_INSTALLED 于系统 PATH**（`command -v atuin` exit 1）；但本卡已从官方 GitHub release 临时下载 v18.25.1 二进制实测，见 §3 | `command -v atuin` | 1 |

## 2. Codex 登录/可用状态

- `codex login status`（exit 0）输出：`API key configured`（codex 自身掩码显示），未索要、未记录任何凭证。
- 同一登录态下一次真实 `codex exec` 调用确实发出了模型请求（日志见 `spike-t001/logs/codex-exec-live.log`，`tokens used 39,985`），说明认证有效、模型可达。
- **但本 VM 的 Codex shell 工具宿主缺失**：三次 shell 调用全部失败，模型结论原文为 `All three calls failed: the shell tool host was unavailable. No commands ran.`；日志中三次重复 `ERROR codex_core::tools::router: error=failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: No such file or directory (os error 2)`；另有 WebSocket 连接失败后回落 HTTPS 的警告（不影响结论）。
- 已核实：`ls /opt/hatch-image/bin/` 仅有 `codex` 与 `codex-resources`，确无 `codex-code-mode-host`。这是本 VM 镜像缺陷，不是 hook 机制问题。后果：**本卡未能在真机 Codex agent 调用上观察到 hook 实际触发**（见 ADAPTER_SPIKE.md §3）；T008 在健康 Codex 安装上重做 live 3-call 验证是前置条件。

## 3. Atuin / OpenCode 本地实测方式与版本

- **Atuin v18.25.1（a4c2ee46b4341872e7b74688b604cb065da91e40）**：官方 release tarball `atuin-x86_64-unknown-linux-gnu.tar.gz`，SHA-256 `bd586c8c5ba631c3e545b1665fdd0bfc1d8aa4954e6b6a488dc712c8d8a89f10`（与 release 公布的 `.sha256` 文件逐字节一致），直接解包运行，未执行官方 setup 脚本——**刻意避开** setup 脚本会向 `~/.bashrc` 追加 init 行、并因 `~/.codex` 存在而自动安装 Codex hook 的行为（任务禁改用户既有 hook 配置）。二进制与 tarball 已从工作区删除（共约 83 MB），仅保留 `--version` / `--help` / 子命令 help 日志（`spike-t001/logs/atuin-help.txt`、`atuin-subcommand-help.txt`）与上述哈希。`atuin --version` / `--help` 均 exit 0。
- **OpenCode**：本地未安装；未执行全局安装（`npm view opencode-ai version` 查询到 registry 最新为 `1.19.6`，仅作版本参考，未安装、未运行）。能力判定以官方 V2 文档为准（见 ADAPTER_SPIKE.md §4），T009 安装后重核。

## 4. Windows

- **WINDOWS_NOT_TESTED**：本卡只在 Linux VM 实跑；无 Windows VM。计划书 §1.2 的 PowerShell 命令未执行。

## 5. 测试框架（供 T002 选用，非本卡决定）

- Node 24 自带 `node:test` + `node:assert`，零依赖可用；TypeScript 5.x 尚未安装（T002 按 lockfile 锁定精确 patch）。本卡不新立测试框架决定，只记录可用性。

## 6. 用户既有配置处理

- `~/.codex/config.toml` 只读查看：含既有 `[projects."…/turnkeep-work"]` trust 与若干 MCP server 配置，**未修改**。本卡 hook 实验全部使用隔离目录 `evidence/environment/spike-t001/proj/`（自带 `.codex/hooks.json`），未动 `~/.codex` 下任何文件。
- `src/**` 未触碰（本卡只创建 `evidence/` 下文件）。

## 7. 本 VM 执行环境注意事项（实测教训）

- `/tmp` 在不同 exec 会话间不共享（本卡第一轮 spike 文件在一次服务重启后全部消失，工作区 git 分支未受影响）。全部 spike 产物已改放持久工作区路径 `evidence/environment/spike-t001/`；后续任务不要把唯一证据放 `/tmp`。
- `codex exec` 在 stdin 为管道时会在启动阶段等待 stdin EOF（第一轮 270 s 超时 exit 124，输出 `Reading additional input from stdin...`）。第二轮加 `< /dev/null` 后正常启动。
