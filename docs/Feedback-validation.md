# 实际结果回填验证

[实验脚本](../scripts/replay-feedback.cjs) · [汇总结果](../results/feedback.json) · [数据来源与使用限制](Industries.md) · [English](#english)

如果团队只回填获配复核名额的工单，会高估还是低估整体风险？波士顿市政工单给了一个具体例子。只看获配名额的 6,026 笔，逾期率为 **36.01%**。这组仅覆盖 9.50% 的测试记录。补齐其余记录后，全部 63,404 笔已关闭工单的逾期率为 **15.09%**。

## 分派前后的差别

下表沿用各行业的默认原始评分阈值和每日名额。达到阈值的记录按开始时间先后占用当天名额。同一天内没有剩余名额的记录进入「名额已满」组。

| 业务 | 样本 | 阈值 / 每日名额 | 全部逾期 | 达到阈值的逾期 | 获配名额的逾期 | 因名额不足未分派的逾期 | 低于阈值的逾期 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 市政工单 Boston 311 | 63,404 | 25% / 50 | 9,565 | 7,461 | 2,170 | 5,291 | 2,104 |
| 医疗采购 SCMS | 704 | 10% / 2 | 30 | 12 | 0 | 12 | 18 |
| 电商履约 Olist | 25,692 | 14% / 10 | 1,021 | 328 | 162 | 166 | 693 |

三组共 **89,800 笔记录、6,685 个复核任务**。波士顿达到阈值的记录覆盖 78.00% 的逾期工单，按每日名额实际分派后覆盖 22.69%。评估模型和排班时，应分别检查低于阈值的遗漏和名额不足的遗漏。

| 业务 | 分派数 | 只回填已分派时的覆盖率 | 已分派逾期率（精确率） | 全样本逾期率 | 分派召回率 | 分派误报率 |
|---|---:|---:|---:|---:|---:|---:|
| Boston 311 | 6,026 | 9.50% | 36.01% | 15.09% | 22.69% | 7.16% |
| SCMS | 34 | 4.83% | 0.00% | 4.26% | 0.00% | 5.04% |
| Olist | 625 | 2.43% | 25.92% | 3.97% | 15.87% | 1.88% |

召回率的分母为全部逾期记录，误报率的分母为全部按时记录。只回填已分派记录时，无法可靠估计整体召回率和误报率。SCMS 只有 30 笔逾期，默认分派方案没有命中任何一笔。该案例仅供探索。

## 如何复现

在仓库根目录使用 Node 24 运行以下命令，无需联网或下载原始数据。

```sh
node scripts/replay-feedback.cjs --check
```

1. 读取三个行业后期测试集的压缩分数和每日记录量。保留同日顺序，以临时编号和合成时间表示记录。按整天切分为 21 个批次，每批至多 5,000 行。
2. 仅向分派逻辑传入分数、编号和时间。冻结各批次的分派结果后再读取真实逾期标签。对含任务的批次模拟一次领取和完成，检查任务完成时实际结果仍为空。
3. 先用结果 CSV 回填已分派组。再逆序导入完整 CSV，检查已知结果不会重复计数，未分派组也能补齐。按行业合并计数后计算比率，核对逐日回放的名额、命中、误报、漏报和超额数据。
4. 命令自动比对已保存的汇总 JSON。如需更新基准，先检查差异，再去掉 `--check` 重新生成。输出仅含汇总统计。

**适用范围**　分数按百分比向下取整，保留了整数阈值下的决策。该实验从已存分数开始，验证分派、任务状态与结果回填的一致性。原始特征到模型评分的验证及全精度概率评估见[行业实验](Industries.md)。各行业使用已知结局的历史样本。未测量真实人工处理、收益或干预效果。

## English

The replay covers 89,800 historical outcomes across 21 batches, creating 6,685 simulated review tasks. Run `node scripts/replay-feedback.cjs --check` with Node 24 to check the shipped queue, task and outcome-import logic against the daily replay. No external data or API is needed.

For Boston, labeling only assigned cases covers 9.50% of the cohort and yields a 36.01% late rate. With outcomes for all eligible closed cases, the rate is 15.09%. Of 9,565 late requests, 2,170 received a slot, 5,291 exceeded daily capacity and 2,104 fell below the threshold. Include unassigned cases when estimating recall and false positive rates.

Synthetic keys and timestamps preserve order within observed days. The stored scores are rounded down to whole percentage points for exact integer-threshold comparisons. The script checks partial and complete CSV imports after queue admission. Simulated task completion never supplies an outcome. This measures workflow consistency. Intervention effects remain unknown.
