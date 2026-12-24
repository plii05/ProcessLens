# ProcessLens · 企业流程挖掘与工作流自动化平台

[在线体验](https://processlens.lee00c-05.workers.dev/) · [项目介绍](docs/Portfolio.md) · [三分钟演示](docs/Showcase.md) · [English](README.md) · [开发路线图](ROADMAP.md) · v2.9.1

[![Offline verification](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml/badge.svg)](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml)

[三组审核实验](https://processlens.lee00c-05.workers.dev/#impact-abc) · [单笔与批量计时、离线生成与判读](docs/Impact-ABC.md)

ProcessLens 用事件日志还原业务流程，帮助运营团队判断哪些任务需要人工复核，追踪干预是否执行，以及核对实际支出。示例、历史回放和配对分析均可离线运行，无需登录或配置模型密钥。

## 先看一个决策

**如果每天最多复核两笔工单，优先看哪两笔？** 打开[业务验证](https://processlens.lee00c-05.workers.dev/#impact)。在真实 Helpdesk 测试期的 897 笔工单中，次日零点仍开放且未过 72 小时时限的有 532 笔。三种策略各分到 274 个名额。

| 排序方式 | 最终超时且选中 | 误报 | 漏报 |
|---|---:|---:|---:|
| 临近时限优先 | 192 | 82 | 151 |
| 先到先审 | 188 | 86 | 155 |
| 模型风险优先 | 174 | 100 | 169 |

风险模型比临期规则少命中 18 笔。按工单开始日重采样的 95% 区间为 [−38, +1]，按决策日分组则为 [−29, −8]。结论对分组方式敏感。下一轮保留临期规则作基准。日志未观测实际干预效果，命中数不能折算为已挽回的损失。

[复现结果](results/impact.json) · [方法、截止时间与敏感性](docs/Impact-replay.md) · [完整验证指南](docs/Impact.md)

## 选择要验证的问题

| 问题 | 打开工作台 | 证据与限制 |
|---|---|---|
| 系统辅助是否更快？ | [12 题计时对照](https://processlens.lee00c-05.workers.dev/#impact-timer) | 同一操作者比较两种方式，核对误归档和额外复核。[模拟任务设计](docs/Impact-timer.md) |
| 节约的时间能否抵消费用？ | [费用与质量](https://processlens.lee00c-05.workers.dev/#impact-cost) · [API 用量](https://processlens.lee00c-05.workers.dev/#impact-usage) | 导入匿名批次汇总，检查配对差异、正确率与实付金额。[字段与命令行](docs/Impact-cost.md) |
| 如何安排有限的名额？ | [决策案例](https://processlens.lee00c-05.workers.dev/#decisions) · [零售投放](https://processlens.lee00c-05.workers.dev/#targeting) | 在 32,000 名顾客的留出集比较增量、购买倾向和随机选择。[回测方案](docs/Targeting.md) |
| 哪些预警值得人工复核？ | [行业预测](https://processlens.lee00c-05.workers.dev/#industry) · [预警复核](https://processlens.lee00c-05.workers.dev/#review-demo) · [模型更新](https://processlens.lee00c-05.workers.dev/#learning-demo) | [行业模型](docs/Industries.md)、[回填](docs/Feedback-validation.md)与[时间外验证](docs/Learning-replay.md) |
| 如何从分组跟踪到回款？ | [分组实验](https://processlens.lee00c-05.workers.dev/#trial-demo) · [执行 1,000 笔工单](https://processlens.lee00c-05.workers.dev/#execution) · [收益对账](https://processlens.lee00c-05.workers.dev/#benefits) | [干预设计](docs/Intervention-study.md)与[执行台账](docs/Execution.md)使用演练数据 |
| 真实业务实验有何结果？ | [门店](https://processlens.lee00c-05.workers.dev/#field-stores) · [还款提醒](https://processlens.lee00c-05.workers.dev/#field-westpac) · [退款保障](https://processlens.lee00c-05.workers.dev/#field-rondeau) · [自行导入](https://processlens.lee00c-05.workers.dev/#field-import) | [15 项外部研究](docs/Field-experiments.md)中 12 项可复算汇总对比，3 项展示论文估计。研究收益属于原场景 |
| 团队如何复核与恢复？ | [只读演示](https://processlens.lee00c-05.workers.dev/#team-demo) · [团队空间](https://processlens.lee00c-05.workers.dev/#team) | [成员权限、实时同步、版本记录与备份](docs/Team.md) |

<details>
<summary>更多案例与评测资料</summary>

**无需登录即可体验。** 打开「工单案例」，将每日名额从 2 调到 4。按默认假设，多复核 41 笔能多发现 23 笔最终超时的工单。调整参数不会修改原始日志。

**试试[三笔审批样例](examples/completion.csv)**　按通用流程导入，在「方案模拟」勾选「批准完成」并确认。按默认规则执行后，只有 C 进入归档清单，A、B 仍在待审批。如果两个标签页同时修改本机工作区，可在「本机存档」的「冲突副本」找回另一份修改。

[跨行业验证与适用边界](docs/Transfer.md)　电商模型不适合直接用于医疗采购或市政工单。

**订单预警**　输入订单或上传 CSV，查看 XGBoost 评分与 SHAP 贡献。切换至决策模拟，比较阈值、人力与假设净收益。[模型说明](docs/Delivery.md)

[Olist 复测](docs/Olist-v2.md) · [真实订单与差评验证](docs/Olist.md) · [复核成本与消融](docs/Review-value.md) · [AI 对照评测](docs/PL100-v3.md) · [逐题结果](results/PL100-v3.csv) · [操作手册](docs/Guide.zh-CN.md)

</details>

## 快速体验

解压后双击 web/index.html。也可以在项目根目录运行 `npm run dev`，打开 http://127.0.0.1:3911。推荐使用固定地址保存本机工作区。切换数据前先保存快照。

1. 在采购验收示例中查看主路径、重复验收和财务复核。相邻事件的时间差可能包含等待和运输。
2. 进入方案模拟，保留末节点与重复活动限制，对比两种时限。240 笔模拟订单中，人工复核量从 55 笔增到 136 笔。
3. 执行后尝试退回、补正、会签与归档。已归档事项重新打开时重新计算期限。重跑批次会继承未结事项原期限。
4. 打开独立的工单案例，切换五档时限及原始、去重两种口径，下载逐笔 CSV 和 Markdown 报告。

## 数据与验证

导入 [UTF-8 示例](examples/sample.csv) 同格式文件，必填列为 case_id、activity、timestamp。建议使用带时区的 ISO 时间，同秒事件保持行序。单文件上限 8 MB、50,000 条事件。仅使用脱敏数据。

| 数据 | 可回答的问题 | 结果 |
|---|---|---|
| [11 类合成流程](results/scenarios.csv) | 规则变更对复核量和排班的影响 | 2,520 笔模拟实例，收益依赖输入假设 |
| [pandas 公开运行](results/public-forecast.json) | 只看执行时长会漏掉哪些失败 | 独立于采购示例，可追溯至公开运行记录 |
| [Helpdesk 工单](results/Helpdesk-Case-Study.md) | 分组预测能否降低剩余时长误差 | 72 小时假设下，897 笔测试工单的 MAE 从 136.65 增至 137.33 小时 |

按工单开始日配对重采样 2,000 次，误差差值 95% 区间为 −0.44 至 +1.76 小时。现有证据不足以支持更换基线。详见[逐笔预测](results/helpdesk-72h.csv)和[全部实验](results/helpdesk.json)。

## 复现

常规测试和构建使用 Node 24、Python 3.12 和 Bash。单独重训行业模型需要[科学计算依赖与原始数据](docs/Industries.md)。以下命令分别检查功能、重建工单数据和报告、验证构建并输出离线单文件。

```sh
npm test
node scripts/replay-impact.cjs --check
python3 -B -m unittest discover -s tests
node scripts/prepare-helpdesk.cjs
node tests/check-study.cjs --report
npm run build
node scripts/validate-artifact.mjs
node scripts/bundle.mjs ProcessLens.html
```

本地工作区的快照保存在当前浏览器。团队协作使用独立的[身份验证与存储](docs/Team.md)。计时、配对批次与用量计数只保留在当前页面内存中，刷新前请先导出。请使用脱敏日志。外部模型调用需[单独配置](docs/API.md)，演练不会向企业系统写入结果。

行业模型使用 [Olist、SCMS 和 Boston 311](docs/Industries.md)。工单案例数据来自 Ilya Verenich 的 [Helpdesk V1](https://doi.org/10.17632/39bp3vv62t.1)，随附 [MIT 许可](data/LICENSE-Helpdesk.txt)。公开运行记录来自 [pandas Actions](https://github.com/pandas-dev/pandas/actions)。
