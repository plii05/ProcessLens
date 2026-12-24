# ProcessLens · 流程挖掘与工作流自动化

[打开在线工作台](https://processlens.lee00c-05.workers.dev/) · [English](#english) · [三分钟演示](Showcase.md) · [源代码](https://github.com/plii05/ProcessLens)

## 场景与设计

运营团队想缩短处理时限，但复核人手有限。ProcessLens 将单号、活动和时间戳还原为流程路径，让团队在执行前看到规则变化会增加多少任务、影响哪些单号，以及现有复核能力能覆盖多少风险。

我独立完成了浏览器端流程分析、规则模拟、人工复核和模型服务的开发。用户可以在本地导入日志、比较方案、分派任务并追溯处理记录。需要模型协助时，先预览将要发送的字段。模型生成草案，用户确认后才应用。

## 用三个问题展示项目

| 业务问题 | 可复现的结果 | 如何解读 |
|---|---|---|
| 缩短时限要增加多少人力？ | 240 笔模拟采购订单从 48 小时改为 36 小时，复核量从 55 增加至 136 | 按每笔 6 分钟估算，增加 8.1 小时工作量 |
| 规则能纠正哪些模型错误？ | [C 组新题](PL100-v3.md)中，纯模型通过 81/100，协同通过 100/100。此前 B 组消融中，去掉字段校验后，材料题从 46/50 降到 31/50 | 优先保留单号、金额和日期校验。解释题仅检查措辞及核查建议 |
| 每天多给两个复核名额有何影响？ | 真实 Helpdesk 测试期 897 笔，按 72 小时和 50% 风险阈值回放。每日上限从 2 调到 4，复核从 93 增至 134，命中从 60 增至 83 | 多复核 41 笔可多发现 23 笔最终超时工单。实际避免的超时数量仍需试点验证 |

## 模型能跨行业使用吗？

[迁移实验](Transfer.md)发现，直接把电商履约模型套到市政工单和医疗采购上，排序能力不稳定。我为三个场景分别配置了模型，按时间拆分训练、校准、验证和后期测试。三个场景中，验证期选出的校准方案都在后期出现更高的概率误差。工作台保留原始概率，支持逐笔查看 SHAP 贡献、批量安排复核并回放阈值决策。[实验与边界](Industries.md)

## 预警之后如何验证决策？

我将初始评分、当日名额和分派结果保留下来，让运营人员记录复核措施，再单独回填所有组的实际结果。在[三行业历史回放](Feedback-validation.md)中，89,800 笔记录按时间分成 21 个批次，按默认规则生成 6,685 个模拟任务。波士顿工单的阈值召回率为 78.00%，受每日 50 个名额限制，实际分派覆盖了 22.69% 的逾期工单。这项实验能定位名额不足带来的遗漏，实际干预效果还需单独试验。

## 什么时候更新模型，如何验证干预？

我在本机回填数据上实现了带正则化的逻辑回归重训、时间切分、版本回退和并行评分。在[公开数据回放](Learning-replay.md)中，波士顿的候选模型用更少的复核名额多识别出 91 笔历史逾期，但概率误差差值区间包含零，因此保留原分派。我另行开发了[分层随机实验](Intervention-study.md)，在 1,000 笔模拟记录上验证样本量规划、按最初分组估计效果、缺失敏感性分析和两种收益口径。

## 模型排序能比简单规则多发现问题吗？

我把每日上限固定为两笔，只用决策时可见的工单状态进行[同等名额回放](Impact-replay.md)。三种策略各复核 274 笔，按临期顺序命中 192 笔最终超时的工单，风险模型命中 174 笔。按工单开始日配对重采样后，差值的 95% 区间为 [−38, +1]。我保留临期规则作为下一轮的对照，并设计了人工计时和配对账单核验，用来区分命中、节省的工时与实际支出。

## 面试开场

我从运营团队的一个具体决策开始做这个项目。假如归档时限缩短半天，复核团队能不能接得住？我先用模拟订单重建流程，把规则变化转成可核对的单号和工作量。随后我在公开工单上按时间切分训练集和测试集，比较七种预警方案。完整模型能发现更多超时，但复核成本也更高，所以我把名额和成本做成可调参数。对 AI 助手，我保留每次模型的原始预测，逐个移除校验模块，确认材料字段核对对结果贡献最大。

## 简历项目经历

**ProcessLens｜企业流程挖掘与工作流自动化平台 · 独立开发**

- 基于 JavaScript、Node.js、IndexedDB 与 Cloudflare Workers 搭建流程分析与自动化工作台，支持 11 类业务场景、规则模拟、异常分派及人工复核追踪。
- 设计规则、模型及协同方案对照实验，通过消融定位字段校验的贡献。在新一批 80 条模拟材料与编排指令上，协同方案通过 80 条，纯模型通过 62 条。
- 基于 3,804 笔公开工单开展时间回测与配对重采样，比较七种预警方案，量化不同人力预算下的覆盖率、复核工时及盈亏平衡条件。
- 针对三个行业分别开展 XGBoost 风险预测与概率校准，在 89,800 条后期样本上检验排序和概率误差，结合 SHAP、每日复核名额与成本假设评估预警策略。

## English

**ProcessLens · Process mining and workflow automation**  
Independent project · Python, XGBoost, JavaScript, Node.js, IndexedDB, Cloudflare Workers, OpenAI Responses API

How much extra work does a tighter deadline create? I built ProcessLens to reconstruct event histories, preview routing changes and trace human review decisions. Visitors can explore the demo without signing in. The optional assistant prepares a draft for review.

- **Workflow simulation.** Reducing the deadline from 48 to 36 hours raised manual reviews from 55 to 136 across 240 simulated orders. At six minutes per review, that adds 8.1 hours of work.
- **Assistant evaluation.** On [100 new synthetic cases](PL100-v3.md), the model alone passed 81 and the combined system passed 100. In the earlier B study, removing source-field checks reduced document passes from 46 to 31 out of 50. The explanation tests screen wording and suggested checks only.
- **Historical replay.** I compared seven warning policies using a chronological split of 3,804 public Helpdesk tickets. Among 897 eligible test tickets, raising the daily review limit from two to four flagged 23 additional breaches at the cost of 41 extra reviews. The replay cannot establish how many breaches intervention would prevent.

- **[Equal-capacity replay](Impact-replay.md#equal-budget-replay).** With 274 reviews per strategy the earliest deadline rule flagged 192 eventual breaches and the risk model flagged 174. I kept the simpler comparator and implemented timed tasks and paired invoice analysis to test operational value separately.
- **[Model updates](Learning-replay.md#english).** I implemented regularized logistic refits, later-period comparisons and parallel scoring. Boston's candidate flagged 91 additional historical delays with 19 fewer assignments. The paired interval for the Brier difference crossed zero.
- **[Intervention design](Intervention-study.md#english).** I implemented stratified assignment, intention-to-treat estimates, missing-data bounds and rollout economics. A synthetic 1,000-case study tests the analysis workflow. A real pilot is still needed to measure impact.

- **[Outcome tracking](Feedback-validation.md#english).** I replayed 89,800 historical records in 21 batches. The default policies produced 6,685 simulated review tasks. In Boston, a 25% threshold captured 78.00% of late cases. Under the 50-per-day cap, only 22.69% received a slot. The demo separates review completion from observed outcomes.
- **[Industry risk](Industries.md).** I evaluated three domain-specific models on 89,800 later records. I compared calibration over time, inspected SHAP contributions and tested how missing closure times affect the city-service results.

[Holdout results](../results/PL100-v3.csv) · [Component ablations](../results/assistant-ablation.csv) · [Historical replay](../results/Helpdesk-Case-Study.md) · [Cost assumptions](Review-value.md)
