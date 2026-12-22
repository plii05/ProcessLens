# Helpdesk · 72 h · 13619 events · Deduplicated

## 业务问题

在工单出现第二条事件时，能否提前识别最终会超时的工单？只评估第二活动非 A6 且尚未超时的样本。以首个事件起 72 小时为假设时限。数据没有合同承诺、人员成本或干预结果。

## 数据与清洗

意大利软件公司帮助台日志，2010–2012 年。活动已匿名化，全部工单最后一条为 A6，但去重后有 256 笔更早也出现 A6，不能据此判定结案。预测目标为第二条记录至最后一条记录的时长。保留原始顺序处理同秒事件，原时间没有时区，以统一时钟计算。13,710 条中 91 条在工单、活动、时刻上完全相同。切换去重方式后，测试样本为 897 笔，分组误差为 137.33 小时。

## 时间切分

按首事件排序，在 70% 位置切分（2012-01-25）。切点前结束 2620 笔，跨界剔除 42 笔，切点后开始 1142 笔。测试期排除缺少第二条记录或第二活动为 A6 的 93 笔，再排除已达时限的 152 笔。最终训练 1843 笔，测试 897 笔。

## 预测方法

基线使用训练集剩余时长中位数。分组方法按前两个活动和已用时长四分位匹配历史工单，少于 20 笔时依次回退到第二活动、全局。若已用时长加历史分位数超过时限则预警。另比较历史超时率至少 60% 的分组。

## 运营判断

按 161 个工单开始日配对重采样 2,000 次，分组减基线的 MAE 差值 95% 区间为 [-0.44, 1.76] h。区间包含 0，无法确定哪种方法误差更小。 分组预测的平均绝对误差比基线高 0.68 小时。分组 P50 需复核 62 笔，命中 47 笔。基线需复核 56 笔，命中 46 笔。P90 则需复核 897 笔。此结果仅供回放，建议先并行记录预警，在新时间段验证，再随机分组测试人工跟进对超时率的影响。

## 试点建议

测试期共有 376 笔超过假设时限。分组 P50 漏掉 329 笔，召回率 12.5%。与简单基线相比，多复核 6 笔只多命中 1 笔，暂不建议用分组策略替换基线。试点时，对符合条件的预警工单随机分配常规处理或提前跟进。以超时率为主指标，同时监测每百笔新增人工分钟和未预警工单的等待时间。

MAE (h) · Global 136.65 / Grouped 137.33

| 策略 | 预警 | 命中 | 误报 | 漏报 | 精确率 | 召回率 |
|---|---:|---:|---:|---:|---:|---:|
| 全局 P50 | 56 | 46 | 10 | 330 | 82.1% | 12.2% |
| 分组 P50 | 62 | 47 | 15 | 329 | 75.8% | 12.5% |
| 分组 P75 | 897 | 376 | 521 | 0 | 41.9% | 100.0% |
| 分组 P90 | 897 | 376 | 521 | 0 | 41.9% | 100.0% |
| 历史超时率 ≥ 60% | 7 | 5 | 2 | 371 | 71.4% | 1.3% |

## 复核容量与假设净值

风险阈值 ≥ 50%，每日最多 2 笔，每笔 10 分钟，人工 60 元/时，避免一次超时价值 200 元，干预成功率 10%。日志没有记录干预效果。

| 模型 | Brier ↓ | 复核 | 命中 | 漏报 | 超容量 | 工时 | 假设净值 ¥ | 回本干预率 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 全局均值 | 0.2435 | 0 | 0 | 376 | 0 | 0.0 | 0.00 | — |
| 仅已用时间 | 0.2359 | 48 | 39 | 337 | 5 | 8.0 | 300.00 | 6.2% |
| 仅活动 | 0.2440 | 24 | 10 | 366 | 1 | 4.0 | -40.00 | 12.0% |
| 时间与活动 | 0.2354 | 56 | 41 | 335 | 6 | 9.3 | 260.00 | 6.8% |
| 时间与星期 | 0.2339 | 112 | 69 | 307 | 117 | 18.7 | 260.00 | 8.1% |
| 活动与星期 | 0.2382 | 66 | 36 | 340 | 112 | 11.0 | 60.00 | 9.2% |
| 时间、活动与星期 | 0.2332 | 93 | 60 | 316 | 56 | 15.5 | 270.00 | 7.8% |

Verenich (2016), Helpdesk V1, MIT · https://doi.org/10.17632/39bp3vv62t.1

---

# Helpdesk · 72 h · 13619 events · Deduplicated

## Question

At the second event, which tickets with a non-A6 second activity warrant review before a 72 h deadline? This is an illustrative target measured from the first event. Contract terms, costs and intervention outcomes are unavailable.

## Data quality

Italian software help desk, 2010–2012. All traces end at A6, but 256 deduplicated traces also contain an earlier A6. We predict time to the final record, not verified resolution. Activity codes are anonymous. Ties retain file order. The clock lacks a time zone and is treated uniformly. Of 13,710 events, 91 duplicate a ticket, activity and timestamp. The alternate cleaning choice gives 897 eligible cases and 137.33 h MAE.

## Temporal holdout

Split at the 70th percentile of start times (2012-01-25). 2620 ended before the cutoff, 42 overlapped it and were removed, and 1142 started at or after it. Exclude 93 traces with no second event or A6 as their second event and 152 already at the deadline. Eligible train / test sizes are 1843 / 897.

## Prediction method

The baseline uses the training median remaining time. Match the first two activities and elapsed-time quartile, falling back to the second activity and then the full training set if fewer than 20 observations match. Alert when elapsed time plus the remaining-time quantile exceeds the deadline. Also test a historical breach rate of at least 60%.

## Operating decision

Paired bootstrap over 161 start dates, 2,000 draws. 95% interval for grouped minus baseline MAE is [-0.44, 1.76] h. The interval includes zero. Neither method has a clear advantage. Grouped MAE is 0.68 h higher than baseline. Grouped P50 flags 62 tickets and catches 47 breaches. The baseline flags 56 and catches 46. P90 flags 897. Log alerts in shadow mode and validate on a later period before randomizing follow-up to measure actual impact.

## Pilot design

Of 376 breaches, grouped P50 misses 329 (recall 12.5%). Six additional reviews yield only one extra hit in aggregate. Retain the baseline for comparison. Randomize eligible alerts to usual care or early follow-up. Track breach rate, extra staff minutes per 100 tickets and waiting time for unflagged cases.

MAE (h) · Global 136.65 / Grouped 137.33

| Policy | Alerts | Hits | False alarms | Misses | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| Global P50 | 56 | 46 | 10 | 330 | 82.1% | 12.2% |
| Grouped P50 | 62 | 47 | 15 | 329 | 75.8% | 12.5% |
| Grouped P75 | 897 | 376 | 521 | 0 | 41.9% | 100.0% |
| Grouped P90 | 897 | 376 | 521 | 0 | 41.9% | 100.0% |
| Historical rate ≥ 60% | 7 | 5 | 2 | 371 | 71.4% | 1.3% |

## Review capacity and hypothetical net value

Risk ≥ 50%, daily cap 2, 10 min/review, ¥60/h, ¥200 per avoided breach, prevention 10%. No intervention outcomes were observed.

| Model | Brier ↓ | Reviews | Hits | Misses | Over cap | Hours | Scenario net ¥ | Break-even |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Overall | 0.2435 | 0 | 0 | 376 | 0 | 0.0 | 0.00 | — |
| Elapsed | 0.2359 | 48 | 39 | 337 | 5 | 8.0 | 300.00 | 6.2% |
| Activity | 0.2440 | 24 | 10 | 366 | 1 | 4.0 | -40.00 | 12.0% |
| Elapsed + activity | 0.2354 | 56 | 41 | 335 | 6 | 9.3 | 260.00 | 6.8% |
| Elapsed + weekday | 0.2339 | 112 | 69 | 307 | 117 | 18.7 | 260.00 | 8.1% |
| Activity + weekday | 0.2382 | 66 | 36 | 340 | 112 | 11.0 | 60.00 | 9.2% |
| All three | 0.2332 | 93 | 60 | 316 | 56 | 15.5 | 270.00 | 7.8% |

Verenich (2016), Helpdesk V1, MIT · https://doi.org/10.17632/39bp3vv62t.1
