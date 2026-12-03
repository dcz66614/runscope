# P035 RunScope — 终审包索引（REVIEW_INDEX.md）

版本 `0.1.0`（RC），最终冻结 rc8。基线 `4e4fe01`（完整
`4e4fe01e4293239991f895d5cc9d2c3f204757c2`；FIX-R2-06 合并点，FIX-R3-01
内容冻结 commit 的父提交）。
FIX-R1-05 更正：原写 `6583e5c` 是 T013-FIX-07 提交，真正的 T014 冻结 commit 是其直接子提交 `28342cb`（见 §8）；rc1 的冻结证据（ZIP 329,661 B / SHA-256 `956949294b5db712c225ead33cfe22a4d6455f4cca70f9d4d86ccbfbc5bf7e0d`）与 rc3 的冻结证据（ZIP 2,001,299 B / SHA-256 `b5ef84911be48ed47f4acc3ce5cb7b50447839a27c84550acfd46fa7ff81d851`）不得改动。

终审在**同一立项对话**提交，只有 `FINAL_VERDICT: PASS` 才能发布。本索引覆盖全部应审文件；Drive 归档见 §6。

## 1. 冻结版本与发布包

| 项 | 内容 |
|---|---|
| 版本 / 状态 | `0.1.0` / `RC`（发布候选），最终冻结 **rc8** |
| 冻结基线 | `4e4fe01`（FIX-R2-06 合并点；FIX-R2-01–06 已合入） |
| 最终冻结（内容）commit | FIX-R5-01 内容冻结 commit（本分支 `fix-r5-01`；哈希见 §13 与 FIX-R5-01 交接报告——本索引冻结在内容提交内，无法自指其哈希；打包 commit 同样见 §13 与 FIX-R5-01 交接报告） |
| rc1 冻结 commit | `28342cb`（完整 `28342cb9f9e1146c0fbda20ad913935fb671e6ea`；T014 冻结。`6583e5c` 是其父提交 T013-FIX-07；T014 仅做文档、manifest、发布包与一条注释清理，不改业务代码） |
| rc1 结果 commit | **缺失**——T014 handoff 未交付，RESULT_COMMIT 无值，**不得编造**（见 `evidence/test-logs/t014-logs-binding.md` §1；rc1 的 commit 绑定改由 Git bundle 思路 + 本绑定记录支撑，rc1 本身无 bundle） |
| 源码包 | `release/runscope-0.1.0-rc8.zip`（最终冻结；SHA-256 与字节数见 Drive 07_release 当前 SHA256SUMS、FIX-R5-01 交接报告与 R6 草稿 §0——manifest 与本索引在 zip 内，故 zip 哈希只记在外层校验记录中，不写进包内文件，避免循环引用） |
| 发布 manifest | `RELEASE_MANIFEST.json`（30 个源码文件逐项 SHA-256、测试计数、性能数字、证据路径、依赖清单；`freeze_commit` 记产品源码冻结 commit `69d99b7`（FIX-R3-01，C1）；打包 commit 的直接父提交是 FIX-R5-01 内容冻结 commit（见 §13），不是 69d99b7——69d99b7 是打包提交的祖先，见 manifest 的 `freeze_commit_note`，R5 P1-R5-01 修正） |
| 校验和 | `SHA256SUMS`（`sha256sum -c SHA256SUMS`；覆盖 README / PRIVACY / LIMITATIONS / RELEASE_MANIFEST.json / REVIEW_INDEX.md / REVIEW_PACK_01.md / REVIEW_PACK_02.md / PERFORMANCE_REPORT.md / ADAPTER_MATRIX.md / docs/TEST_MATRIX.md；随 rc8 打包提交重生成（见 §13））；ZIP 与 bundle 的 SHA 见 Drive 07_release 当前 SHA256SUMS 与 R6 草稿 §0 |
| 源码树指纹 | `git ls-files -s src tests integrations | sha256sum` = `ab0da1fe97ef609e964f16ccf9e5a43ec4f5cf5a8c53532b04e6f9a8b7e164b5`（见 `RELEASE_MANIFEST.json` 的 `source_tree_fingerprint_sha256_of_git_ls_files_s`；rc4 的 `8dfc39f8…` 已随 FIX-R2-06 的 7 文件改动而改变，FIX-R3-01 复核一致） |
| Git bundle | `release/runscope-0.1.0-rc8.bundle`（由打包提交构建的 bundle，创建时带 HEAD，plain `git clone` 直接可用；一份在 rc8 ZIP 内，一份单独在 Drive 07_release）。注意：ZIP 内 bundle 由打包提交构建（HEAD 是打包提交，直接父提交是 FIX-R5-01 内容冻结提交；产品源码冻结 69d99b7 是祖先，不是直接父提交），不是内容冻结提交的 bundle。最终 rc7 bundle：SHA-256 `79d083e1e0caf162c557a7e99727d9c7198345664d5c47c982723d1a029d1ec7`（3,075,118 B，HEAD `a41a5d9`，父提交 `5cfaff4`）；最终 rc6 重打 bundle：SHA-256 `66b4ab38d3a350dd0e6d1b46227016779b06132d5e15de67417c0074b1c857f`（3,069,924 B，HEAD `65210b6`，父提交 `69d99b7`）；rc8 bundle 由 rc8 打包提交构建，SHA 见 §13 与外层校验记录（Drive 07_release 当前 SHA256SUMS、FIX-R5-01 交接报告） |

## 2. 测试与性能证据

| 证据 | 位置 | 结论 |
|---|---|---|
| 全套测试 438/438（最终冻结） | `evidence/verify/fix-r3-01-rc5-test.log`（FIX-R3-01 实跑，Node v24.22.1） | PASS，0 失败；混淆矩阵异常 20/20、正常 0/20；rc3 为 475/475，−37 来自删除的 OpenCode 测试（单元 21 + 插件安装 4 + CLI 13，减去新增的 1 个 uninstall 异常测试） |
| 全套测试 475/475（rc3） | `evidence/test-logs/fix-r1-07-test.log`（FIX-R1-07 实跑，Node v24.22.1） | PASS，0 失败；混淆矩阵异常 20/20、正常 0/20 |
| 全套测试 471/471（rc1） | `evidence/test-logs/t014-test-after-comment-fix.log`（T014 实跑，Node v24.22.1） | PASS，0 失败；注释清理前基线同为 471/471（`t014-test.log`） |
| 40 轨迹混淆矩阵 | 同上三份日志 | PASS（独立 oracle，双重断言） |
| Windows 真机测试（rc5） | 本机两轮，独立核验 PASS（见 `LIMITATIONS.md` §5；R3 裁决 §3 接受） | **437 通过 / 0 失败 / 1 跳过（设计内）**；跳过的是 resolveCwd symlink 用例（本机无符号链接权限）；rc4 的 16 个失败全部关闭；Windows 数字不得写成 438/438 |
| 热路径 capture p95（最终冻结） | `evidence/verify/fix-r3-01-rc5-perf-warm.log`；结果 `evidence/performance/results.json` | **1.694 ms**（n=2000，阈值 < 10 ms），PASS |
| 热路径 capture p95（rc5） | rc5 封闭重跑（见 FIX-R3-01 交接报告） | **1.724 ms**（n=2000，阈值 < 10 ms），PASS |
| 热路径 capture p95（rc4） | `evidence/verify/fix-r2-03-perf-warm.log`（FIX-R2-03 重跑） | **1.410 ms**（n=2000，阈值 < 10 ms），PASS |
| 热路径 capture p95（rc3） | `evidence/test-logs/fix-r1-07-perf-warm.log`（FIX-R1-07 重跑） | **1.709 ms**（n=2000，阈值 < 10 ms），PASS |
| 热路径 capture p95（rc1） | `evidence/test-logs/t014-perf-warm.log`（T014 重跑） | **0.864 ms**（n=2000，阈值 < 10 ms），PASS |
| 首次 append p95 | `REVIEW_REPORT.md` §7（T013 重跑） | 0.971 / 3.353 / 1.523 ms（2000 / 5000 / 10000），PASS |
| 冷路径 repo-root p95 | `REVIEW_REPORT.md` §7（T013 补测） | 约 4.14 ms（目标 < 100 ms），PASS |
| 隐私扫描（最终冻结） | FIX-R3-01 六字段重扫（见 `PRIVACY.md` §4；日志 `evidence/verify/fix-r3-01-rc5-privacy-scan.log`，exit 0） | 禁用字段作 JSON 键在样本 JSONL 中 0 次；源码树内 7 处带引号禁用键命中，全部核实非泄漏（`src/store/jsonl.ts` 注释 4 处 + `tests/unit/privacy.test.ts` 注释 1 处与脏输入字面量 1 处 + `tests/unit/store.test.ts` 断言 1 处）；`grep -rni "opencode" src/ tests/` 0 命中 |
| 测试报告 | `TEST_REPORT.md` | T012 原文 FAIL 记录保留（warm capture p95 11.304 ms）；FIX-01/FIX-01b 附录为重测 PASS，未改写原文；附录 C 为 FIX-R2-03 移出记录 |
| 性能报告 | `PERFORMANCE_REPORT.md` | 最终冻结重测 p95 1.694 ms + 历史对照 + 首次 append / 冷路径 |
| 测试矩阵 | `docs/TEST_MATRIX.md` | schema / 会话质量 / PID 语义 / 隐私矩阵；§11 补记 `exec` 实际位置；`adapter` 枚举已收窄为 `codex / exec` |
| 适配器矩阵 | `ADAPTER_MATRIX.md` | Codex 已验证 / OpenCode 已移出本次发布范围 / `runscope exec` |
| 验收命令日志 | `evidence/verify/fix-r3-01-rc5-npm-ci.log`、`fix-r3-01-rc5-typecheck.log`、`fix-r3-01-rc5-test.log`、`fix-r3-01-rc5-build.log`、`fix-r3-01-rc5-perf-warm.log`、`fix-r3-01-rc5-privacy-scan.log`（磁盘-only，gitignored `*.log`，未入 commit；副本在 Drive 05_evidence） | `npm ci` / `npm run typecheck` / `npm test` / `npm run build` / perf-warm / 隐私扫描均 exit 0 |

## 3. 审查报告

| 证据 | 位置 | 结论 |
|---|---|---|
| 独立审查报告 | `REVIEW_REPORT.md`（P035-T013） | **P0 0 / P1 4 / P2 9** |
| P1 修复（T013） | FIX-01（F-01、F-11、F-08）、FIX-02（F-02）、FIX-03 部分 + FIX-07（F-03）、FIX-04（F-04） | 全部已合入 main HEAD `5f0d924`，全套 438/438 |
| P2 修复（T013） | FIX-02（F-05、F-06、F-07）、FIX-01（F-08、F-11）、FIX-05（F-09、F-10）、FIX-06（F-10）、FIX-04（F-13）、**T014（F-12：README 刷新 + `PRIVACY.md` / `LIMITATIONS.md` 新建 + 注释清理）** | 全部已修或登记；无遗留 OPEN finding（FIX-06 归入 F-10 的分组经终审 R1 §4.2 确认正确，不重新分类） |
| 终审 R1 P1（FIX-R1-01–04） | R1-01 OpenCode 插件导入路径：vendor bundle 已修，干净项目验证通过；R1-02 OpenCode cwd：FIX-R2-01 探针证实无法稳定获取 cwd，FIX-R2-03 已正式移出范围（见 §10）；R1-03 Codex live hook：9 条真实调用验证通过；R1-04 许可证：LICENSE + THIRD_PARTY_NOTICES 已补 | 见 §9、§10 与 `LIMITATIONS.md` §2 |
| 终审 R2 P1（FIX-R2-01–03） | FIX-R2-01 有界探针：额度恢复后一次真实 `pwd` 调用，99 条事件里 `shell.started` 0 次、`workdir` 0 次、store 空（证据 RUN4.md，SHA `ee41988e…`）；FIX-R2-02 关联验证记为不适用；FIX-R2-03 移出范围 + 规格修订 + rc4 重冻 | 见 §10 与 `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md` |
| 终审 R3 FAIL 与 FIX-R3-01（4 个 P1 + 5 个 P2，文档与证据冻结） | R3 裁决 FAIL：产品工作全接受（Windows matcher 修复、14 项测试调整总体接受、Windows matcher 根因关闭、Windows 真机 437/0/1 接受、rc4 的 16 个失败全部关闭），阻断全是文档/证据冻结——P1-R3-01 manifest 仍为 rc4、P1-R3-02 README 与 REVIEW_INDEX 仍为 rc4、P1-R3-03 规格修订与 RUN4 原件未能读取、P1-R3-04 Linux 最终冻结测试原始日志缺失；P2-1 七文件增量审查包、P2-2 Windows symlink 局限说明、P2-3 验证脚本第 13 步 `.rc` 输出设计、P2-4 Drive 旧版文件清理/标注、P2-5 rc5 外部 ZIP SHA256SUMS 归档。FIX-R3-01 本轮做：P1-R3-02（本文档与 README 更新为 rc6）+ P2-1（新增 `REVIEW_PACK_R3_DELTA.md`）+ P2-2（`LIMITATIONS.md` §5）；P1-R3-01 由打包时重生成 manifest 关闭，P1-R3-03 由 Drive 上传关闭（见 §6），P1-R3-04 由 `evidence/verify/fix-r3-01-rc5-*.log` 六份门禁日志关闭；P2-3/4/5 不在本轮文档任务内，见 §11 | 见 §11 与 `P035_FINAL_REVIEW_R3_VERDICT.md`（裁决全文在仓库外） |
| 终审 R4 FAIL 与 FIX-R4-01（1 个 P1 + 2 个 P2，最终打包元数据） | R4 裁决 FAIL：产品全部接受（Linux 438/438、Windows 真机 437/0/1、OpenCode 移出范围、30/30 源码哈希、ZIP 137/137、R3 四 P1 全关），唯一阻断 P1-R4-01 最终打包元数据没写回——REVIEW_INDEX 仍记旧 bundle 与中间状态（见 §11 已作废记录）、manifest 的 bundle 身份 / `status_note` / `pending` / `final_freeze` 仍为打包前状态、Drive 07_release 当前 SHA256SUMS 仍是 rc5 的（134 行）；P2-R4-01 性能日志路径指了不存在的 `fix-r3-01-rc6-perf-warm.log`（实为 rc5 那份）、P2-R4-02 `REVIEW_PACK_R3_DELTA.md` 未单独传 06_review。FIX-R4-01 本轮做：只做元数据与证据冻结，做 rc7（rc6 不动），不改产品代码、不重跑测试、继承已核验证据 | 见 §12 与 `P035_FINAL_REVIEW_R4_VERDICT.md`（裁决全文在仓库外） |
| 终审 R5 FAIL 与 FIX-R5-01（2 个 P1，提交拓扑与 README） | R5 裁决 FAIL：产品全部接受（Linux 438/438、Windows 真机 437/0/1、OpenCode 移出范围、30/30 源码哈希、ZIP 137/137、R4 两 P2 全关、P1-R4-01 实质修复大部通过），两项新阻断全是发布文档准确性——P1-R5-01 manifest 的 `freeze_commit_note` 与 `zip_contents` 错误地称 69d99b7 是打包提交的直接父提交（实际 rc7 打包提交 `a41a5d9` 的直接父提交是 FIX-R4-01 内容冻结提交 `5cfaff4`，`5cfaff4` 的父提交是 `d34be9d`；REVIEW_INDEX §1 同错）；P1-R5-02 README 仍是 rc6（第 8 行称等 R4 PASS、第 40 行安装指向 rc6 ZIP、第 90 行称 rc6 为最终包；REVIEW_INDEX §4 同错）。FIX-R5-01 本轮做：只做元数据与文档修正，做 rc8（rc7 不动），不改产品代码、不重跑测试、继承已核验证据 | 见 §13 与 `P035_FINAL_REVIEW_R5_VERDICT.md`（裁决全文在仓库外） |

## 4. 文档与局限

| 文件 | 内容 |
|---|---|
| `README.md` | 当前状态（S0 PASS、T013 通过、R1/R2/R3/R4/R5 FAIL 后返工、FIX-R2-03 移出 OpenCode、438 测试、Windows 真机 437/0/1、rc8）、安装与使用（9 条命令）、一个适配器 + 通用入口、隐私与局限指向 |
| `PRIVACY.md` | 禁用字段、hook 只读、store 门禁与导出脱敏、`--redact`、单写者假设；§4 为 FIX-R1-06/07 六字段重扫（含 `env`） |
| `LIMITATIONS.md` | 全部已知局限：Codex live 已验证（FIX-R1-03）、OpenCode 路径诊断已移出本次发布范围（FIX-R2-03）、Windows 真机验证通过（rc5 本机两轮 437/0/1，符号链接解析仍未验证）、单写者假设、Post hook 不回填、5000 规模单样本毛刺、共享 VM 性能数字、S0 保留条件（Codex 已关闭） |
| `REVIEW_PACK_01.md` | R3 真实源码审查包第 1 部分（30 个 manifest 源码文件的前半部分：完整源码、路径、SHA-256、文件边界 `START FILE` / `END FILE`） |
| `REVIEW_PACK_02.md` | R3 真实源码审查包第 2 部分（后半部分，同上格式） |
| `REVIEW_PACK_R3_DELTA.md` | R4 增量审查包：rc4（`d72dc3b`）→ rc5/rc6 的 7 个改动文件（完整 unified diff、路径、SHA-256、字节数、修改原因、R3 裁决验收结果）；其余 23 个源码文件未动，SHA 与 rc4 manifest 一致 |
| `PERFORMANCE_REPORT.md` | 性能交付物：最终冻结重测 + 历史对照 + 首次 append / 冷路径（数据源：`evidence/performance/results.json` 与 `TEST_REPORT.md` §7） |
| `ADAPTER_MATRIX.md` | 适配器交付物：Codex / `runscope exec` 能力矩阵 + OpenCode 移出记录（数据源：`docs/TEST_MATRIX.md`、`evidence/adapters/codex-live-check.md` §8、`evidence/adapters/opencode-cwd-probe/RUN4.md`） |

## 5. 依赖与许可证

零运行时依赖。Dev 依赖：TypeScript 5.9.3（Apache-2.0）、@types/node 24.19.4（MIT）、undici-types 7.24.6（MIT，间接依赖，经 @types/node；FIX-R1-05 已补进 manifest，此前漏列），许可证取自已安装包的 `package.json`（见 `RELEASE_MANIFEST.json`）。自有代码 MIT（项目书 §10）；**`LICENSE`（标准 MIT 文本，Copyright (c) 2026 RunScope contributors）与 `THIRD_PARTY_NOTICES.md` 已由 FIX-R1-04 补齐**，均在 rc8 ZIP 内（rc7 / rc6 / rc4 / rc3 ZIP 内亦有）。

## 6. Drive 归档（FIX-R1-07 最终冻结核对）

| 项 | 值 |
|---|---|
| Drive 项目文件夹 | P035-runscope `1NA3Jrtss4MsmZVcxazju41XMnDG1VWHF` |
| 00_control | `1gSKv7EOuFfPGsotTEStTXyr2S1387L6Z` |
| 01_project_book | `1FTEQFpnL6l7M9ImuOGWoZNVetd2COsdL` |
| 02_implementation_plan | `1tSr9iVNTfePLdSb83Rzb_ZeynwiJLjVg` |
| 03_references | `1A1BBKfszxQYwn97-cp619NsHknjToZX8` |
| 04_source_code | `10yLT6avZW4JqVyfO9MKAeuiwLJIIC2mb` |
| 05_evidence | `1wxQDPbgrvlvdIrLe4v8bayH2doSI7hJG` |
| 06_review | `1QfYm_-9oMkS0ci9XbiJym0S_Ibbz1CO2` |
| 07_release | `1AhMleasBfmfhFay-PVdgYaL6TmHmX7S2` |
| 04_source_code 与 07_release 的 ZIP | **同一内容、同一 SHA-256**：04_source_code 的 `runscope-0.1.0-rc3.zip` 是 07_release 同名 ZIP 的副本；**07_release 为规范发布位置**，04_source_code 仅满足归档结构（R1 §1.2 的空目录问题由此关闭） |
| rc4 Drive 归档（待协调员） | rc4 ZIP / manifest / bundle / 日志的 Drive 上传与重下载核对由协调员做（FIX-R2-05 范围；本任务不做任何 Drive 操作）。上传完成前 Drive 上的最新冻结仍为 rc3 |
| SPEC_AMENDMENT_A 已上传 00_control（FIX-R3-01，P1-R3-03） | `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`，Drive 文件 ID `15ZqYehag-l6u1hQPCXUQf9iaXNfOzXM1`，链接 https://drive.google.com/file/d/15ZqYehag-l6u1hQPCXUQf9iaXNfOzXM1/view |
| RUN4.md 已上传 05_evidence（FIX-R3-01，P1-R3-03） | `evidence/adapters/opencode-cwd-probe/RUN4.md`，Drive 文件 ID `1gyO6LXTerTpUyEujiYZ8qpcau65gMDsK`，链接 https://drive.google.com/file/d/1gyO6LXTerTpUyEujiYZ8qpcau65gMDsK/view |
| 云端哈希核对 | 全部更新文件上传后逐个重新下载核对 SHA-256（JSON 文件因 CLI 下载返回 0 字节的已知怪癖，改用 Drive `md5Checksum` 元数据比对）；完整核对表（文件名、Drive 文件 ID、新旧 ID、SHA 是否 MATCH）见 **FIX-R1-07 交接报告**——本索引冻结在内容提交内，上传与重下载发生在打包之后，核对结果无法写进冻结的本文件而不破坏冻结；交接报告为核对表的权威记录 |
| 终审轮次 | 第 2 轮（`REVIEW_PACK_01.md` / `REVIEW_PACK_02.md`）；终审对话与轮次由主聊记录，**此处不编造轮次** |

## 7. 本索引未覆盖、须终审裁决的事项（第 6 轮，R6，新对话）

见 §13 与 R6 发送稿：FIX-R5-01 的 rc8 是否关闭 P1-R5-01（manifest 与本索引 §1 是否已正确区分 C1 产品源码冻结 69d99b7、rc8 元数据内容冻结与 rc8 打包提交三者，打包提交的直接父提交是否明确写为内容冻结提交而非 69d99b7）与 P1-R5-02（README 全部当前发布说明是否已切换为 rc8，REVIEW_INDEX §4 是否同步）；产品代码零改动、证据继承（Linux 438/438 在 `f7c2c89` 上、Windows 437/0/1 重打重跑、rc7 与 rc8 ZIP 本身未跑 Windows 真机测试）是否接受。R6 在新对话“P035 RunScope 终审续审”第 1 轮进行（原立项对话 R5/5 已满）。R5 已接受、不再重裁的事项：产品全部接受（Linux 438/438、Windows 真机 437/0/1、OpenCode 移出范围、30/30 源码哈希、ZIP 137/137、R4 两 P2 全关、P1-R4-01 实质修复大部通过、Drive 当前 SHA256SUMS 140 行、根 SHA256SUMS 10/10）。R4 已接受、不再重裁的事项：产品全部接受（Linux 438/438、Windows 真机 437/0/1、OpenCode 移出范围、30/30 源码哈希、ZIP 137/137、R3 四 P1 全关）。R3 已接受、不再重裁的事项：OpenCode 路径诊断移出范围的决定（FIX-R2-03）、Windows 真机验证 437/0/1、Windows matcher 修复与 14 项测试调整、rc4 的 16 个失败全部关闭。Windows 真机符号链接解析仍为未验证，是否接受为 RC 的明示限制；Post hook `exit_code` / `duration_ms` 不回填是否接受为已知局限。

## 8. FIX-R1-05 补记：rc2 草稿（非最终冻结，已被 rc3 取代）

- 基线：`a4ec677`（已合入 FIX-R1-01/02/03/04 的 merge commit）。本分支 `fix-r1-05` 从 `a4ec677` 出发；不合并进 main。
- T014 冻结 commit 口径已更正（§1）：rc1 真正的冻结 commit 是 `28342cb`，不是 `6583e5c`；
  T014 handoff 缺失，RESULT_COMMIT 无值，不得编造；六份 T014 原始日志（另加第七份
  `t014-typecheck-after-comment-fix.log`）已复制到主工作区 `evidence/test-logs/`（磁盘-only）、
  逐份 grep 核对 471/471，并上传 Drive 05_evidence，7/7 下载复核 MATCH——绑定记录见
  `evidence/test-logs/t014-logs-binding.md`。
- rc2 草稿包：`release/runscope-0.1.0-rc2.zip`（草稿），manifest 已按新树重生成（源码文件 33 → **41**，
  新增 FIX-R1-01 的 `integrations/opencode/vendor/` 7 个文件与 `tests/integration/opencode-plugin-install.test.ts`；
  `dependencies.dev` 补上 `undici-types 7.24.6 (MIT)`；license 字段沿用 FIX-R1-04 已改对的版本）。
- rc2 门禁重跑（本机 Node v24.22.1，与 T014 一致）：`npm ci` / `npm run typecheck` / `npm test` /
  `npm run build` / perf 均 exit 0；测试 **475/475**（rc1 为 471/471，+4 来自 FIX-R1-01 的新测试文件），
  混淆矩阵 20/20、0/20；warm capture p95 **1.914 ms**（阈值 < 10 ms），PASS。日志
  `evidence/test-logs/rc2-*.log` 已放进新 ZIP 与 Drive（rc1 打包排除全部 `*.log`，本次按 FIX-R1-05
  任务要求把 rc2 日志放进 ZIP，属有记录的偏差，见 `RELEASE_MANIFEST.json` 的 `release_package.zip_contents`）。
- Git bundle：`release/runscope-0.1.0-rc2.bundle`，对象为 rc2 草稿内容冻结 commit；新 ZIP 内附一份，
  Drive 07_release 单独传一份；验证（`git bundle verify`、从 bundle 克隆复算 `git rev-parse HEAD` 与
  `git ls-files -s` 树指纹）结果见 FIX-R1-05 交接报告。
- **待刷新项（草稿不得说成最终冻结）**：FIX-R1-06 还要改 PRIVACY.md 与 manifest 的 privacy 字段
  （六字段扫描补 `env`），改完后 manifest 与 SHA256SUMS 还要再刷新一次；最终冻结 commit、重新打包与
  重新哈希由 **FIX-R1-07** 在 FIX-R1-06 之后统一做。本次 rc2 的打包 commit
  （含 ZIP、bundle 与外层 SHA256SUMS 的提交）以 FIX-R1-05 交接报告的 RESULT_COMMIT 为准，
  FIX-R1-07 最终冻结时转录进本索引。

## 9. FIX-R1-07 补记：最终冻结 rc3

- 基线：`ee1b58b`（FIX-R1-06 合并点）。分支 `fix-r1-07` 从 `ee1b58b` 切出。
- 内容冻结 commit：`e14918f`（完整 `e14918fb030fd7a46aae0a968f613aa43cfe8ee5`；
  分支 `fix-r1-07`，父提交 `ee1b58b`）。打包 commit 在内容冻结提交上追加
  manifest 打包版、REVIEW_INDEX §1 定稿、rc3 ZIP 与根 SHA256SUMS（哈希见
  FIX-R1-07 交接报告）。manifest 的 `freeze_commit` 记内容冻结 commit
  （即打包 commit 的父提交，见 manifest 的 `freeze_commit_note`）。
- 最终门禁重跑（本机 Node v24.22.1，与 T014 一致）：`npm ci` / `npm run typecheck` /
  `npm test` / `npm run build` / perf-warm 均 exit 0；测试 **475/475**，
  混淆矩阵 20/20、0/20；warm capture p95 **1.709 ms**（阈值 < 10 ms），PASS；
  六字段隐私重扫样本 0 命中。日志 `evidence/test-logs/fix-r1-07-*.log`
  （6 份：npm-ci、typecheck、test、build、perf-warm、privacy-scan）在 Drive
  05_evidence，不进 ZIP（rc1 打包方法；rc2 草稿把日志放进 ZIP 的做法只作参考，不沿用）。
- rc3 打包：`git archive` 内容冻结 commit 的树，减去 `release/*.zip` 与全部
  `*.log`，加进内容冻结 commit 的 bundle（`release/runscope-0.1.0-rc3.bundle`，
  创建时带 HEAD，plain `git clone` 直接可用）与包内 SHA256SUMS；ZIP 内
  `RELEASE_MANIFEST.json` 与 `REVIEW_INDEX.md` 为打包版本（仅 freeze_commit
  记录与 §1 引用更新；源码、测试、性能数字、证据文件与内容冻结 commit 完全
  一致）。验证：从 bundle plain clone，HEAD 与 `git ls-files -s` 树指纹与
  manifest 一致；解包 rc3 ZIP，`sha256sum -c` 全过；Drive 上 rc3 ZIP 重新
  下载 SHA 一致——三项验证结果见 FIX-R1-07 交接报告。
- rc1 冻结证据（ZIP 329,661 B / SHA-256 `956949294b5db712…`、内部 114/114、
  外部 7/7、manifest 33/33）**未改动**；rc1 ZIP 仍在 07_release（文件 ID 不变）。
- 本次修正的文档差异（R1 §4）：`src/adapters/exec.ts` 不存在（见
  `docs/TEST_MATRIX.md` §11）；`PERFORMANCE_REPORT.md` /
  `ADAPTER_MATRIX.md` 已交付（见 §4）；`docs/TEST_MATRIX.md` 已单独传
  Drive 06_review；04_source_code 已补 rc3 ZIP 副本（见 §6）。
- 已知仍开放的局限（R3 稿如实披露）：OpenCode 路径诊断已移出本次发布范围
  （FIX-R2-03，见 §10）；Windows NOT_TESTED；PostToolUse `exit_code` /
  `duration_ms` 仍 null；单写者假设；5000 规模单样本毛刺；性能数字来自
  共享 VM。

## 10. FIX-R2-03 补记：OpenCode 移出范围，最终冻结 rc4

- 基线：`5f0d924`（FIX-R1-07 合并点）。分支 `fix-r2-03` 从 `5f0d924` 切出。
- 内容冻结 commit：FIX-R2-03 内容冻结提交（哈希见 FIX-R2-03 交接报告；
  打包 commit 在内容冻结提交上追加 manifest 打包版、REVIEW_INDEX §1 定稿、
  rc4 ZIP 与根 SHA256SUMS，哈希同样见交接报告）。manifest 的
  `freeze_commit` 记内容冻结 commit（即打包 commit 的父提交，见 manifest
  的 `freeze_commit_note`）。
- 决定：终审 R2 §3.5 分支条件已满足——FIX-R2-01 有界探针（额度恢复后一次
  真实 `pwd` 调用）证实无法稳定获取 cwd（99 条真实事件里 `shell.started`
  0 次、`workdir` 0 次、store 空；证据 `evidence/adapters/opencode-cwd-probe/RUN4.md`，
  SHA-256 `ee41988e6cb2fa2d1dabc5979e543922e1f22ab341ca875e7d7f78415d9c818c`）。
  OpenCode 路径诊断支持正式移出本次发布范围；规格修订
  `SPEC_AMENDMENT_A_OPENCODE_SCOPE_REMOVAL.md`（冻结规格原文不动）；
  timeline-only 降级不接受（R2 §3.4）；FIX-R2-02 记为不适用。
- 删除：`src/adapters/opencode.ts`、`integrations/opencode/`（插件 + vendor
  bundle）、`tests/unit/opencode-adapter.test.ts`、
  `tests/integration/opencode-plugin-install.test.ts`；`src/cli.ts` 的
  OpenCode 安装/卸载 machinery（含 F-04 内容 guard 与 `opencode.json(c)`
  声明合并）与 `runscope install opencode` 子命令；`Adapter` 收窄为
  `codex | exec`；`OpenCodeShellCreateBeforeInput` 删除；`tests/fixtures/report/events.json`
  的 `rep_e10` 由 `opencode` 改为 `exec`。Codex 适配器、核心分析器、隐私与
  性能代码零改动。
- 最终门禁重跑（本机 Node v24.22.1，与 T014 一致）：`npm ci` / `npm run typecheck` /
  `npm test` / `npm run build` / perf-warm / 六字段隐私扫描均 exit 0；测试
  **438/438**（rc3 为 475/475，−37 = 单元 21 + 插件安装 4 + CLI 13 − 新增
  1 个 uninstall 异常测试），混淆矩阵 20/20、0/20；warm capture p95
  **1.410 ms**（阈值 < 10 ms），PASS；六字段隐私重扫样本 0 命中、树内 3 行
  非泄漏命中。日志 `evidence/verify/fix-r2-03-*.log`（6 份：npm-ci、typecheck、
  test、build、perf-warm、privacy-scan）在 Drive 05_evidence，不进 ZIP
  （rc1 打包方法；rc2 草稿把日志放进 ZIP 的做法只作参考，不沿用）。
- rc4 打包：`git archive` 内容冻结 commit 的树，减去 `release/*.zip` 与全部
  `*.log` 与根 `SHA256SUMS`，加进内容冻结 commit 的 bundle
  （`release/runscope-0.1.0-rc4.bundle`，创建时带 HEAD，plain `git clone`
  直接可用）与包内 SHA256SUMS；ZIP 内 `RELEASE_MANIFEST.json` 与
  `REVIEW_INDEX.md` 为打包版本（仅 freeze_commit 记录与 §1 引用更新；源码、
  测试、性能数字、证据文件与内容冻结 commit 完全一致）。验证：从 bundle
  plain clone，HEAD 与 `git ls-files -s` 树指纹与 manifest 一致；解包 rc4
  ZIP，`sha256sum -c` 全过；Drive 上 rc4 ZIP 重新下载 SHA 一致——三项验证
  结果见 FIX-R2-03 交接报告。
- rc1 冻结证据（ZIP 329,661 B / SHA-256 `956949294b5db712…`、内部 114/114、
  外部 7/7、manifest 33/33）与 rc3 冻结证据（ZIP 2,001,299 B / SHA-256
  `b5ef84911be48ed47f4acc3ce5cb7b50447839a27c84550acfd46fa7ff81d851`、内部
  145/145、外部 11/11、manifest 41/41）**未改动**。
- 已知仍开放的局限（R3 稿如实披露）：OpenCode 路径诊断已移出本次发布范围
  （FIX-R2-03）；Windows NOT_TESTED；PostToolUse `exit_code` /
  `duration_ms` 仍 null；单写者假设；5000 规模单样本毛刺；性能数字来自
  共享 VM。

## 11. FIX-R3-01 补记：文档与证据冻结，最终冻结 rc6

- 基线：`4e4fe01`（完整 `4e4fe01e4293239991f895d5cc9d2c3f204757c2`；FIX-R2-06
  合并点）。分支 `fix-r3-01` 从 `4e4fe01` 切出。
- 内容冻结 commit：`69d99b7`（完整 `69d99b7302adab445c60a2a863293a8b28b6760e`；
  分支 `fix-r3-01`，父提交 `4e4fe01`）。打包 commit 在内容冻结提交上追加
  manifest 打包版、REVIEW_INDEX §1/§11 定稿与根 SHA256SUMS（哈希见 FIX-R3-01
  交接报告；根 SHA256SUMS 随 rc7 打包提交重生成，rc6 ZIP 一行已填实在 Drive 07_release 当前 SHA256SUMS，见本节 rc6 打包段落）。manifest 的
  `freeze_commit` 记内容冻结 commit（即打包 commit 的父提交，见 manifest
  的 `freeze_commit_note`）。本文件冻结在内容提交内，无法自指其哈希，
  沿用 §1 / §10 既定做法。
- 产品代码与 rc5 内容冻结 `f7c2c89` 逐字节一致：FIX-R3-01 不改任何
  `src/` / `tests/` 产品代码与测试，只做文档与证据冻结。rc4
  （`d72dc3b`）→ rc5/rc6 的改动只有 7 个文件（1 个产品代码文件 +
  6 个测试文件），137 插入 / 24 删除，见增量审查包
  `REVIEW_PACK_R3_DELTA.md`（R3 裁决 §2：matcher 修复接受、14 项测试
  调整总体接受、根因关闭；源码树指纹
  `ab0da1fe97ef609e964f16ccf9e5a43ec4f5cf5a8c53532b04e6f9a8b7e164b5`）。
- R3 FAIL 后的返工分工（4 个 P1 + 5 个 P2，见 §3）：P1-R3-02（README 与本索引
  更新为 rc6）+ P2-1（新增 `REVIEW_PACK_R3_DELTA.md`）+ P2-2（`LIMITATIONS.md`
  §5 补 Windows symlink 局限说明）已由文档任务完成；P1-R3-01 由打包时重生成
  manifest 关闭（`release_candidate` 0.1.0-rc6、`freeze_commit` 69d99b7、指纹
  `ab0da1fe…`、30 源码文件 SHA 逐项重算、字节规则见 manifest 的
  `source_hash_rule`）；P1-R3-03 由 Drive 上传关闭，见 §6（SPEC_AMENDMENT_A
  在 00_control，RUN4.md 在 05_evidence）；P1-R3-04 由
  `evidence/verify/fix-r3-01-rc5-*.log` 六份门禁日志关闭（见 §2）；P2-3
  （验证脚本第 13 步 `.rc` 输出设计）已修——随 rc6 重跑包发出的
  `verify-windows.sh` 第 13 步改走 `step()`，从此每步都有 `.rc`；P2-4
  （Drive 中 rc3/rc4 独立旧版文件清理或标注 SUPERSEDED）与 P2-5（rc5 外部
  ZIP SHA256SUMS 正式归档）由 Drive 阶段关闭，见 FIX-R3-01 交接报告。
- 最终门禁重跑（FIX-R3-01，rc5 内容冻结 `f7c2c89`，本机 Node v24.22.1）：
  `npm ci` / `npm run typecheck` / `npm test` / `npm run build` /
  perf-warm / 六字段隐私扫描均 exit 0；测试 **438/438**，混淆矩阵
  20/20、0/20；warm capture p95 **1.694 ms**（n=2000，阈值 < 10 ms），
  PASS；六字段隐私重扫样本 0 命中、源码树 7 处非泄漏命中；`grep -rni
  "opencode" src/ tests/` 0 命中。日志
  `evidence/verify/fix-r3-01-rc5-*.log`（6 份：npm-ci、typecheck、test、
  build、perf-warm、privacy-scan）在 Drive 05_evidence，不进 ZIP
  （rc1 打包方法）。
- Windows 真机（rc5，本机两轮，独立核验 PASS，R3 裁决 §3 接受）：
  **437 通过 / 0 失败 / 1 跳过（设计内）**；跳过的是 resolveCwd
  symlink 用例（本机无符号链接权限，见 `LIMITATIONS.md` §5）；rc4 的
  16 个失败全部关闭；Windows 数字不得写成 438/438。
- rc6 打包（最终状态）：第一版 bundle `ed1cadb4e62392c31e65c33cd36ec0243d64b041e49f2580bf2ade40dddc17f3`（3,065,524 B，heads：`HEAD` 与 `refs/heads/fix-r3-01` 均指内容冻结提交 `69d99b7`）**已作废**——它打出的第一版 rc6 ZIP 内 manifest 仍是 rc4，根因在我们这边：manifest 重生成只在打包提交 C2（`65210b6`）里，bundle 里没有 C2；本机代理按交接说明忠实打包，无过错。云端打包（`git archive` 内容冻结 commit 的树，减去 `release/*.zip` 与全部 `*.log` 与根 `SHA256SUMS`，加进 bundle 与包内 SHA256SUMS）在第一版 bundle 建成后被系统执行风险检查拦下（2026-12-02 13:35，bundle 创建与核验本身 exit 0；检查要求不得对 bundle 内容做 clone / 解包 / 构建 / 测试 / 复制），故第一版 ZIP 改由本机代理按交接包（bundle + `verify-windows.sh` + 说明）从 bundle 打包，配方与 rc5 同款：冻结树 163 文件 − 23 个 `*.log` − 3 个旧 ZIP = 137 进包 + bundle = **138 文件**；包内 SHA256SUMS **137 行**；`sha256sum -c` 137 OK / 0 FAILED。重打 bundle 由 C2 重建：`release/runscope-0.1.0-rc6.bundle`，SHA-256 `66b4ab38d3a350dd0e6d1b46227016779b06132d5ee15de67417c0074b1c857f`，3,069,924 B，`git bundle verify` OK，heads：`HEAD` 与 `refs/heads/fix-r3-01` 均指打包提交 `65210b6`（其父提交是内容冻结提交 `69d99b7`）。重打 ZIP `runscope-0.1.0-rc6.zip`：SHA-256 `e383faa981b0bbebf4157203622692d6cf6873ddbce6c9e12cae2ddb2daa3c60`，3,580,723 B，**138 文件**；包内 SHA256SUMS **137 行**；云端解包 `sha256sum -c` **137 OK / 0 FAILED**（独立核验重跑一致，见 `P035-rc6-repack-VERIFICATION-REPORT.md`，仓库外）。Windows 重打重跑两轮均为 **437 通过 / 0 失败 / 1 跳过（设计内）**，15 个 `.rc` 全部为 0（含此前缺失的 `13-sha256sum-c.rc`），08-exec 真实进程号 pid 47336（`exit_code=0`）；跳过仍是 resolveCwd symlink 用例（本机无符号链接权限，见 `LIMITATIONS.md` §5）。ZIP 内 `RELEASE_MANIFEST.json` 与 `REVIEW_INDEX.md` 为打包版本（仅 freeze_commit 记录与 §1/§11 引用更新；源码、测试、性能数字、证据文件与内容冻结 commit 完全一致）。三项验证（bundle plain clone、解包 `sha256sum -c`、Drive 重下载 SHA）见 FIX-R3-01 交接报告与重打核验报告。
- rc1 冻结证据（ZIP 329,661 B / SHA-256 `956949294b5db712…`、内部 114/114、
  外部 7/7、manifest 33/33）与 rc3 冻结证据（ZIP 2,001,299 B / SHA-256
  `b5ef84911be48ed47f4acc3ce5cb7b50447839a27c84550acfd46fa7ff81d851`、内部
  145/145、外部 11/11、manifest 41/41）**未改动**。
- 已知仍开放的局限（R4 稿如实披露）：OpenCode 路径诊断已移出本次发布范围
  （FIX-R2-03）；Windows 真机验证通过（437/0/1），但 Windows 符号链接解析
  仍为未验证；PostToolUse `exit_code` / `duration_ms` 仍 null；单写者假设；
  5000 规模单样本毛刺；性能数字来自共享 VM。

## 12. FIX-R4-01 补记：最终打包元数据核对，最终冻结 rc7

- R4 裁决：**FAIL**（2026-12-02 22:39 GMT 发送，GPT-6.2 Extra High，同一立项对话第 4/5 轮；裁决全文 `P035_FINAL_REVIEW_R4_VERDICT.md`，仓库外）。产品全部接受（核心算法、Codex live hook、`runscope exec`、OpenCode 移出范围、MIT 与第三方许可证、Linux 438/438、Windows 真机 437/0/1、性能门槛、隐私门禁、ZIP SHA256SUMS 137/137、Git bundle、30 个源码文件哈希 30/30、规格修订及 RUN4、七文件增量审查、R3 四 P1 全关）；唯一阻断 **P1-R4-01** 最终打包元数据没写回，另有两个 P2（P2-R4-01 性能日志路径、P2-R4-02 增量审查包未单独传 06_review）。R4 不要求重新开发，也不要求重跑测试。
- 本次修正内容（FIX-R4-01，只做元数据与证据冻结）：本索引改写为最终事实（§1 与本节；旧 bundle 只在 §11 的已作废历史句里出现）；manifest 的 bundle 身份描述（ZIP 内 bundle 由打包提交构建，HEAD 是打包提交，父提交是内容冻结提交——注：此处“父提交是内容冻结提交”的表述有误，rc7 打包提交 `a41a5d9` 的直接父提交是 FIX-R4-01 内容冻结提交 `5cfaff4`，不是产品源码冻结 `69d99b7`；该错误由 R5 P1-R5-01 指出，见 §13。原文保留，修正见 §13 与 FIX-R5-01）、`status_note`、`pending`、`final_freeze` 按最终重打结果修正（`freeze_commit` 仍记产品源码冻结提交 C1 69d99b7，这是正确的）；性能日志路径修正为实际存在的 `evidence/verify/fix-r3-01-rc5-perf-warm.log`（p95 1.694 ms）；Drive 07_release 当前 SHA256SUMS：rc5 的 134 行旧版标记为历史版本，rc7 当前校验记录按 R4 §9 第 5 项建立（纳入 rc6 ZIP `e383faa9…` 与重打 bundle `66b4ab38…`；文件 ID 与核对结果见 FIX-R4-01 交接报告）；`REVIEW_PACK_R3_DELTA.md` 单独上传 Drive 06_review（文件 ID 见 FIX-R4-01 交接报告）。manifest 与 Drive 操作的详情见 FIX-R4-01 交接报告，本文件只记录索引侧的最终事实。
- rc7 结构：分支 `fix-r4-01` 从 main `d34be9d` 切出（FIX-R3-01 合并点）；内容提交 `5cfaff4`（完整 `5cfaff487c5af96b7c1fe254a181fdc65bd9f315`）；打包提交 `a41a5d9`（完整 `a41a5d92b02fd69e90333c468e26120476e0179e`；其直接父提交是内容提交 `5cfaff4`，`5cfaff4` 的父提交是 `d34be9d`）——本哈希现由 FIX-R5-01 在新提交中补记（本索引当时冻结在打包提交内，无法自指其哈希，沿用 §1 / §10 / §11 既定做法，不得编造）。rc6 不动：rc6 ZIP（`e383faa9…`，3,580,723 B）与重打 bundle（`66b4ab38…`，3,069,924 B）作为历史版本保留；rc7 只修正元数据与证据冻结，不覆盖 rc6。
- 产品代码零改动：FIX-R4-01 不改任何 `src/` / `tests/` / `integrations/` 产品代码与测试。源码树指纹不变：`ab0da1fe97ef609e964f16ccf9e5a43ec4f5cf5a8c53532b04e6f9a8b7e164b5`；30 个源码文件 SHA 与 rc6 manifest 一致。
- 证据继承（按 R4 §9，不重跑）：Linux 门禁证据继承 FIX-R3-01 在 rc5 内容冻结 `f7c2c89` 上的最终门禁重跑——**438/438**，warm capture p95 **1.694 ms**，六份日志 `evidence/verify/fix-r3-01-rc5-*.log`（见 §2）；Windows 证据继承 rc6 重打重跑——本机两轮均为 **437 通过 / 0 失败 / 1 跳过（设计内）**，15 个 `.rc` 全 0，08-exec pid 47336（见 §11）。继承成立的前提是产品代码与 rc6 一致，即上述源码树指纹不变。
- 下一轮：R5 是同一立项对话第 5/5 轮、最后一轮，已裁决：FAIL（见 §13 与 R5 裁决全文）。R6 在新对话“P035 RunScope 终审续审”进行（见 §7）。


## 13. FIX-R5-01 补记：提交拓扑与 README 修正，最终冻结 rc8

- R5 裁决：**FAIL**（2026-12-03 01:01 GMT 发送，GPT-6.2 Extra High，同一立项对话第 5/5 轮、最后一轮；裁决全文 `P035_FINAL_REVIEW_R5_VERDICT.md`，仓库外）。产品全部接受（Linux 438/438、Windows 真机 437/0/1、OpenCode 移出范围、30/30 源码哈希、ZIP 137/137、R4 两 P2 全关、P1-R4-01 实质修复大部通过）；两项新阻断 **P1-R5-01**（manifest 的 `freeze_commit_note` 与 `zip_contents` 错误地称 69d99b7 是打包提交的直接父提交）与 **P1-R5-02**（README 仍是 rc6）。R5 不要求重新开发，也不要求重跑测试。
- 本次修正内容（FIX-R5-01，只做元数据与文档修正）：三提交拓扑逐字区分——产品源码冻结 C1 `69d99b7`（完整 `69d99b7302adab445c60a2a863293a8b28b6760e`，FIX-R3-01，`freeze_commit` 锚点不变）；rc8 元数据内容冻结 C1'' `3b586c7`（完整 `3b586c76d0976cba104587d3417ac8b710dbc9e0`，本分支 `fix-r5-01`；父提交 `38114a9`）；rc8 打包提交 C2''（哈希见 FIX-R5-01 交接报告与 R6 草稿 §0）。C2'' 的直接父提交是 C1''，C1'' 的父提交是 main `38114a9`（rc7 合并点）；69d99b7 是两者的祖先，不是 C2'' 的直接父提交。manifest 的 `freeze_commit_note` 与 `release_package.zip_contents` 已按此改写；REVIEW_INDEX §1 的 manifest 与 bundle 行同步修正；§12 已补记 rc7 打包提交哈希 `a41a5d9` 并标注其父提交表述错误。README 全部当前发布说明切换为 rc8（状态行、安装命令、发布包行）；REVIEW_INDEX §4 同步更新。manifest 的 `fix_r4_01` 历史条目 P1-R4-01b 保留原文并追加修正标注（不静默改写历史）。
- rc8 结构：分支 `fix-r5-01` 从 main `38114a9` 切出（FIX-R4-01 合并点）；内容提交 `3b586c7`（完整 `3b586c76d0976cba104587d3417ac8b710dbc9e0`，父提交 `38114a9`）；打包提交的哈希见 FIX-R5-01 交接报告——本索引冻结在打包提交内，无法自指其哈希，沿用 §1 / §10 / §11 / §12 既定做法，**不得编造**。rc7 不动：rc7 ZIP（`0a16d581…`，3,601,380 B）与 bundle（`79d083e1…`，3,075,118 B）作为历史版本保留；rc8 只修正元数据与文档，不覆盖 rc7。
- 产品代码零改动：FIX-R5-01 不改任何 `src/` / `tests/` / `integrations/` 产品代码与测试。源码树指纹不变：`ab0da1fe97ef609e964f16ccf9e5a43ec4f5cf5a8c53532b04e6f9a8b7e164b5`；30 个源码文件 SHA 与 rc7 manifest 一致。
- 证据继承（按 R4 §9 与 R5 §五，不重跑）：Linux 门禁证据继承 FIX-R3-01 在 rc5 内容冻结 `f7c2c89` 上的最终门禁重跑——**438/438**，warm capture p95 **1.694 ms**，六份日志 `evidence/verify/fix-r3-01-rc5-*.log`（见 §2）；Windows 证据继承 rc6 重打重跑——本机两轮均为 **437 通过 / 0 失败 / 1 跳过（设计内）**，15 个 `.rc` 全 0，08-exec pid 47336（见 §11）；rc7 ZIP 本身只做了云端结构验证，未跑 Windows 真机测试（R5 §五接受此继承）。继承成立的前提是产品代码与 rc7 一致，即上述源码树指纹不变。
- 下一轮：R6 在新对话“P035 RunScope 终审续审”第 1 轮进行（原立项对话五轮已满），裁决本 rc8 是否关闭 P1-R5-01 与 P1-R5-02（见 §7）。
