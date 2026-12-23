# 预警后的干预是否值得投入？

[实验引擎](../web/trial-core.js) · [模拟方案](../web/trial-demo.js) · [验证脚本](../scripts/replay-trial.cjs) · [汇总数据](../results/trial.json) · [English](#english)

**本页的 1,000 笔工单、干预、费用及结果全部为模拟数据。** [三行业历史回放](Feedback-validation.md)能检验预警覆盖多少逾期，却无法观测同一工单换一种处理方式后会怎样。本例演示如何在结果发生前随机分派，评估增加一项处理措施的效果。它不能证明波士顿市政服务已减少逾期或节约成本。

## 实验设计

- 以单笔工单为单位。A 组保持常规流程，B 组增加干预。原始风险按每 20 个百分点分成五档。档内按编号排序后用固定种子打乱，档内和总体两组人数差均不超过 1。额外名额随机分配。演示种子为 20261223。
- 将预期基准逾期率设为 20%，最小可检测降幅（MDE）设为 **8 个百分点**，即从 20% 降至 12%。双侧显著性水平 5%，目标功效 80%。两个独立比例的正态近似给出每组至少 329 笔，合计 658 笔。演示固定使用 1,000 笔。MDE 用于规划样本量，不是承诺的业务效果。
- 模拟初始风险在 4% 至 36% 之间均匀抽取。A、B 两组实际收到干预的概率分别设为 5%、90%。**模拟器预设**收到干预后逾期概率乘以 0.55。处理成本每笔 2 至 4 个货币单位，收到干预再加 8。逾期损失每笔在 100 至 300 之间，按时损失为零。

令 p₀ 为基准率，p₁ = p₀ − MDE，m 为两者均值。每组样本量取以下表达式向上取整，未包含失访和聚类膨胀。

```text
((1.960 × √(2m(1−m)) + 0.842 × √(p₀(1−p₀) + p₁(1−p₁))) / MDE)²
```

## 模拟结果

| 指标 | A 常规流程 | B 增加干预 |
|---|---:|---:|
| 随机分派 | 500 | 500 |
| 实际收到干预 | 15 | 459 |
| 逾期 | 112（22.4%） | 57（11.4%） |
| 平均处理成本 | 3.210 | 10.358 |
| 平均逾期损失（含按时工单） | 45.920 | 23.878 |

按最初分组分析全部工单（ITT），保留 56 笔实际执行与分组不符的记录。模拟逾期率下降 **11.0 个百分点**，Newcombe 近似 95% 置信区间为 6.38 至 15.59 个百分点。区间下限低于规划时的 8 个百分点，因此无法据此断定降幅至少有 8 个百分点。该差值估计的是分派政策效果。按实际接受干预重新分组会破坏随机对照。

**如果 1,000 笔都改用 B 流程，预计净收益是多少？** 两种测算均扣除每笔 7.148 的增量处理成本和一次性投入 500。

| 测算依据 | 推算净收益 | 不确定性 |
|---|---:|---|
| 假设每笔逾期损失 200 | 14,352 | 固定损失假设和平均处理成本，换算逾期降幅区间后为 5,117 至 23,541 |
| 使用模拟账本逐笔登记的处理成本和逾期损失 | 14,394 | 对逐笔成本与损失之和做 Welch 近似，95% 区间为 4,425 至 24,363 |

第一种算法为 1,000 × (0.11 × 200 − 7.148) − 500。每笔逾期的损失约为 69.53 时达到盈亏平衡。第二种用两组平均总开销之差估计每笔节省额。两者都是同等规模推广的推算，不能当作已实现的财务收益。

## 何时应暂停判断

- 隐去 B 组前 100 笔结果，所有可能补全方式对应的降幅范围为 **−5.8 至 14.2 个百分点**，方向尚不确定。此时只展示已知结果和缺失边界，停止报告整体 ITT 点估计、置信区间及收益。缺失边界与抽样置信区间的含义不同。
- 缺处理成本时，两种净收益均不可用。只缺逾期损失时，仅可使用损失假设。缺执行日志时，不能判断实际干预覆盖率。任何缺失都不自动补零。
- 分组与种子不符、组内样本不足或原始风险标准化均值差绝对值达到 0.1 时需核查。总人数比例检验以独立等概率分派为参照，分层平衡设计还应逐档核对人数并重放分组。通过检查不保证干预有效。
- 正式试点应提前固定入组规则、措施、随访窗口、样本量与分析时间，不可看结果后换种子。若同一用户反复入组或共享团队的工作量影响另一组，应按用户或团队重新设计随机化和区间。当前区间基于独立个体的近似计算。

## English

**All 1,000 cases and costs are synthetic.** The demo tests the analysis pipeline. Its intervention effect is built into the simulator and provides no evidence of actual savings at Boston 311.

Plan for a reduction from 20% to 12% (an 8 percentage point MDE), two-sided 5% significance and 80% power. The two-proportion normal approximation above requires 329 cases per arm before attrition or clustering. The demo fixes 1,000 cases and uses seed 20261223 to allocate A (usual process) and B (additional action) evenly within five baseline risk bands. Receipt probabilities are 5% and 90%, respectively. The simulator multiplies risk by 0.55 for recipients.

Analyze by assignment, keeping all 56 crossovers. A had 112 late cases out of 500 and B had 57 out of 500. The simulated ITT reduction is 11.0 percentage points (approximate 95% Newcombe interval 6.38–15.59). The interval includes effects below the 8-point MDE. Hiding the first 100 B outcomes gives worst-to-best bounds of −5.8 to 14.2 points. With missing outcomes the analysis withholds point estimates and net benefits.

For an all-B versus all-A rollout to 1,000 cases, the fixed cost is 500 and the additional operating cost is 7.148 per case. Assuming 200 per late case gives projected net benefit of 14,352, conditional on observed cost means. Using each simulated case's logged loss and expense gives 14,394 (approximate Welch interval 4,425–24,363). Missing costs suppress both projections. Missing losses suppress the ledger projection. Missing receipt logs prevent adherence checks. In a real pilot, freeze eligibility, allocation and follow-up in advance. The intervals assume independent units. Repeated customers or shared queues may require cluster randomization and different inference.

## 复现 / Reproduce

在仓库根目录使用 Node 24，两个检查均无需联网。仅在审核差异后移除 `--check` 重新生成汇总文件。

Run both offline checks from the repository root with Node 24. Omit `--check` only to regenerate the aggregate file after reviewing changes.

```sh
node tests/check-trial-core.cjs
node scripts/replay-trial.cjs --check
```
