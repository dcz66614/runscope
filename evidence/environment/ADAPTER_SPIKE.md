# P035-T001 — 适配器 Spike（ADAPTER_SPIKE.md）

- 任务：P035-T001｜环境与竞争/采集可行性探测
- 探测时间：2026-11-30 00:43–00:58 UTC
- 官方文档（本卡核对时抓取的版本）：
  - Codex Hooks：https://learn.chatgpt.com/docs/hooks （页面自述为 release behavior reference）
  - OpenCode V2 Server Plugin：https://opencode.ai/docs/build/plugins/server
- Spike 产物（全部隔离文件，未动 `src/**` 与用户既有配置）：
  - `spike-t001/proj/.codex/hooks.json` — 仅注册 `PreToolUse`/`PostToolUse` matcher `Bash`，调用只读观察脚本
  - `spike-t001/proj/.codex/hooks/runscope-spike.mjs` — hook 观察脚本（读 stdin JSON → 只提字段 → 写 JSONL）
  - `spike-t001/logs/hook-events-synthetic.jsonl` — 6 条合成事件解析记录
  - `spike-t001/logs/codex-exec-live.log` — 真机 `codex exec` 完整输出（37 行）
  - `spike-t001/logs/env-probe.log` — 环境命令日志
- 隐私：spike 日志只含字段名、合成命令的 SHA-256、布尔标志与耗时；**不存原始命令、stdout、stderr、环境变量、prompt、transcript**。全部 3 条合成命令为 `pwd` / `ls` / `cd <合成目录> && pwd`。

## 1. Codex Hooks：文档字段（官方文档原文依据）

官方文档“Common input fields”表（每条命令 hook 在 stdin 收到一个 JSON 对象）：

| 字段 | 类型 | 文档原义 |
|---|---|---|
| `session_id` | `string` | Current Codex session id. Subagent hooks use the parent session id. |
| `cwd` | `string` | Working directory for the session |
| `hook_event_name` | `string` | Current hook event name |
| `transcript_path` | `string \| null` | Path to the session transcript file, if any |
| `model` | `string` | Codex-specific extension. Active model slug |

`PreToolUse` 附加字段：`turn_id`、`tool_name`（Bash 即 shell）、`tool_use_id`（Tool-call id for this invocation）、`tool_input`（Bash 用 `tool_input.command`）。
`PostToolUse` 附加字段：同上 + `tool_response`（Bash 含输出；非零退出码后同样触发——“it also runs after commands that exit with a non-zero status”）。
关键行为（文档原文）：
- `Exit 0 with no output is treated as success and Codex continues.`——只读观察 hook 不返回任何内容即不干预。
- `PreToolUse` 只有返回 `permissionDecision: "deny"` / `updatedInput` / exit 2 时才会阻止或改写调用；RunScope hook 不返回这些字段，因此**设计上不改变命令、审批或 sandbox**。`PermissionRequest` hook 与之分离，RunScope 不注册。
- Hook 超时默认 600 秒；本 spike 设 `timeout: 10`。
- 非托管 hook 需 review/trust 才能运行；本卡 live 调用使用 `--dangerously-bypass-hook-trust`（文档提供的自动化绕行旗标，仅用于已审查的 hook 源），未改动用户信任存储。
- Shell 命令覆盖：`PreToolUse`/`PostToolUse` 对 `Bash` 与统一 exec（`exec_command`，亦 match `Bash`）均可观察；但“Some specialized tool paths can opt out of the default hook path”——hook 不是完整 enforcement 边界（对 RunScope 观察用途可接受，T008 记录为限制）。

## 2. Codex hook 解析脚本：合成事件验证（6/6 通过）

方法：按上述文档 schema 构造 3 条 PreToolUse + 3 条 PostToolUse 合成 JSON（session `thr_synth_001`，cwd `/tmp/p035-spike/proj`，tool_use_id `call_synth_001–003`，合成命令 `pwd` / `ls` / `cd … && pwd`），逐条喂给 `runscope-spike.mjs`，核对输出记录。

| 检查项 | 结果 |
|---|---|
| Hook 退出码 | 6/6 exit 0 |
| Hook stdout 静默（无 context 注入） | 6/6 空 stdout |
| `session_id` 提取 | 6/6 = `thr_synth_001` |
| `tool_use_id` 提取 | 6/6 与输入一致 |
| `cwd` 提取 | 6/6 = `/tmp/p035-spike/proj` |
| Pre/Post 同 `tool_use_id` 的 `command_sha256` 一致（未改写对照） | 3/3 对一致 |
| `tool_response_present` 标志 | 仅 3 条 Post 为 true，3 条 Pre 为 false |
| JSON 解析错误 | 0 |
| Hook 进程内耗时（`hook_duration_ms`，含 Node 进程启动后到写盘前） | min 2.218 ms / mean 5.093 ms / max 16.137 ms（n=6） |

结论：给定文档 wire format，字段提取、Pre/Post 配对、改写对照均成立。脚本本身不做字段猜测：缺失字段记 `null`，不补默认值。

## 3. Codex 真机调用：已尝试，未能观察到 hook 触发（缺口如实记录）

执行（exit 0，日志 37 行，`spike-t001/logs/codex-exec-live.log`）：

```text
codex exec --dangerously-bypass-hook-trust -s read-only -C <spike proj> \
  "Run exactly three separate shell tool calls, in this order, and nothing else: first pwd, then ls, then pwd. ..." < /dev/null
```

结果：
- `codex exec` exit 0；模型已接通（`tokens used 39,985`），但三次 shell 调用全部失败，模型最终结论原文：`All three calls failed: the shell tool host was unavailable. No commands ran.`
- 根因（日志三次重复）：`ERROR codex_core::tools::router: error=failed to spawn code-mode host /opt/hatch-image/bin/codex-code-mode-host: No such file or directory (os error 2)`；`ls /opt/hatch-image/bin/` 核实确无该二进制（仅有 `codex` 与 `codex-resources`）。另有 WebSocket 连接失败后回落 HTTPS 的警告，与 shell 失败无关。
- **hook 事件记录：0 条**（`hook-events-live.jsonl` 未生成）。hook 未被触发是因为 shell 工具宿主根本未能启动，不是 hook 配置或字段问题；`--dangerously-bypass-hook-trust` 的警告正常出现，说明 hook 层已加载。
- 第一轮尝试另有教训：未加 `< /dev/null` 时 `codex exec` 在 stdin 管道上等待 270 s 超时（exit 124），输出 `Reading additional input from stdin...`（见 ENVIRONMENT.md §7）。

**缺口声明：本卡未做真机 Codex agent 调用的 hook 触发验证。** S0 判定第 2 项的 PASS 依据是官方文档字段保证 + 合成 schema 验证（§1–§2），不是 live 触发。**T008 前置条件：在 shell 工具宿主完好的 Codex 安装上重做 3 条合成 shell 调用 live 验证（session_id / tool_use_id / cwd 三字段 + Pre/Post 配对 + 改写对照）；若 live 字段与文档不符，立即停工复核 S0。**

## 4. OpenCode V2：文档字段与 session quality 判定

官方文档 `ShellCreateBefore` 公布的完整类型（逐字）：

```ts
interface ShellCreateBefore {
  command: string
  cwd: string
  timeout: number
  shell: string
  env: Record<string, string | undefined>
}
```

- **有 `cwd`：3 条合成调用验证的是 `cwd` 字段的存在性——文档类型已确认；本地无 OpenCode，未做真机调用。** T009 安装后（npm `opencode-ai`，registry 最新 1.19.6）用最小 V2 插件实测 `create.before` 回调收到的 `cwd`。
- **无 session ID、无 OS PID**：该类型无 `sessionID` / `pid` 字段。文档另有 `ctx.session` 与 session hooks（如 `PermissionEvaluation.sessionID`、`ctx.session.context({ sessionID })`），以及 `ctx.tool.hook("execute.before")`，但 **`ToolExecuteBefore` 的完整字段未在该文档页公布**（页内仅引用名，无接口体），因此 shell 事件与 session 的可靠关联**未证实**。T009 须先查 SDK 类型/实测，再决定能否做 `session_quality=exact`，否则按项目书降级为 workspace 级时间线（`session_quality=workspace/unknown`，不做 session 级 loop finding）。
- 能力边界（文档原文）：“Modify shell commands, working directories, timeouts, executables, or environment variables before execution.”——插件**能**改这些字段；RunScope 插件必须只读（不赋值 `event.command/cwd/timeout/env`），T009 以代码审查 + 实测（命令、cwd、timeout、env、权限前后对照）证明未改。
- **Session quality 判定（本卡结论）：Codex = `exact`（文档字段完备，待 T008 live 复核）；OpenCode = `workspace` / `unknown`（仅 `cwd` 确认，session 关联未证实，禁止 session 级 finding 直至 T009 实测）。**

## 5. S0 相关小结（详见回执 S0 判定）

- 观察 hook 不改命令/审批/sandbox：设计 + 文档 + 合成对照支持；live 对照未观察到（缺口同 §3）。
- 热路径性能：单次 hook 调用进程内耗时均值 5.09 ms、最大 16.14 ms（n=6，含 Node 启动）；这是 spike 脚本的上限式测量，不是产品热路径（T012 以 1,000 条 append 实测 p95 <10 ms 为准）。无明显不可达证据。
