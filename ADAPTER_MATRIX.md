# P035 RunScope — Adapter Matrix (FIX-R2-03 最终冻结)

版本 `0.1.0`（RC），冻结基线 `5f0d924`；内容冻结 commit 与打包 commit 见
`REVIEW_INDEX.md` §1 与 §9。本文件是项目书所列交付物
`ADAPTER_MATRIX.md`：每个适配器的能力、已验证项与未验证项均按证据写，
未验证的事没有写成已验证。字段语义与测试矩阵见 `docs/TEST_MATRIX.md`；
完整局限见 `LIMITATIONS.md`。

## 1. 能力总表

| 适配器 | session | cwd | tool_call_id / os_pid | live 验证 | 状态 |
|---|---|---|---|---|---|
| Codex CLI Hooks（主） | `exact`（真实 `session_id`） | 真实 cwd | `tool_call_id` 真实；`os_pid` 恒 null | 9 条真实调用，28/28 断言 | **已验证**（FIX-R1-03） |
| `runscope exec`（显式包装） | 恒 null（workspace） | 调用方 `--cwd` | 无 `tool_call_id`；真实子进程 PID + 退出码 | 真实子进程探针（T013 F-07 修复前） | **已验证**（显式包装范围） |

OpenCode V2 Server Plugin **不在本表**：已随 FIX-R2-03 移出本次发布范围（见 §3）。本次发布只含上表两个采集入口。

## 2. Codex CLI Hooks（`src/adapters/codex.ts`）

- 输入：`PreToolUse` / `PostToolUse` stdin JSON（`Bash` / `exec_command`）。
- 字段：`session_id`、`tool_use_id`、cwd 均真实；同一 `tool_use_id` 的
  Pre 与 Post 只产生一个事件；`os_pid` 恒 null（hook 进程 PID 永不冒充）。
- Live 验证 **PASSED**（FIX-R1-03，2026-11-30 18:17–18:20 UTC）：
  宿主为 `~/workspace/codex-bin/` 副本（`codex-code-mode-host` 76,965,136 B
  真实 ELF，`--help` 正常；codex 0.164.0-alpha.9）；run 2 + run 3 各 3 条
  真实 shell 调用全部执行、hook 真实触发，28/28 断言通过；协调员另亲
  自跑 run 4（同款命令，3 条真实调用，断言 ALL CHECKS PASSED）。合计
  9 条真实调用。证据 `evidence/adapters/codex-live-check.md` §8，
  日志 `evidence/test-logs/fix-r1-03-run4.log`、
  `evidence/test-logs/fix-r1-03-verify-run4.log`。
- 单元测试：19/19（适配器套件）。T013 真实入口端到端探针亦通过。
- 遗留：`/opt/hatch-image/bin/` 仍缺 `codex-code-mode-host`（镜像缺陷，
  验证依赖副本）；Post hook 的 `exit_code` / `duration_ms` 不回填
  （append-only store 无按 `tool_call_id` 更新操作；事件值恒为 Post
  之前的值，通常为 null）。
- S0 保留条件“Codex live 3 次合成调用”已由 run 2 + run 3 关闭。

## 3. OpenCode V2 Server Plugin——已移出本次发布范围（FIX-R2-03）

- **本次发布不含 OpenCode 路径诊断。** `src/adapters/opencode.ts`、`integrations/opencode/`（插件 + vendor bundle）、`tests/unit/opencode-adapter.test.ts`、`tests/integration/opencode-plugin-install.test.ts` 已全部删除；`runscope install opencode` 子命令已删除；`Adapter` 枚举只剩 `codex` / `exec`。不提供 timeline-only 降级（终审 R2 §3.4 已否决：没有真实 cwd 的记录不是路径时间线）。
- **移出原因（FIX-R2-01 有界探针，额度恢复后一次真实调用）：** 99 条真实服务器事件里 `session.next.shell.started` 出现 0 次，`tool.execute.before` payload 只有 `{"command": "pwd"}`、无 `workdir`；当前适配器唯一监听的事件在真实 agent-loop 调用里根本不触发，store 为空。证据 `evidence/adapters/opencode-cwd-probe/RUN4.md`（SHA-256 `ee41988e6cb2fa2d1dabc5979e543922e1f22ab341ca875e7d7f78415d9c818c`）。
- **规格修订：** `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`（与冻结规格同目录存放，一并提交；冻结规格原文不动）。FIX-R2-02（关联验证）记为不适用——无 `shell.started` 可供关联。
- **历史证据保留：** `evidence/adapters/opencode-*.md`、`evidence/adapters/opencode-cwd-probe/`、`evidence/adapters/opencode-live-probe/` 是移出决定的证据，不是现行功能；`runscope uninstall` 不再清理已安装的旧插件（用户自行删除 `.opencode/plugins/runscope/` 与 `opencode.json(c)` 中的声明）。
- **Codex 适配器不受影响**（见 §2）。

## 4. `runscope exec`（显式包装，`src/cli.ts` 的 `cmdExec`）

- 注意：`IMPLEMENTATION_PLAN.md` §2.1 列出的 `src/adapters/exec.ts`
  并不存在——`exec` 从不是独立适配器文件，实现就是 `src/cli.ts` 的
  `runscope exec` 子命令（见 `docs/TEST_MATRIX.md` §11）。
- 行为：Node `spawn()` 启动子进程，记录真实子进程 PID、退出码与耗时
  （`adapter: 'exec'`）；显式包装模式，不声称透明拦截任意第三方工具。
- 信号杀死时返回 127 并误报“command not found”（T013 F-07）已由 FIX-02
  修复；真实 PID/退出码透传经探针验证（T013 审查）。

## 5. Windows 真机验证通过（FIX-R2-06，终审 R3 §3 接受）

- **Windows 真机验证通过**：rc5 本机两轮，437 通过 / 0 失败 / 1 跳过（设计内）；
  F-01/F-11 修复已在 Windows 真机上回归通过（见 `LIMITATIONS.md` §5）。
  唯一未验证项：Windows 符号链接解析（resolveCwd symlink 用例因本机无符号
  链接权限而设计内跳过）。
