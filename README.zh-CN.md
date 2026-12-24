# ProcessLens · 企业流程挖掘与工作流自动化平台

[在线体验](https://processlens.lee00c-05.workers.dev/) · [项目介绍](docs/Portfolio.md) · [三分钟演示](docs/Showcase.md) · [English](README.md) · v2.8.1

[![Offline verification](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml/badge.svg)](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml)

团队将归档时限从 48 小时收紧到 36 小时，复核人员会多收到多少任务？哪些工单值得提前介入？ProcessLens 用事件日志还原路径，帮助运营团队比较规则、处理例外、复盘决策。

**[试跑 1,000 笔工单](https://processlens.lee00c-05.workers.dev/#execution)**　先认领一项任务，登记处理成本和结果，再模拟其余记录。50 项常规复核和 500 项 B 组干预任务分别统计。查看哪些工单没执行、哪些结果待补，再按原分组比较本批净收益估计和全量推广估算。演练使用合成数据。[执行指南与收益计算](docs/Execution.md)

**[收益对账演示](https://processlens.lee00c-05.workers.dev/#benefits)**　调整模拟试验的退款或账单金额，检查差额如何影响收益判断。回款只列现金流。可以测算保本量、查看条件 ROI 区间和推广建议。[核算方法](docs/Execution.md)

**无需登录即可体验。** 打开「工单案例」，将每日名额从 2 调到 4。按默认假设，多复核 41 笔能多发现 23 笔最终超时的工单。调整参数不会修改原始日志。

**试试[三笔审批样例](examples/completion.csv)**　按通用流程导入，在「方案模拟」勾选「批准完成」并确认。按默认规则执行后，只有 C 进入归档清单，A、B 仍在待审批。如果两个标签页同时修改本机工作区，可在「本机存档」的「冲突副本」找回另一份修改。

**[体验团队复核](https://processlens.lee00c-05.workers.dev/#team-demo)**　查看零售邮件方案如何从 16,000 个名额调整到 8,000 个，打开消息中心定位原版本，再比较备份差异。示例均为模拟记录。[团队协作](https://processlens.lee00c-05.workers.dev/#team)支持实时同步、个人未读消息和独立复核。系统按日归档并保留 90 天。管理员可以预览差异、恢复团队实验，也可以下载本机副本。每次恢复前会先备份并校验当前数据。匿名干预任务可单独确认共享，团队能查看执行情况与成本。恢复实验不会回滚执行记录。[操作手册](docs/Team.md)

**[8,000 封邮件应该发给谁？](https://processlens.lee00c-05.workers.dev/#targeting)**　在 32,000 人验证集上比较按增量、按购买倾向和随机选人。按增量选人比随机选人估计多带来 43 位购买者，销售额差异仍不确定。可调整名额、邮件和成本，导出决策简报。[按行业查看 15 个案例](https://processlens.lee00c-05.workers.dev/#decisions) · [回测口径与复算](docs/Targeting.md)

**[真实实验](https://processlens.lee00c-05.workers.dev/#field-stores)**　15 项独立研究中，12 项提供可复算分组汇总，3 项展示研究估计。打开门店奖金的「收入与收益」调整销售增量，或核对[银行回款](https://processlens.lee00c-05.workers.dev/#field-westpac)与[退款义务](https://processlens.lee00c-05.workers.dev/#field-rondeau)。[导入已有实验](https://processlens.lee00c-05.workers.dev/#field-import) · [数据与方法](docs/Field-experiments.md)

**[模型迭代](https://processlens.lee00c-05.workers.dev/#learning-demo)**　用历史分数重训逻辑回归模型，检查同一测试期内的误差和分派结果。波士顿工单少分派 19 笔、多识别 91 笔历史逾期，概率误差是否改善仍不确定。本机数据支持版本切换和后续批次并行评分。[三行业重训报告](docs/Learning-replay.md)

**[干预实验](https://processlens.lee00c-05.workers.dev/#trial-demo)**　查看两组分层随机分派结果，尝试隐藏 100 笔结果，观察可判断的范围如何变化。在「收益验证」对比假设损失和逐笔记录两种口径。演示中的干预、结果和金额均为模拟数据。[实验设计与结果](docs/Intervention-study.md)

**[行业预测](https://processlens.lee00c-05.workers.dev/#industry)**　选择市政工单、医疗采购或电商履约，查看单笔 SHAP 或导入匿名 CSV。在「校准与漂移」查看 89,800 条后期样本的分行业结果，在「决策回放」比较复核名额和成本。[实验设计与适用范围](docs/Industries.md)

**[预警复核演示](https://processlens.lee00c-05.workers.dev/#review-demo)**　处理一笔模拟预警，再到「结果回填」预览并确认 12 笔模拟结果。查看 5 笔逾期中哪些低于阈值、哪些因名额已满未能分派。用自己的数据时，可从行业预测确认创建本机跟踪批次。[操作手册](docs/Guide.zh-CN.md#预警复核与结果回填) · [三行业历史回放](docs/Feedback-validation.md)

[跨行业验证与适用边界](docs/Transfer.md)　电商模型不适合直接用于医疗采购或市政工单。

**订单预警**　输入订单或上传 CSV，查看 XGBoost 评分与 SHAP 贡献。切换至决策模拟，比较阈值、人力与假设净收益。[模型说明](docs/Delivery.md)

[Olist 复测](docs/Olist-v2.md) · [真实订单与差评验证](docs/Olist.md) · [复核成本与消融](docs/Review-value.md) · [AI 对照评测](docs/PL100-v3.md) · [逐题结果](results/PL100-v3.csv) · [操作手册](docs/Guide.zh-CN.md)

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
python3 -B -m unittest discover -s tests
node scripts/prepare-helpdesk.cjs
node tests/check-study.cjs --report
npm run build
node scripts/validate-artifact.mjs
node scripts/bundle.mjs ProcessLens.html
```

数据保存在当前浏览器，清理浏览器数据会删除快照。单人原型不校验审批人身份，不向企业系统写入结果，外部 AI 助手默认关闭，启用方法见[服务端配置](docs/API.md)。请在切换设备前导出所需记录。

行业模型使用 [Olist、SCMS 和 Boston 311](docs/Industries.md)。工单案例数据来自 Ilya Verenich 的 [Helpdesk V1](https://doi.org/10.17632/39bp3vv62t.1)，随附 [MIT 许可](data/LICENSE-Helpdesk.txt)。公开运行记录来自 [pandas Actions](https://github.com/pandas-dev/pandas/actions)。
