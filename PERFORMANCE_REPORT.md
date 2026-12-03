# P035 RunScope — Performance Report (FIX-R3-01 最终冻结)

版本 `0.1.0`（RC），冻结基线 `4e4fe01`；内容冻结 commit 与打包 commit 见
`REVIEW_INDEX.md` §1 与 §11。本文件是项目书所列交付物
`PERFORMANCE_REPORT.md`：全部数字均为实测，非门槛复述；测量方法与原始
结果见 `evidence/performance/` 与 `TEST_REPORT.md` §3、§7 及附录 A。

> 口径：全部性能数字均在共享 Muse VM（1.5 共享 CPU、负载约 2、内存紧张）
> 上测得，存在抖动；结论以 p95 < 10 ms 的量级余量为准，不承诺其他机器
> 上的绝对数值。门槛指标是 p95，不是 max。

## 1. 最终冻结重测（FIX-R3-01，2026-12-02）

- 环境：Linux x64，Node v24.22.1，npm 10.9.4；命令
  `node evidence/performance/measure-performance.mjs`（与 T012/T014 同款
  脚本，未改动）；日志 `evidence/verify/fix-r3-01-rc5-perf-warm.log`；
  结果 `evidence/performance/results.json`。
- 热路径 capture（Codex hook → 事件分类 → store append，N=2000，200 warmup）：

  | 指标 | 实测 | 阈值 |
  |---|---|---|
  | mean | 0.729 ms | — |
  | p50 | 0.565 ms | — |
  | **p95** | **1.694 ms** | < 10 ms，**PASS** |
  | p99 | 3.377 ms | — |
  | max | 6.207 ms | 非门槛（单样本抖动） |
  | min | 0.224 ms | — |

- 分析器逐轨迹（40 条轨迹）：mean 0.078 ms，p50 0.025 ms，**p95 0.244 ms**，
  p99/max 0.797 ms；全量 40 轨迹批量 4.956 ms，findings 10，transitions 98。
- CLI `timeline --last 30`（140 事件种子 store，3 次）：120.557 ms 中位数
  （109.548 / 120.557 / 144.604 ms），输出 103 行。

## 2. 历史对照（同一脚本、同一门槛 p95 < 10 ms）

| 轮次 | warm capture p95 | 结论 |
|---|---|---|
| T012 原始（2026-11-30 02:53） | **11.304 ms** | **FAIL**——每次 append 全量 `rebuildIndex()` 重扫 |
| T012 重跑（同日） | 8.417 ms | 通过，但 append-only 末 500 条 p95 13.345 ms，规模相关增长未根除 |
| T012-FIX-01 修复后重测 | 1.420 ms | PASS（增量索引；T012 附录 A） |
| T013 独立重跑 | 0.959 ms | PASS |
| T014 冻结重跑 | 0.864 ms | PASS |
| FIX-R1-05 rc2 草稿重跑 | 1.914 ms | PASS |
| FIX-R1-07 最终冻结重跑 | 1.709 ms | PASS |
| FIX-R2-03 最终冻结重跑 | 1.410 ms | PASS |
| rc5 封闭重跑 | 1.724 ms | PASS |
| **FIX-R3-01 最终冻结重跑** | **1.694 ms** | **PASS** |

T012 原文 FAIL 记录保留在 `TEST_REPORT.md` 中，未改写；FIX-01/FIX-01b
附录为重测 PASS。

## 3. 其他性能维度（T013 独立重测，`TEST_REPORT.md` §7 / `REVIEW_REPORT.md` §7）

- 首次 append p95：0.971 / 3.353 / 1.523 ms（2000 / 5000 / 10000 事件），
  阈值 < 10 ms，PASS。原始结果 `evidence/performance/first-append-results.json`。
- 冷路径 repo-root 发现 p95：约 4.14 ms，目标 < 100 ms，PASS（T013 补测，
  关闭 T012 O-3）。
- 5000 规模单样本毛刺：T012 首次 5000 规模测量中出现一个 **26.886 ms**
  单样本 max（同一测量 p95 为 1.072 ms，p99 2.957 ms）；T013 重跑的 5000
  规模样本为 [3.009, 3.353, 0.762, 1.181, 0.694] ms，毛刺未复现。裁决：
  单样本调度/GC 尾，不隐藏、不处理；阈值指标是 p95，不是 max。已在
  `LIMITATIONS.md` §8 披露。

## 4. 结论

最终冻结的热路径 capture p95 为 **1.694 ms**，低于 10 ms 门槛约 6 倍；
首次 append 与冷路径 repo-root 亦均通过各自门槛。性能门禁 PASS。
