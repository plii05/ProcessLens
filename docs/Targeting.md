# 同样的 8,000 封邮件，应该发给谁？

[打开投放回测](https://processlens.lee00c-05.workers.dev/#targeting) · [决策案例](https://processlens.lee00c-05.workers.dev/#decisions) · [原始实验](https://processlens.lee00c-05.workers.dev/#field-retail) · [English](#english)

## 业务判断

在留出的 32,000 名客户中，按预计购买增量分配 8,000 个名额，比等概率抽取估计多带来 43.2 位购买者。与优先联系本来就容易购买的客户相比，差异尚不确定。销售额的两项策略差额区间也都包含零。下一轮可用相同名额随机比较两套选人方案，预先固定主要指标和观察期，收集真实毛利、退货及触达成本，再决定是否扩大投放。

| 策略 | 相对不发邮件的新增购买人数 | 近似 95% 区间 | 估计增量销售额（美元） | 近似 95% 区间（美元） |
|---|---:|---:|---:|---:|
| 增量优先 | 90.4 | 49.7 至 131.2 | 8,569.66 | 2,067 至 15,073 |
| 购买倾向优先 | 71.4 | 28.4 至 114.3 | 8,413.34 | 1,194 至 15,633 |
| 随机选择 | 47.3 | 27.0 至 67.5 | 6,039.15 | 2,739 至 9,340 |

上表为历史随机实验数据上的策略期望值。比较策略时需要保留共用样本的相关性，因此下表直接对差额求区间。

| 增量优先相比 | 购买人数差与 95% 区间 | 销售额差与 95% 区间（美元） |
|---|---:|---:|
| 随机选择 | +43.2 [8.5, 77.8] | +2,530.51 [−3,030, 8,091] |
| 购买倾向优先 | +19.0 [−21.0, 59.1] | +156.32 [−6,863, 7,176] |

## 实验数据与计算

[Hillstrom 的实验说明](https://blog.minethatdata.com/2008/03/minethatdata-e-mail-analytics-and-data.html?m=0)描述了 64,000 名过去一年有购买的客户。三组分别随机收到男装邮件、女装邮件或不收到邮件，观察两周。使用[固定版本的 CSV](https://raw.githubusercontent.com/W-Tran/uplift-modelling/0b9b1787a33a0f67bd66dda6910b08fa67c1564d/data/hillstrom/Kevin_Hillstrom_MineThatData_E-MailAnalytics_DataMiningChallenge_2008.03.20.csv)。线上发布六个客群的汇总，未发布个体明细。

1. 对从 0 开始的原始行号 i，计算字符串 `ProcessLens-v2.5:{i}` 的 SHA-256，按摘要字节升序取前 32,000 行训练，余下 32,000 行验证。原始分组保持不变。
2. 使用干预前的历史购买品类和距上次购买的月数（1–6 或 7–12）形成六层，排除干预后的访问、订单和金额等信息。各层各实验组训练率等于该层组购买人数加 500 倍该实验组总体训练购买率，再除以该层组训练人数加 500。固定平滑参数用于减少小样本波动。
3. 增量策略在每层选训练购买率最高的邮件，按其与对照组的平滑率差分配名额。购买倾向基线按平滑对照率排序，随机基线令每位客户入选概率相同。两个基线共用训练集整体表现最好的邮件。默认设置下六层都选男装邮件，策略差异来自选人。增量策略分给近六个月两类都买过的客户 2,248 个名额，另 5,752 个名额在距上次购买 7–12 个月且仅买过女装的客户中随机分配。
4. 以验证集各层客户数为目标人群。按各层名额乘以层内邮件组与不发组的均值差后相加，得到新增购买人数和销售额的期望值。对比两个策略时先对相同层和实验组的系数求差，再累加系数差平方乘以样本方差除以组内人数。区间采用逐项正态近似。
5. 默认 25% 覆盖率用于示范。调整覆盖率或更换邮件后，所有结果仅供探索。多个方案共用验证集，不能用其中最大值宣称已找到最优策略。区间以已拟合的策略、目标分层与样本量固定为前提，未含重新拟合、反复择优、季节变化及跨业务迁移的不确定性。
6. 净收益情景以销售额增量乘假设毛利率，扣除每封变动费用和一次固定费用。默认毛利率 30%、每封 0.05 美元、固定费用为零，均为可调示例。零名额表示不启动投放。成本只影响财务情景，排序目标始终是新增购买人数。

## 复算

下载上面的固定版本，保持文件行序和内容不变并命名为 `hillstrom.csv`。在仓库根目录运行以下命令。

```sh
python3 scripts/prepare-targeting.py hillstrom.csv --check
python3 scripts/verify-targeting.py hillstrom.csv
node tests/check-targeting-core.cjs
node tests/check-decisions.cjs
```

第一条命令校验汇总，去掉 `--check` 会重建 `web/targeting-data.js`。第二条用独立的 Python 代码复核主场景。安装 NumPy 时，还会按固定训练结果、固定名额在各层组内执行 30,000 次配对重抽样，每次保留购买与金额的配对关系。用 NumPy 2.3.5 复核，增量优先对随机的购买人数差 95% 百分位区间为 8.86 至 78.38，销售额差为 −2,974.91 至 8,185.07 美元。网页显示上表的解析近似区间。

## English

[Open the retail replay](https://processlens.lee00c-05.workers.dev/#targeting). At 25% coverage of the 32,000-person holdout, targeting estimated purchase lift instead of a random audience yields an estimated 43.2 more buyers (pointwise 95% CI 8.5 to 77.8). The sales difference is uncertain, as is the buyer difference compared with propensity targeting. All policies selected the same menswear offer in this split.

The ranking uses only purchase categories and recency recorded before assignment. Half the data trains six strata with arm-level shrinkage. The other half estimates outcomes under a fixed quota. Shared cell weights are differenced before variance estimation. The intervals condition on the fitted rule and held-out group sizes. Use changes to reach or offer for exploration only. Unit cost, gross margin and fixed spending are assumptions. A prospective policy trial with complete costs would be needed to establish realized returns.

The pinned data link and reproduction commands are above. The optional paired bootstrap resamples customers within held-out cells and keeps training fixed. Only aggregate statistics are bundled with the browser application.
