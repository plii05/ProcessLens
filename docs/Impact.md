# ProcessLens 业务验证

[打开工作台](https://processlens.lee00c-05.workers.dev/#impact) · [默认结果](../results/impact.json) · [English](#english)

[三组审核实验](https://processlens.lee00c-05.workers.dev/#impact-abc) · [单笔与批量计时、离线生成与判读](Impact-ABC.md)

一次复核可能找对了风险，也可能来不及处置。一次操作可能更快，也可能带来额外返工。工作台把选单、耗时、准确率和实付金额分开，便于定位每一步的证据。

## 从现有数据开始

| 想验证的判断 | 如何操作 | 可以报告 | 尚需补充 |
|---|---|---|---|
| 模型能找到更多超时工单 | [等量回放](https://processlens.lee00c-05.workers.dev/#impact)固定每日限额，比较相同候选队列 | 复核量、命中与误报、配对区间 | 分派后的行动和真实结局 |
| 辅助判断更快且不牺牲质量 | [计时对照](https://processlens.lee00c-05.workers.dev/#impact-timer)连续完成一轮，保留错题 | 操作者本轮的时间差、正确数和误归档 | 不同操作者、独立批次和真实工作负荷 |
| 辅助流程费用更低 | [费用与质量](https://processlens.lee00c-05.workers.dev/#impact-cost)下载空表，填入可比批次 | 实付费用差、人工分钟、正确率变化 | 费用凭证、可比性、节省工时能否减少实际支出 |
| 模型调用量可核对 | [API 用量](https://processlens.lee00c-05.workers.dev/#impact-usage)按来源查看计数 | 有用量回执的输入和输出 Token、失败和缺失次数 | 服务商账单、重试费用和其他入口的调用 |
| 干预带来了增量回款 | 用[实验台账](Execution.md)跟踪分派、实际执行、结果、成本和账期 | 对照试验中可核对的组间差与不确定性 | 真实分组、完整账期及独立对账 |

## 复核名额相同的历史检验

默认每日最多 2 笔，先按工单开始时间做时间切分。第二条事件出现时符合预测条件的 897 笔中，下一次排队前已有 336 笔出现关闭事件，另有 29 笔超过假设时限。剩余 532 笔中有 343 笔最终超时。只使用分派时已知的信息，每个策略各复核 274 笔。

临期优先命中 192 笔，先到先审 188 笔，模型排序 174 笔。模型相对临期优先的差值为 −18 笔，按开始日与按决策日配对重采样的结论对分组敏感。保留临期规则作后续对照。把复核时间改成每笔 60 分钟后，在并行复核假设下，临期策略的 192 次命中中有 190 次来得及审完。账目仍计入全部 274 次复核成本。

[完整方法与敏感性](Impact-replay.md)和[第二条事件触发的预警](Review-value.md)采用不同的决策时点，不能把两张表的命中数直接相减来估计增益。

## 没有企业环境时的小型试验

1. 先用[模拟计时](Impact-timer.md)确认操作流程。一次只比较一个改动，例如是否展示系统计算的历时。练习题单独记录。
2. 准备脱敏任务，在看结果前写下任务边界、正确答案、允许的质量降幅、统计窗口和成本范围。在每对批次内平衡难度、任务量与顺序。不要让同一人凭记忆重复做原题。
3. 为每组保留从开始到验收的总人工分钟、返工、实际复核的任务数及账单。把可直接归属的费用填入[配对表](Impact-cost.md)。有依据的零可以填 0，未记录的用量或费用留空。
4. 导入后先核对两组总量，再看每对差异及其区间。批次对相互独立且已核验全部正确数时才勾选相应条件。一次 12 题的个人测试不能拆成多个独立批次。
5. 单列实际费用差与工时价值。以固定工资为例，少用 1 小时首先代表释放 1 小时产能。只有在减少了加班费、按量采购或其他实际开支后，才有相应的现金节约证据。

## 用量、存储和报告

用量表覆盖助手、PL100 A/B/C 组和分派对照的模型请求。查看页面、登录状态查询、恢复历史结果和本地计算不会产生新的计量。每次新请求独立计数。请求失败也可能产生费用，缺失的用量不按零处理。[PL100 v3](PL100-v3.md) 的两组历史记录单列展示，未并入本次统计。

- **Markdown 简报**用于展示已应用的设置、分组结果、限制和假设。未完成计时不展示时间差。
- **JSON 报告**包含历史回放、已完成计时的模拟任务明细、配对汇总和用量计数。配对行、编号、文件名和助手请求原文不写入该报告。导入来源由用户核验。内置示例始终用于演练。
- **工作区快照**仅保留本模块的回放参数。计时、用量和导入数据在刷新、恢复快照或切换工作区后清空。先下载需要的报告，原始账单请在本机单独保存。

## 本地复现

使用 Node.js 24。前两条命令校验默认结果并生成模拟配对表。第三条直接输出示例汇总。处理真实账单时建议使用仓库之外的文件路径。

```sh
node scripts/replay-impact.cjs --check
node cli/impact.cjs --example > /tmp/processlens-demo.csv
node cli/impact.cjs /tmp/processlens-demo.csv --hourly 30 --fixed 20 --margin-pp 2 --independent --verified
```

示例预期为 12 对模拟批次、每组 1,200 项、差额 189 分钟、直接费用差 5.022 美元。给定上述假设的情景净值为 79.522 美元。实际企业收益一栏保留为空。

## English

[Replay](https://processlens.lee00c-05.workers.dev/#impact) · [Timing](https://processlens.lee00c-05.workers.dev/#impact-timer) · [Costs](https://processlens.lee00c-05.workers.dev/#impact-cost) · [Usage](https://processlens.lee00c-05.workers.dev/#impact-usage)

Use the [replay protocol](Impact-replay.md#equal-budget-replay) to test selection under a fixed daily cap. On 532 open Helpdesk tickets, all three policies selected 274 cases. Earliest deadline identified 192 eventual breaches, first-in 188 and model risk 174. The paired difference of −18 has a 95% interval of [−38, +1] by start date and [−29, −8] by queue date. No observed loss prevention is attributed to the tool.

Run the [timed protocol](Impact-timer.md#english-protocol) for a within-operator check on synthetic tasks. Use independent, matched batches to assess performance beyond that session. Predefine the accuracy margin and verify all labels. Upload two rows per pair with a common currency and equal task counts. Use `baseline` and `assisted` for `arm`. Leave missing measurements blank. Token counts alone cannot establish fees. See the [schema and CLI](Impact-cost.md#english). The example above yields 189 minutes and USD 5.022 in direct savings on synthetic data.

The paired t intervals target the unweighted mean batch difference. Overall accuracy weights tasks by count. The quality decision requires verified labels, independent pairs, at least ten pairs and an available interval. Keep the labor-value scenario separate from billed charges. Use the [intervention ledger](Execution.md#english) to track attributable outcomes.

The session meter counts assistant, PL100 and routing requests separately from archived examples. Export the applied results before reloading or switching workspaces. Only the queue settings persist in local snapshots. Reports omit imported rows, batch IDs and prompt text.
