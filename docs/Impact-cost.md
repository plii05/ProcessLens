# 配对批次验证与费用核算

用同一批任务比较常规流程和 ProcessLens 辅助流程。可以导入本项目的核查记录，也可以将其他系统已经产生的工时、账单和质检数据整理成同一格式。计算在本机完成，无需配置密钥或调用外部服务。

## 快速复算

在仓库根目录运行以下命令，需要 Node.js 24。第一条命令生成 12 对模拟批次。第二条命令将汇总写入新文件。示例中的参数和声明仅用于演示。

```sh
node cli/impact.cjs --example > demo-pairs.csv
node cli/impact.cjs demo-pairs.csv --hourly 30 --fixed 20 --margin-pp 2 --independent --verified > demo-impact.json
```

模拟样本每组 1,200 个任务。辅助流程少用 189 分钟，API 费用少 5.622 美元，其他直接费用多 0.600 美元，直接费用合计少 5.022 美元。按时薪 30 美元折算节省时间价值 94.50 美元，再扣 20 美元一次性投入，情景净值为 79.522 美元。这些数字仅用于核验计算。JSON 中的 `synthetic` 为 true。

首次分析自己的数据时，建议先运行 `node cli/impact.cjs input.csv`。检查缺失提示和统计范围后再添加选项。成功时标准输出只有汇总 JSON。文件不合规时退出码为 1，标准错误给出检查提示。不要把输出重定向到输入文件。

## CSV 格式

UTF-8 编码，最多 5 MB 和 5,000 对批次。表头可调整顺序，每列恰好出现一次。下方两行仅为格式示例。

```csv
pair,arm,total,reviewed,correct,minutes,input_tokens,output_tokens,api_cost,other_cost,currency
demo-01,baseline,100,100,95,42,90000,15000,1.250000,0.20,USD
demo-01,assisted,100,55,96,26,62000,8200,0.820000,0.25,USD
```

| 列 | 要求 |
| --- | --- |
| pair | 匿名配对标识，1 至 80 个字符。每对共用一个标识。`demo-` 和 `synthetic-` 前缀为模拟数据保留。 |
| arm | 每对各有一行 `baseline` 和一行 `assisted`。 |
| total | 正整数，两行任务总量必须相同。导入前还应根据原始清单确认任务逐一对应。 |
| reviewed | 实际人工复核的不同任务数，不超过 total。 |
| correct | 按独立参考标准判对的任务数，分母为全部任务，含自动处理的任务。只有部分任务通过抽检时留空。 |
| minutes | 整批实际投入的人工分钟，最多三位小数。两组应包含相同范围的准备、复核和返工时间。 |
| input_tokens、output_tokens | 整批实际输入与输出 token 数，非负整数。 |
| api_cost | 账单归属于本批次的实际 API 费用，最多六位小数。不能仅凭 token 差推算实付费用。 |
| other_cost | 其他已发生的直接费用，最多六位小数。剔除已计入 API、工时价值或一次性投入的金额。 |
| currency | 每行填写同一三字母币种代码，不做汇率换算。 |

所有列名都要保留。除 pair、arm、total、currency 外，未知值可留空。仅在确认没有费用、用量或复核时填 0。每项数值在 0 到 10 亿之间，汇总还须满足安全整数精度。不可使用千位分隔符或科学计数。配对编号只在解析时使用，汇总不包含编号、文件路径或单批明细。不要上传客户身份、订单号、提示词、原始工单或密钥。

## 试验与可比性

- 分析前固定任务清单、验收标准、质量容许差和截止时间。两种流程应使用同一范围的数据和结果判定规则。以独立团队、时段或随机批次安排工作，尽量平衡顺序，防止第二种方法沿用第一种方法的判断。
- 记录所有尝试、失败重试、人工复核及后续返工。两组使用相同计费期间和税费口径。分别保留账单和计时凭据。软件仅核对结构和数值，无法认证支付凭据或确认两行背后使用了同一份任务清单。
- 仅在不同批次对之间可以视为独立时添加 `--independent`。每对内部允许相关性。若多个批次来自同一操作员、客户或共同事件，应评估重复影响，必要时先按独立单位合并。
- 仅在所有任务均对照统一的独立参考答案复核后添加 `--verified`。这两项均为使用者声明。样本不足或未声明时，不根据点估计得出质量达标结论。

## 如何读结果

`baseline` 与 `assisted` 分别统计两组总量。任一组某指标缺失时，该组该指标和对应差值留空，不会将未记录项计为零。配对总任务量只按一组计数。

- `delta` 中的费用、用时、复核量及 token 差均为常规减辅助，正数表示节省。正确数与正确率差为辅助减常规，正数表示质量改善。比例以小数返回。
- `delta.direct` 为同等任务量的 API 和其他直接费用差。缺少其中任一项则不计算完整差额。用量与费用分开记录。
- `--hourly` 指定每小时估值，`--fixed` 指定覆盖观测工作量的一次性预算，均与输入币种一致。时间价值等于节省分钟乘以时薪后除以 60。情景净值等于直接费用差加时间价值再减一次性预算。相关输入缺失则不输出对应情景值。节省的工时不一定会减少现金支出。结果不作年度外推。
- `ci` 对每对批次先求差，再按批次等权取均值，采用自由度为配对数减一的双侧 95% 配对 t 区间。临界值向上取整，大自由度向较小自由度的表格节点取值。区间反映每批平均差异，不能直接解释为总额区间。批次大小不等时，`ci.mean.accuracy` 可能与按任务数加权的 `delta.accuracy` 不同。未声明独立、缺失、少于两对或差值方差为零时不显示相应区间。
- `--margin-pp` 指定事先接受的质量下降幅度，单位为百分点，默认 2。质量判断针对每批等权的正确率差。只有至少 10 对、已声明独立且完成参考答案核验并存在区间时才判断。10 对为展示门槛，不能替代样本量设计。区间下限严格高于负容许差记为 `pass`，上限严格低于该值记为 `fail`，其余记为 `uncertain`。资料不足时为 `descriptive` 或 `missing`。
- 区间基于独立批次差值近似正态或均值近似正态的假设。大量离群值、共同冲击、选择性记录、反复调整门槛或遗漏失败任务都可能使结果偏离真实情况。费用下降且质量达到容许标准仍需结合执行约束判断。

## English

[Open Cost & quality](https://processlens.lee00c-05.workers.dev/#impact-cost) · [Validation guide](Impact.md#english)

Run `node cli/impact.cjs --example` to print a synthetic CSV. Pass the path of a UTF-8 CSV to `node cli/impact.cjs` for aggregate JSON. Maximum file size is 5 MB with up to 5,000 pairs. Keep all column names, use decimal points and omit thousands separators. One pair contains two rows of equal task count.

| Columns | Meaning |
|---|---|
| `pair`, `arm` | Anonymous batch ID and either `baseline` or `assisted`. Reserve `demo-` and `synthetic-` prefixes for exercises. |
| `total`, `reviewed`, `correct` | All tasks, distinct reviewed tasks and correct decisions out of all tasks. Leave correctness blank if you only inspected a sample. |
| `minutes` | Total labor including rework, to three decimal places. |
| `input_tokens`, `output_tokens` | Observed token totals including retries. |
| `api_cost`, `other_cost`, `currency` | Invoiced API amount and other direct variable charges, to six decimal places. Exclude labor and setup costs. Use one three-letter currency across all rows. |

Only `pair`, `arm`, `total` and `currency` require values. Enter zero for confirmed zero and leave unknown amounts blank. A missing value withholds the corresponding group total and difference. Positive resource differences mean lower usage with assistance. Positive accuracy differences favor assistance.

Choose `--margin-pp` before evaluating outcomes. Use `--independent` only for independent batch pairs and `--verified` only when both groups have fully checked reference labels. The quality decision requires both declarations, at least ten pairs and a nondegenerate paired interval. These declarations do not authenticate uploaded data.

Optional `--hourly` and `--fixed` values give a modeled amount in the same currency. Labor value can represent released capacity even if cash expenses stay constant. The report excludes original rows and pair IDs.
