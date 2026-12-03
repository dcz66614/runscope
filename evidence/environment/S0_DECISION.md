# P035 S0 门禁裁决（协调员亲自验收，2026-11-30 01:0x UTC）

- 依据：T001 分支 `t001-env-spike` commit `4b658967bb3d900549f45339fe5432afea75c19b`，已合并入 main。
- 协调员亲自核对（非只信回执）：
  - 10 个文件 SHA-256 与回执逐项一致；工作区干净，main 仍为 base 之上的快进合并；无 `src/` 创建；用户 `~/.codex` 未动（分支 diff 仅含 `evidence/`）。
  - Atuin：release `.sha256` 文件亲自 curl 核对，`bd586c8c…f10` 与回执一致；两份 help 日志亲自重 grep `diagnos|loop|detect|anomal|report|finding|probe|persist` 均为 0 命中（共 234 行）；子命令只有 search/stats/history/threads/resume/mcp/sync 等，无诊断子命令。
  - Codex 合成 hook：亲自重构 6 条合成事件喂 `runscope-spike.mjs`，6/6 通过，Pre/Post `command_sha256` 与工人日志逐字节一致（`a1159e9d…` / `c7b68ac3…` / `e401e8eb…`），stdout 均空、exit 均 0；均值耗时在我重跑时约 2.8–6.5 ms。
  - Codex 真机：`codex-exec-live.log` 亲自读过——3 条 ERROR `failed to spawn code-mode host`（行 30–32）+ 1 条警告（行 17）；`tokens used 39,985`（行 35–36）；`codex-code-mode-host` 经 `ls /opt/hatch-image/bin/` 亲自确认不存在。0 条 live hook 事件属实。
  - 一处证据缺口（不改变结论）：回执称 atuin tarball 下载与 SHA 校验记在 `env-probe.log`，但该日志实际只含环境命令（23 行），无下载/SHA 行；Atuin 哈希已由我直接对 release `.sha256` 文件独立核对一致，help 日志亦在盘，故结论不受影响。记录在此备查。
- 裁决：**S0 PASS，可进 T002**。五项逐项判定见 `ATUIN_COMPARISON.md` §5 与 `ADAPTER_SPIKE.md` §5。
- 保留条件（T008 前置，不阻断 T002–T007）：Codex Hooks 的 session_id/tool_use_id/cwd 尚未在真机 agent 调用上触发验证（本 VM 缺 `codex-code-mode-host`，属镜像缺陷）。T008 必须在 shell 宿主完好的 Codex 安装上重做 3 条合成 shell 调用 live 验证；若 live 字段与文档不符，立即停工复核 S0。
- OpenCode：本地 NOT_INSTALLED（registry 1.19.6 仅参考）；`ShellCreateBefore` 仅 {command, cwd, timeout, shell, env}，无 sessionID/PID，session 关联未证实——T009 实测前只做 workspace 级时间线，禁止 session 级 finding。
- Windows：WINDOWS_NOT_TESTED。
