# P035-T009 — OpenCode Live Check (实测证据)

- 任务：P035-T009｜OpenCode V2 适配器
- 实测时间：2026-11-30 02:04–02:31 UTC
- 实测人：T009 任务工（全新会话）
- 结论：**LIVE_CHECK: FAILED** — OpenCode 1.19.6 已按官方渠道安装并可运行，
  但 0 次 hook 事件被观测到：一次 `opencode run` 探针在模型调用阶段挂起
  240 秒（exit 124），四次 `opencode serve` 探针中探针插件一次也未被服务端
  导入（setup 日志行 0 行）。未伪造任何 hook 事件；合成样本全部标
  `synthetic: true`（见 `opencode-samples.jsonl`）。
- 适配器交付状态：按文档 wire format + 合成验证交付（14 个单元测试，
  全量 384/384 通过）；live 复测列为 T013 复核项。

## 1. 环境与安装（命令原文与输出原文）

T001（2026-11-30 00:43–00:58 UTC）记录 opencode 为 NOT_INSTALLED；本卡先复核，
再按官方文档走最小安装路径尝试一次。

```text
$ command -v opencode; opencode --version
(command not found, exit 127 — 与 T001 一致)

$ npm view opencode-ai version
1.19.6

$ npm install -g opencode-ai@1.19.6
exit=0
added 3 packages in 2m
```

安装来源：npm registry 官方包 `opencode-ai@1.19.6`（OpenCode 官方文档
`https://opencode.ai/docs/` 所列 npm 安装路径；同一页面另有
`curl -fsSL https://opencode.ai/v2/install | bash`，本次未用）。
只装 CLI 本体，未注册账号、未绑卡、未输入任何凭据。完整安装日志（磁盘，
不入 commit，`.gitignore` 含 `*.log`）：
`evidence/test-logs/t009-opencode-install.log`（24 字节，仅 `added 3 packages` 行）。

安装后 `opencode` 不在默认 PATH 内（npm 全局 bin 目录
`/home/hatch/.npm-global/bin` 未进 PATH），须用绝对路径调用：

```text
$ ls -la /home/hatch/.npm-global/bin/opencode
lrwxrwxrwx 1 root nogroup 48 Nov 30 02:06 /home/hatch/.npm-global/bin/opencode -> ../lib/node_modules/opencode-ai/bin/opencode.exe

$ /home/hatch/.npm-global/bin/opencode --version
1.19.6

$ uname -a
Linux htch-runtime 7.0.0-44-generic #1 SMP PREEMPT_DYNAMIC Fri Nov  6 01:23:31 UTC 2026 x86_64 x86_64 GNU/Linux

$ node -v
v24.22.1
```

`opencode models`（未输凭据，仅列出可用模型）包含一个 `opencode` provider
的免费模型（`opencode/hy4-flash-free` 等 11 个 `*-free` 模型），故 live 探针
选用 `opencode/hy4-flash-free`。未打开、未读取任何 opencode 配置文件内容
（可能含凭据）；只用了 CLI 自身列出的模型名。

## 2. Live 探针设置（命令原文）

探针项目（工作区内持久目录，不入 `/tmp`；文件入 commit）：
`evidence/adapters/opencode-live-probe/proj/`（含空子目录 `sub/`）。
插件位置：`proj/.opencode/plugins/runscope-live/index.ts`
（官方文档 `https://opencode.ai/docs/build/plugins/`：
“Plugins under `.opencode/plugins/` load automatically”）。

探针插件只做只读观察：注册 `ctx.shell.hook("create.before")`，
回调内只读 `command`（记 SHA-256）、`cwd`、`shell`、`timeout` 与 `env`
存在性，写 JSONL 日志 `hook-events-live.jsonl`；绝不赋值
`event.command/cwd/timeout/env`，不存原始命令、输出或环境变量。
三个变体依次实测（同一文件，先后覆盖；最终留盘为变体 3）：

| 变体 | 导出形式 | 目的 |
|---|---|---|
| 1 | plain object `{ id, setup }`，无 `@opencode/plugin` import | 排除 SDK 解析问题 |
| 2 | `Plugin.define({ id, setup })`（文档形式） | 文档标准形式 |
| 3 | 变体 2 + 模块顶层日志行（import 时即写日志） | 区分“模块未导入”与“setup 未执行” |

Run 1 命令原文（3 条合成 shell 调用，`< /dev/null` 避免 stdin 等待；
`--auto` 仅用于探针目录内的合成 `pwd/ls/cd`，避免审批交互挂起；
执行一次，未重跑）：

```text
$ timeout 240 /home/hatch/.npm-global/bin/opencode run -m opencode/hy4-flash-free --dir "$PWD/evidence/adapters/opencode-live-probe/proj" --auto "Run exactly three separate shell tool calls, in this order, and nothing else: first pwd, then ls, then cd sub && pwd. Do not edit or create files. Do not run any other command." < /dev/null > evidence/test-logs/t009-opencode-run1.log 2>&1
```

## 3. Run 1 结果：模型调用挂起，0 hook 事件

- exit 码：124（`timeout 240` 杀死；opencode 自身未返回）。
- stdout/stderr 全文（`t009-opencode-run1.log`，36 字节）：
  ```text
  > build · hy4-flash-free
  ```
- hook 事件日志文件：未生成（0 行）；插件 setup 日志行：0 行。
- 服务端日志 `~/.local/share/opencode/log/opencode.log`（37 行）关键行原文：
  ```text
  timestamp=2026-11-30T02:11:32.267Z level=INFO run=e3a7d9d3 message=created id=ses_dd5c73ed4ffex7EEezYNFIYbAO slug=gentle-sailor version=1.19.6 ... directory=/home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-live-probe/proj ... agent=undefined model=undefined ...
  timestamp=2026-11-30T02:11:35.883Z level=INFO run=e3a7d9d3 message=stream providerID=opencode modelID=hy4-flash-free session.id=ses_dd5c73ed4ffex7EEezYNFIYbAO small=false agent=build mode=primary
  timestamp=2026-11-30T02:11:35.886Z level=INFO run=e3a7d9d3 message="llm runtime selected" llm.runtime=ai-sdk llm.provider=opencode llm.model=hy4-flash-free
  ```
  其后约 4 分钟无任何模型/工具/shell 相关日志行，直至超时杀死。
  该文件全文 `plugin` 出现 0 次。
- 结论：会话已创建、模型流已启动（`opencode/hy4-flash-free`），但 provider
  在 240 秒内一次也未返回，agent 从未走到 shell 工具调用；hook 层无从触发。
  失败点在模型调用挂起，不在 hook 字段——但 hook 触发本身仍是 0 次观测。

## 4. Serve 探针：插件一次也未被导入（3 次）

为区分“模型挂起”与“插件未加载”，用 `opencode serve`（不起 agent、
不调模型）只测插件加载，每次 25 秒超时杀死（exit 124 均为预期）：

| 运行 | 插件变体 | 附加条件 | 结果 |
|---|---|---|---|
| serve 1 | 1（plain object） | `--port 4099 --print-logs` | server listening；hook 日志未生成 |
| serve 2 | 2（Plugin.define） | 同上 | server listening；hook 日志未生成 |
| serve 3 | 3（+ 顶层日志行） | 同上 | server listening；hook 日志未生成 |
| serve-debug | 2 | `--log-level DEBUG` | 同上；`opencode.log` 全文 `plugin` 0 次 |

Serve 日志原文（三次一致，`t009-opencode-serve*.log`，各 486 字节）：

```text
Warning: OPENCODE_SERVER_PASSWORD is not set; server is unsecured.
timestamp=2026-11-30T02:23:19.146Z level=INFO run=6bda940c message=loading path=/home/hatch/.config/opencode/config.json
timestamp=2026-11-30T02:23:19.159Z level=INFO run=6bda940c message=loading path=/home/hatch/.config/opencode/opencode.json
timestamp=2026-11-30T02:23:19.169Z level=INFO run=6bda940c message=loading path=/home/hatch/.config/opencode/opencode.jsonc
opencode server listening on http://127.0.0.1:4099
```

变体 3 的模块顶层日志行也未出现，证明探针插件文件一次也未被服务端
import——不是 setup 抛错，而是发现/加载环节未发生。`--dir` 不是
`serve` 的合法旗标（第一次尝试 exit 1、打印 help，改用 cwd=探针项目重跑，
不计入 3 次）。`serve` 无 project 会话时是否加载项目插件，文档未明说；
run 1 有真实会话仍 0 行 setup 日志，故两种模式下均未观测到加载。
可能原因（未证实，列为 T013 复核项）：1.19.6 的 `.opencode/plugins/`
发现规则与文档示例有出入（如目录插件需 `package.json` + `exports` 才
按包加载）；或加载失败被静默吞掉（INFO/DEBUG 日志均无 `plugin` 字样）。

探针插件语法核查（排除“探针文件本身写坏了”）：
`npx tsc --noEmit --skipLibCheck --strict` 对变体 3 文件只报
`TS2307: Cannot find module '@opencode/plugin'`（SDK 由宿主提供，仓库内
未安装，属预期）及随之而来的两处 `TS7006: Parameter 'ctx'/'event'
implicitly has an 'any' type`；无语法错误。

## 5. 结论：LIVE_CHECK: FAILED

原因（两项独立失败，任一即足以判 FAILED）：
1. 模型调用挂起：`opencode run -m opencode/hy4-flash-free` 在 240 秒内
   provider 一次未返回，3 次合成 shell 调用一次也未执行，`create.before`
   触发 0 次。`session_id`/`tool_use_id`/`cwd` 三字段在真机 agent 调用上的
   触发验证仍未完成（与 T001 缺口相同，S0 保留条件延续）。
2. 插件未加载：项目本地插件（两种导出形式 + 顶层日志变体）在 `serve`
   与 `run` 下均未被服务端 import，`setup` 从未执行。插件加载本身是
   比 hook 触发更前置的未证实环节。

未伪造的事项：
- `evidence/adapters/opencode-samples.jsonl` 中 0 行 `synthetic: false`；
  全部 3 行均为 `synthetic: true`，由真实适配器代码
  `opencodeShellCreateBeforeToEvent` 对合成输入生成（生成脚本
  `evidence/adapters/opencode-live-probe/gen-samples.mjs`）。
- 适配器正确性的依据是官方文档 wire format（`ShellCreateBefore`
  五字段，2026-11-30 读 `https://opencode.ai/docs/build/plugins/server`）
  + 合成 schema 验证 + 14 个单元测试；**不是 live 触发**。
  Live-hook 路径待有可用模型 + 插件正常加载的机器上复测（T013 复核项）。

## 6. 合成样本（非 live，合成验证）

生成命令原文：

```text
$ node evidence/adapters/opencode-live-probe/gen-samples.mjs
samples lines: 3
events: 3
kinds: PATH_PROBE,PATH_PROBE,UNKNOWN families: pwd,ls,cd
session_ids: null,null,null qualities: workspace
transitions: 2 findings: 0
wrote /home/hatch/workspace/projects/P035-runscope/evidence/adapters/opencode-samples.jsonl
```

样本文件 `evidence/adapters/opencode-samples.jsonl`（3 行）：
3 次合成调用（`pwd` / `ls` / `cd sub && pwd`，cwd 为探针项目及 `sub/`）
的 `create.before` 事件；`synthetic: true`；命令只以 SHA-256 形式出现
在行级 `command_sha256` 字段——`pwd` 的哈希 `a1159e9d…`、`ls` 的
`c7b68ac3…`、`cd sub && pwd` 的 `97558aa6…` 与 T001/T008 记录的同一合成
命令哈希逐字节一致，证明样本调用未变；事件内无原始命令、无输出、
无环境变量。3 个事件喂给冻结分析器得 2 transitions + 0 findings
（`pwd`、`ls` 为连续 probe，仅 2 个、不足 3 次阈值；
`cd sub && pwd` 为复合语法、分类 UNKNOWN；且 workspace 级事件本就不
产生 session 级 finding）。

隐私扫描（实测）：样本文件内 `command_text` / `stdout` / `stderr` /
`env` / `prompt` / `transcript` 作为 JSON 键出现 0 次；原始合成命令
`cd sub && pwd` 在文件中出现 0 次。

## 7. 适配器与 live-hook 路径的待复核项（T013）

1. 在模型可达（provider 240 秒内返回）且插件正常加载的 OpenCode 1.19.6+
   安装上重做 3 条合成 shell 调用，核对 hook 是否真实触发、是否携带
   `command` + `cwd` + `shell` 五字段、一次调用是否只产一个事件、命令/
   cwd/timeout/env 是否未被改写。
2. 先查明本 VM 上项目本地插件未被 import 的原因：对照
   `https://opencode.ai/docs/plugins/` 的发现规则（直接 `.ts` 文件 vs
   目录包是否需 `package.json` + `exports`），必要时改用
   `opencode.json(c)` 的 `plugins` 数组显式声明目录再测。
3. 若 live 字段与文档不符，立即停工复核 S0（S0_DECISION.md 保留条件）。
4. Windows：WINDOWS_NOT_TESTED（本卡只在 Linux VM 实测）。
5. 注意：`opencode run --auto` 探针本次只执行一次（240 秒超时）；复测
   前须重新确认执行许可，不要无声重跑。
