# 用历史回填结果重训，是否值得换模型？

[实验脚本](../scripts/replay-learning.cjs) · [汇总结果](../results/learning.json) · [行业模型与数据来源](Industries.md) · [English](#english)

**三个行业均保留原模型。** 波士顿工单的新版本命中更多已知逾期，但概率误差改善的证据还不够。电商订单在相同阈值下也命中更多逾期，概率误差却上升。医疗采购的后期样本仅含 7 笔逾期。

## 同一批记录比较两版评分

本次从[原回放](Feedback-validation.md)的 89,800 条记录出发。每个行业按有记录的开始日排序，前 70% 的天数向下取整用于拟合，其余整天用作后期评估。原始评分与候选评分在相同的后期记录上比较。

| 行业 | 拟合样本 | 后期样本（逾期） | 原始 Brier | 候选 Brier | 差值的 95% 区间 | 结论 |
|---|---:|---:|---:|---:|---:|---|
| Boston 311 市政工单 | 46,691 | 16,713（2,769） | 0.116276 | 0.114344 | [−0.004516, 0.000865] | 区间包含零 |
| Olist 电商订单 | 17,169 | 8,523（422） | 0.039403 | 0.042838 | [0.001613, 0.005534] | 概率误差上升 |
| SCMS 医疗采购 | 545 | 159（7） | 0.044553 | 0.043094 | [−0.004889, 0.000885] | 样本有限 |

Brier 为预测概率与实际标签的均方误差，越小越好。差值为候选减原始。每次按开始日整组、有放回地抽取相同数量的天，两版共用抽样结果。固定种子 23，重复 1,000 次，取差值分布的 2.5% 和 97.5% 分位点。区间仅反映已拟合模型在此次后期样本上的波动，未计入重新训练和跨日依赖的不确定性。

## 相同阈值和名额下，哪些记录获得复核机会？

两版都按同日原顺序分派，满足阈值的记录依次占用当天名额。命中表示分派到名额的记录后来逾期。此处未执行任何实际干预。

| 行业 | 阈值 / 每日名额 | 分派数（原始 → 候选） | 命中（原始 → 候选） | 召回率（原始 → 候选） |
|---|---:|---:|---:|---:|
| Boston 311 | 25% / 50 | 1,800 → 1,781 | 725 → 816 | 26.18% → 29.47% |
| Olist | 14% / 10 | 264 → 154 | 65 → 81 | 15.40% → 19.19% |
| SCMS | 10% / 2 | 5 → 0 | 0 → 0 | 0% → 0% |

- 波士顿两版都选中的 1,350 笔中有 611 笔逾期。候选版新增 431 笔，含 205 笔逾期，同时移出 450 笔，含 114 笔逾期。少分派 19 笔，多覆盖 91 笔历史逾期。校准误差 ECE 从 4.32% 上升到 5.79%，不宜据此认定新版本更可靠。
- 电商候选版新增命中 51 笔，同时失去原方案命中的 35 笔。调高原分数上的等效阈值也可能改变分派结果。建议在新的留出时段单独验证阈值和名额。
- 医疗采购两版都漏掉全部 7 笔逾期。候选版没有分派，精确率无定义。

## 复现与适用范围

在仓库根目录运行 Node 24，无需原始文件、网络或模型服务。

```sh
node scripts/replay-learning.cjs --check
```

1. [数据适配器](../web/learning-data.js)按行业解码已有分数和真实结果。原始分数按百分比向下取整。仅保留有记录的日期顺序、分组和同日先后顺序，编号、时刻和截止日期均为占位值。每个开始日只属于一个批次。
2. [重训引擎](../web/learning-core.js)只使用原始分数的对数几率，拟合带 L2 正则的逻辑回归。树模型保持不变，合成日期不会进入特征。三次拟合都保留了原始排序及并列关系，因此每个行业的 AUC 在两版间相同。由于采用了取整分数和不同的后期切片，不宜与原始全精度行业指标直接比较。
3. 脚本核对分派数和真实逾期数，并在留出集上逐笔复算分派变化。将后期所有标签反转后再次拟合，模型参数必须完全相同。此检查可发现后期标签影响拟合的错误。
4. 现有压缩记录缺少真实截止和结果可见时间。回放假定早期标签在切分时均已可用，无法核实当时是否已经回填。这些时期曾用于其他分析，结果仅供回溯研究。实际启用前需要按结果可见时间划分数据并验证全新时段。避免了多少逾期、节省了多少成本等问题需要独立干预实验。

Olist 衍生数据沿用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，仅限非商业用途。各行业的数据筛选条件、来源和许可详见[行业实验](Industries.md)。

## English

The replay refits a regularized logistic mapping of the base score within each previously analysed cohort. It uses the first 70% of observed days, rounded down, for fitting. Original trees and within-day order stay fixed. The adapter masks the label bit before recovering each score. Flipping every held-out outcome must leave the fitted model unchanged.

In Boston, the candidate flagged 91 more late cases with 19 fewer slots, but the paired day-bootstrap interval for the Brier difference included zero. Olist captured 16 more late cases while probability error increased. SCMS missed all seven late cases in the holdout. Each refit preserved score ranking. A change in effective threshold can alter workload even when AUC stays constant.

All three comparisons support keeping the current baseline pending a fresh evaluation. Packed scores are floored to whole percentages. Only relative days and order are available. Synthetic timestamps, deadlines and IDs are excluded from model features. Earlier outcomes are assumed available at the split. These historical replays do not measure prevented delays or savings.
