# P035 RunScope — T014 原始测试日志绑定记录（FIX-R1-05）

终审 R1 §3.1 要求：把六份 T014 原始日志上传到 Drive，并将被测 commit、完整命令、
退出码和日志哈希绑定起来。本文件即该绑定记录。

## 1. 被测 commit（已 reconciled）

| 项 | 值 |
|---|---|
| T014 冻结 commit | `28342cb9f9e1146c0fbda20ad913935fb671e6ea`（简称 `28342cb`） |
| 其父 commit | `6583e5cfd830fab773af86c3abc8f17202e3edc5`（简称 `6583e5c`，T013-FIX-07） |
| 关系 | `28342cb` 是 `6583e5c` 的**直接子提交**（`git show -s --format='%H %P'` 核对：28342cb 的唯一父提交即 6583e5c） |
| T014 改动范围 | 仅文档、manifest、发布包与一条注释清理，不改业务代码（`git show --stat 28342cb`：9 文件，LIMITATIONS.md / PRIVACY.md / README.md / RELEASE_MANIFEST.json / REVIEW_INDEX.md / REVIEW_PACK_01.md / SHA256SUMS / release/runscope-0.1.0-rc1.zip / src/core/command-classifier.ts 注释清理 8 行删除） |
| T014 handoff / RESULT_COMMIT | **缺失，未交付；本记录不编造**。REVIEW_INDEX.md §1 原写“结果 commit 见 T014 handoff”，该 handoff 不存在，故 RESULT_COMMIT 至今无值。rc1 的 ZIP 内容与 28342cb 树的对应关系改由本任务的 Git bundle 绑定（见 §5）。 |
| rc1 冻结证据（不得改动） | ZIP 329,661 B / SHA-256 `956949294b5db712c225ead33cfe22a4d6455f4cca70f9d4d86ccbfbc5bf7e0d`；内部 SHA256SUMS 114/114；外部 7/7；manifest 33/33（R1 已验证） |

## 2. 日志来源与复制方式

- 来源：T014 工作区 `~/workspace/projects/P035-runscope-t014/evidence/test-logs/`（该目录是
  主仓库的 git worktree，`.git` 指向 `~/workspace/projects/P035-runscope/.git/worktrees/P035-runscope-t014`，
  其 HEAD 即 `28342cb`，工作树干净）。
- 复制方式：`cp`（复制，不移动），2026-11-30 ~18:32 GMT，FIX-R1-05 执行。
- 目标：主工作区 `evidence/test-logs/`（磁盘-only；`*.log` 在 `.gitignore` 中，与 T014 日志惯例一致，未入 commit）。
- 注意：主聊核对注记称“六份 T014 日志本地在 evidence/test-logs/ 下存在”，实际是指 T014 工作区；
  FIX-R1-05 开始时主工作区 `evidence/test-logs/` 下并无 `t014-*` 日志，本任务首次将其复制过来。

## 3. 日志内容核对（逐份 grep，FIX-R1-05 实测）

| 日志文件 | 大小 (B) | SHA-256 | 完整命令 | 实测结果 |
|---|---|---|---|---|
| t014-npm-ci.log | 27 | `0dced97e60ffa5023475e2cfb4d4d0b90fd198b5e96e3aa1d3ed4e99afd77346` | `npm ci` | `added 3 packages in 950ms` |
| t014-typecheck.log | 44 | `0119aca55ded3242150ed1b49251d133acd0a563998ccc59a26083c953c0f77b` | `npm run typecheck`（`tsc --noEmit`） | 无报错输出（与 t014-typecheck-after-comment-fix.log 字节相同） |
| t014-test.log | 36,867 | `3c8fc68c97db6b2c56a4202327880616c11a2ada4dab33bc622b9be948d39a60` | `npm test`（`node --test "tests/unit/*.test.ts" "tests/oracle/*.test.ts" "tests/integration/*.test.ts"`） | `ℹ tests 471 / pass 471 / fail 0 / cancelled 0 / skipped 0`；`✔` 行 471 条；混淆矩阵 `abnormal 20/20 hit, normal 0/20 false positives`（注释清理前基线） |
| t014-test-after-comment-fix.log | 36,851 | `7808666d0cb74d3e60d84a14b440b2d371ead500ad20f52746a604c46bcac861` | `npm test`（同上） | `ℹ tests 471 / pass 471 / fail 0`；`✔` 行 471 条；混淆矩阵 `20/20`、`0/20`（注释清理后最终版） |
| t014-build.log | 54 | `dd450d853c4c30ac9eef2920f21512268f3e44159d33bd2c2fdf4087e40561d7` | `npm run build`（`tsc -p tsconfig.build.json`） | 无报错输出 |
| t014-perf-warm.log | 828 | `9e584cd3a2e1f27681f0f4d0940deff361dd5f49a7976aed9f53611d781d5233` | `node evidence/performance/measure-performance.mjs` | warm capture p95 **0.864 ms**（n=2000，阈值 < 10 ms），`verdict: PASS`；analyzer per-trace p95 0.153 ms |
| t014-typecheck-after-comment-fix.log | 44 | `0119aca55ded3242150ed1b49251d133acd0a563998ccc59a26083c953c0f77b` | `npm run typecheck`（`tsc --noEmit`） | 无报错输出；与 t014-typecheck.log 字节相同（同一 SHA-256） |

## 4. 退出码与环境（诚实口径）

- **退出码不在日志文件内**：七份日志均不内嵌退出码（npm 日志只含命令回显与输出）。
  全套门禁 exit 0 的依据是 T014 冻结 commit 本身的提交信息
  （`28342cb`："STATUS: PASS — typecheck 0, tests 471/471, build 0"）与
  REVIEW_INDEX.md §2（"`npm ci` / `npm run typecheck` / `npm test` / `npm run build` 均 exit 0"）。
  本记录不为单份日志编造逐项退出码。
- **Node 版本不在日志内**：日志不含 Node 版本行；T014 记录的版本为 Node v24.22.1
  （RELEASE_MANIFEST.json `tests.node`、REVIEW_INDEX.md §2）；FIX-R1-05 在本机实测
  `node --version` = v24.22.1，`npm --version` = 10.9.4，与 T014 一致。
- **perf 命令的归属**：`t014-perf-warm.log` 末行 `results written to …/evidence/performance/results.json`
  与 `evidence/performance/measure-performance.mjs` 第 212 行的输出语句逐字一致，
  故该日志是该脚本的标准输出；日志本身不内嵌字面命令行，以上为脚本归属认定，非猜测。

## 5. Drive 归档与下载核对（05_evidence）

Drive 文件夹：P035-runscope / 05_evidence，ID `1wxQDPbgrvlvdIrLe4v8bayH2doSI7hJG`。
上传前已拉取该文件夹最新列表（2026-11-30 18:32 GMT，当时 11 个文件，无 `t014-*` 日志，无覆盖）。
上传：`hatch_gws_cli drive files create --json '{"name":"<file>","parents":["1wxQDPbgrvlvdIrLe4v8bayH2doSI7hJG"],"mimeType":"text/plain"}' --upload <file>`。
核对：逐个重新下载（`drive files get --params '{"fileId":"<id>","alt":"media"}' --output <path>`）并比对 SHA-256。

| 日志文件 | Drive 文件 ID | 下载复核 SHA-256 | 结果 |
|---|---|---|---|
| t014-npm-ci.log | `1GPsBFU_s6ElEB8k8kIUs8lrmBboUXlLe` | `0dced97e60ffa5023475e2cfb4d4d0b90fd198b5e96e3aa1d3ed4e99afd77346` | MATCH |
| t014-typecheck.log | `1VqoMYHU0DmTnkxH2KafzoZHz1Rcb7nb3` | `0119aca55ded3242150ed1b49251d133acd0a563998ccc59a26083c953c0f77b` | MATCH |
| t014-test.log | `1aM2x4FAr_0f9QeXEFtA00oYZ-B6N4MtB` | `3c8fc68c97db6b2c56a4202327880616c11a2ada4dab33bc622b9be948d39a60` | MATCH |
| t014-test-after-comment-fix.log | `1EOpCrQlEV_AmCI6Gxs_YGATGJ5VTbMmu` | `7808666d0cb74d3e60d84a14b440b2d371ead500ad20f52746a604c46bcac861` | MATCH |
| t014-build.log | `1ryY0XY0bYkxhiNrnkieeOXLaXKJq6ljm` | `dd450d853c4c30ac9eef2920f21512268f3e44159d33bd2c2fdf4087e40561d7` | MATCH |
| t014-perf-warm.log | `1eW9dONdkqFADLL4D5NfSgYo9aaxONPVU` | `9e584cd3a2e1f27681f0f4d0940deff361dd5f49a7976aed9f53611d781d5233` | MATCH |
| t014-typecheck-after-comment-fix.log | `1-1DuDcyuWG-YCt8DhtwOhcshCn6pGE-O` | `0119aca55ded3242150ed1b49251d133acd0a563998ccc59a26083c953c0f77b` | MATCH |

7/7 MATCH。另：R1 点名的六份之外，第七份 `t014-typecheck-after-comment-fix.log` 一并归档并注明。

## 6. Git bundle 绑定（FIX-R1-05，rc2 草稿）

- rc2 草稿 bundle：`release/runscope-0.1.0-rc2.bundle`（`git bundle create`，对象为 rc2 草稿内容冻结 commit；
  放置：新 ZIP 内附一份 + Drive 07_release 单独传一份；验证结果见 FIX-R1-05 交接报告）。
- rc1 无 bundle（R1 §3.3 的缺口）；rc1 的 commit 绑定改由本文件的 §1（28342cb 为 6583e5c 直接子提交）
  与 rc1 ZIP 哈希（§1）共同支撑，不再补编 rc1 bundle。
