# P035 RunScope — 已知局限（LIMITATIONS.md）

版本 `0.1.0`（RC），冻结基线 `4e4fe01`（完整 `4e4fe01e4293239991f895d5cc9d2c3f204757c2`；FIX-R2-06 合并点；内容冻结 commit 与打包 commit 见 `REVIEW_INDEX.md` §1 与 §11）。本文件如实记录全部已知局限；**未验证的事没有写成已验证**。凡本文件未列出的能力，均不得声称已验证。

## 1. Codex live hook 已验证（FIX-R1-03，终审 R1 P1-R1-03 已关闭）

- **LIVE_CHECK: PASSED**（2026-11-30 18:17–18:20 UTC）：在具备正常 `codex-code-mode-host` 的环境（`~/workspace/codex-bin/` 副本：host 为 76,965,136 B 真实 ELF，`--help` 正常；codex 0.164.0-alpha.9）上重做 live 验证，两轮确认运行（run 2、run 3）各 3 条真实 shell 调用全部执行、hook 真实触发，28/28 断言通过；协调员另亲自跑一轮 run 4（同款命令，3 条真实调用，断言 ALL CHECKS PASSED）。合计 **9 条真实调用**，逐项核对：`session_id`、`tool_use_id`、cwd、Pre/Post 事件关系、每条真实调用恰一条记录、命令未改写、无原始命令/输出泄漏。`src/` 零改动。
- S0 保留条件“Codex Hooks live 3 次合成调用未验证”**已由 run 2 + run 3（共 6 条）关闭**（run 4 为协调员独立复核）。T008 时的 0 次 live 事件是旧记录（本 VM 镜像缺 host），不再是当前状态。
- 遗留（仍为局限）：`/opt/hatch-image/bin/` 仍缺 `codex-code-mode-host`（镜像缺陷未修复），验证依赖 `~/workspace/codex-bin/` 副本；Post hook 的 `exit_code` / `duration_ms` 仍不回填（见 §7）。

## 2. OpenCode 路径诊断已移出本次发布范围（FIX-R2-03，2026-12-01）

- **本次发布不含 OpenCode 路径诊断。** `src/adapters/opencode.ts`、`integrations/opencode/`（插件 + vendor bundle）、全部 OpenCode 测试已删除；`runscope install opencode` 子命令已删除；`Adapter` 枚举只剩 `codex` / `exec`。不提供 timeline-only 降级——终审 R2 §3.4 已裁决：没有真实 cwd 的记录不是合格的路径 timeline。
- **移出证据（FIX-R2-01 有界探针，R2 §3.5 批准，额度恢复后一次真实调用）：** `evidence/adapters/opencode-cwd-probe/RUN4.md`（SHA-256 `ee41988e6cb2fa2d1dabc5979e543922e1f22ab341ca875e7d7f78415d9c818c`）。OpenCode 1.19.6，`opencode/hy4-flash-free`，一次真实 `pwd` 调用 exit 0；99 条真实服务器事件里 `session.next.shell.started` 出现 0 次（适配器唯一监听的事件在真实 agent-loop 调用里根本不触发，store 为空）；`tool.execute.before` payload 只有 `{"command": "pwd"}`，字符串 `workdir` 出现 0 次（`workdir` 是可选参数，只在模型想用非默认目录时才出现，默认目录本身在任何 payload 里都不出现）。结论是结构性的：按 payload 恢复 cwd 在最常见的默认目录情形下必然缺失。
- **旧状态作废：** 本节旧版（FIX-R1-02 探针 BLOCKED、三轮 154 条事件、免费额度耗尽、重探条件三选一）与 §3 旧版（live 事件一律 cwd-null、cwd 恢复方案未裁决）均为移出前的中间状态，不再是当前状态。重探不再进行；FIX-R2-02（关联验证）记为不适用——无 `shell.started` 可供关联。
- **规格修订：** `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`（与冻结规格同目录存放，一并提交；冻结规格原文不动）。历史探针证据（`evidence/adapters/opencode-cwd-probe/` run1–run4、`evidence/adapters/opencode-live-check.md` 等）保留不动，是移出决定的证据，不是现行功能。

## 3. （已撤销，随 OpenCode 适配器删除）

- 原 §3“Live OpenCode 事件一律 cwd-null（UNRESOLVED，无 session 级 finding）”已随适配器删除而撤销：本次发布不再产生任何 OpenCode 事件，无所谓 cwd-null 或 UNRESOLVED。旧的合成 `shell.started` 触发验证（FIX-R1-01 干净项目）与暖加载验证（T013 FIX-07）随代码一并失效，不再声称。

## 4. （已撤销，随 OpenCode 适配器删除）

- 原 §4“OpenCode 冷首载 stall（R2，OpenCode 侧）”已随适配器删除而撤销：无插件可加载，无所谓冷首载 stall。已安装的旧插件不在本次发布支持范围内，由用户自行删除。

## 5. Windows 真机验证通过（FIX-R2-06，终审 R3 §3 接受），符号链接解析仍未验证

- **Windows 真机验证通过：rc5 本机两轮，437 通过 / 0 失败 / 1 跳过（设计内）。**
  两轮日志、npm ci / typecheck / build、Windows smoke tests 06–11、真实子进程
  PID、Windows cwd_key、HTML 外部资源 0 均经独立核验 PASS；rc4 的 16 个失败
  全部关闭（含产品修复 #1/#2/#3、F-01 原子写与路径处理回归、F-11 Windows 路径
  脱敏回归、findRepoRoot 的 worktree / submodule / bare / GIT_DIR 覆盖）。
  Windows 数字不得写成 438/438。
- 唯一跳过项：`resolveCwd: symlink to a directory resolves to its real target`
  （`tests/unit/path-normalize.test.ts`）。本机 `symlinkSync` 报 EPERM——机器
  未开开发者模式、进程未提权，创建符号链接需要该权限；FIX-R2-06 #9 对此用
  `t.skip()` 作设计内跳过（EPERM/EACCES 时跳过整用例，含 symlink-loop 半段；
  其他错误仍抛出）。R3 裁决接受该跳过，不要求为了凑满 438 强制修改系统权限。
- **Windows 符号链接解析仍为未验证。** 跳过意味着 `resolveCwd` 经符号链接
  解析到真实目标这一行为在 Windows 真机上一次也没跑过，不得声称已验证。
- `splitAtomicTarget`（`src/store/jsonl.ts:211`）的边界情形：它以“含反斜杠或盘符”判断 Windows 风格路径；POSIX 文件名中合法的字面量反斜杠（如 `/tmp/foo\bar/baz.json`）会被误判为 Windows 风格并用 win32 切分，得出错误的目录/临时文件名。该边界未处理、未测试。
- Windows 文件系统行为（大小写、UNC、盘符）在代码中如实标注为 `WINDOWS_NOT_TESTED`；纯字符串逻辑经 fake fs 测试，不能冒充真机实跑。

## 6. 单写者假设

- Store 的 index 种子信任与 `sequence` 单调分配成立于**单写者假设**之下（见 `PRIVACY.md` §7）。跨进程同时 append 时 `sequence` 可能竞态（两个进程读到同一序号后各自 append），该竞态已披露，未修复；多进程并发写入同一 store 不在 MVP 保证范围内。
- `pruneStore` 是仓库内唯一的 JSONL 重写者，删后重建 index；除 `src/store/jsonl.ts` 外无其他文件写 `events.jsonl` / `findings.jsonl` 内容。

## 7. Post hook 的 `exit_code` / `duration_ms` 不回填

- Codex Post hook 解析到的 `exit_code` / `duration_ms` 会被丢弃：append-only store 没有按 `tool_call_id` 更新已有事件的操作。事件的 `exit_code` / `duration_ms` 因此恒为 Post 之前的值（通常为 null），除非事件来自 `runscope exec`（真实子进程退出码透传）。这是已披露的已知局限，后续 store 变更再议。

## 8. 5000 规模 26.886 ms 单样本毛刺已披露

- T012 首次 5000 规模测量中出现一个 **26.886 ms** 单样本 max（T012 附录 B；同一测量 p95 为 1.072 ms，p99 2.957 ms）。T013 重跑的 5000 规模样本为 [3.009, 3.353, 0.762, 1.181, 0.694] ms，毛刺未复现。裁决：单样本调度/GC 尾，不隐藏、不处理；阈值指标是 p95，不是 max。

## 9. 性能数字在共享 VM 上测得

- 全部性能数字均在共享 VM（1.5 共享 CPU、负载约 2、内存紧张）上测得，存在抖动；结论以 p95 < 10 ms 的量级余量为准（T014 重跑 warm capture p95 0.864 ms；T013 独立重跑 0.959 ms；首次 append p95 ≤ 3.353 ms），不承诺其他机器上的绝对数值。FIX-R3-01 重跑 warm capture p95 1.694 ms（n=2000；历史对照：rc5 封闭 1.724 ms、rc4 1.410 ms、rc3 1.709 ms、rc1 0.864 ms）。T012 原始 FAIL（warm capture p95 11.304 ms，源于每次 append 全量 `rebuildIndex()`）已由 FIX-01/FIX-01b 修复并重测 PASS；T012 原文 FAIL 记录保留在 `TEST_REPORT.md` 中，未改写。

## 10. S0 保留条件仍为外部依赖

- S0 门禁的保留条件只剩一个：(a) Codex live hook——**已关闭**（FIX-R1-03，见 §1）。原条件 (b) OpenCode session 关联随适配器移出而消除，不再跟踪（见 §2）。
- 40 组轨迹的混淆矩阵（异常 20/20、正常 0/20）是**确定性合成数据**，不是真实用户流量的误报率；不得以此宣称真实世界误报率为零。

## 11. 其他已登记的边界

- `runscope exec` 是显式包装模式，不声称透明拦截任意第三方工具；未安装适配器、绕过 hook 或运行在远端环境中的调用不会被捕获。
- 命令分类器只做严格形式匹配：复杂 shell 语法（变量展开、命令替换、管道、脚本函数、多行）一律 `UNKNOWN` / `OTHER`，不扩大 regex；`dir` 在 POSIX 按大小写敏感处理（`DIR` 在 CMD 下本是合法探测，但分类器无法从字符串知 shell），属 fail-closed 选择。
- 远端容器、SSH、WSL 跨边界路径与宿主路径未保证完全一致；未提供远端 cwd 时标记 host/remote scope。
- 报告 HTML 不把正常的跨目录工作标成红色故障；异常只使用少量醒目颜色。
- `evidence/adapters/opencode-live-probe/proj/.opencode/node_modules/`（63 MB，T009 探针装的 SDK）未入 git，仅占磁盘，不在源码包内。
