# 订单预警 · Delivery risk

[打开工作台](https://processlens.lee00c-05.workers.dev/) → 模拟与决策 → 订单预警。无需登录。示例为可编辑输入。模型只适合研究巴西历史电商订单。训练使用 41,081 笔订单，2018 年测试集包含 52,999 笔最终签收订单。[验证集选择与原始报告](Olist-v2.md)

## 预测与解释

1. 选择单笔预测。交运时距预计签收 3 天、下单后 48 小时发货的默认示例，迟到概率约为 22.92%。单笔预测不会改变历史回测。
2. 查看橙色和绿色条。SHAP 在模型原始对数几率尺度上计算，基准加各项贡献后通过 sigmoid 转成概率。未观察的分裂按子节点 Hessian 覆盖权重分配，深度最多 4，逐叶枚举路径上的特征子集，重复特征共用开关。先计算 68 个特征值，再按字段求和为 9 组。全局重要性取各组贡献绝对值在测试集上的均值。特征相关性会影响解释，不能据此断定改变某个字段会改善物流。
3. 下载 CSV 模板，按匿名订单编号、当地交运时间、距预计签收的自然日数、交运前小时数、商品行数、金额及运费（BRL）、收发州填入。只支持单一发货州。每批 1–5,000 笔，最多 2 MB。当地时间使用 YYYY-MM-DDTHH:mm:ss，无时区后缀。只处理尚未逾期的订单。批次在浏览器内存中处理，单笔输入和策略存入本机快照。导出清单包含风险、阈值、每日名额和建议，不执行实际派单。

## 决策模拟

按交运顺序每日先到先审，超过名额单列。输入整数百分比，策略对比使用全部 206 个交运日的历史评分和结果，保留原始顺序。评分向下取整到百分位，和原预测比较整数百分比阈值等价。历史复盘与上传批次独立，上传订单没有结果标签，不能估计其实际命中率或干预收益。

默认风险阈值 14%，每天最多 10 单，复核 1,260 单，命中 429 单，漏报 3,503 单。每日 11 单时多复核 80 单，多命中 24 单。若每单 10 分钟、时薪 60 元、避免一次迟到价值 200 元、干预成功率 20%，额外净收益为 160 元。若成功率低于默认方案的盈亏平衡点 14.69%，默认方案将亏损。货币为人民币假设值，未证实存在干预效果。导出 JSON 包含当前单笔结果及策略，策略 CSV 包含各阈值指标。

## Reproduce

The model and compressed historical scores in web/olist-data.js are derived from [Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Non-commercial research use only. No source IDs or customer reviews are embedded. Use Node 24, NumPy, scikit-learn 1.8.0 and xgboost-cpu 3.5.0 with the original archive.

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 python3 scripts/olist-models.py /path/to/archive.zip --web --check
npm test
```

The browser scorer and native Python predictions differed by at most 2.76e-7 across 52,999 rows with no change in 14% alert decisions. For every 53rd row starting at index zero (1,000 rows), the largest absolute difference from native XGBoost pred_contribs was below 1.13e-6 in log-odds, including bias. Historical interventions were never measured.
