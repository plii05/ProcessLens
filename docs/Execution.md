# 从工单干预到收益核算

[试跑 1,000 笔工单](https://processlens.lee00c-05.workers.dev/#execution) · [设计本机实验](https://processlens.lee00c-05.workers.dev/#trials) · [团队协作](https://processlens.lee00c-05.workers.dev/#team) · [English](#english)

**先核对执行，再估计收益。** 常规复核和实验中的额外干预分别计数。完成任务只记录执行情况，工单是否逾期需要另行核实。实际联系客户或操作业务系统须另行取得授权并由人员在外部完成，工作台不会发起联系。

## 试跑一次超时前主动联系

1. 打开[执行演练](https://processlens.lee00c-05.workers.dev/#execution)。1,000 笔同日模拟工单的风险都是 30%，复核阈值为 25%，当日常规复核名额为 50。A、B 各分到 500 笔，B 组每笔另建一项干预任务。**50 项常规复核与 500 项额外任务可以涉及同一笔工单**。
2. 在「逐笔对账」选择「处理与回填」，填写执行人并认领。重新打开，填写整笔处理成本和实际操作时间，选择「确认已执行」。再打开，核实结果、结果可见时间及实际损失。已核实按时可填 0 元损失。
3. 选择「模拟剩余执行与结果」，在「收益验证」核对已记录的支出和估计收益。手工录入会保留，模拟结果会随之变化。刷新演练页或选择「重新演练」即可重置。演练数据不进入本机跟踪批次或团队任务。

### 直接模拟的核对值

要复现下表，请重新演练后直接模拟，跳过手工录入。以下均为**合成数据**。模拟器预设了执行和逾期概率，金额不代表真实业务收益。[旧版只读示例](Intervention-study.md)采用另一组模拟输入。

| 核对项 | A 组 | B 组 |
|---|---:|---:|
| 原始分组 | 500 | 500 |
| 实际获得额外干预 | 22 笔交叉执行 | 452 笔，90.4% |
| 逾期 | 118 笔，23.6% | 56 笔，11.2% |
| 已记处理成本 | 1,653 元 | 5,195 元 |
| 已记逾期损失 | 23,125 元 | 10,720 元 |

B 组还有 27 笔执行失败、21 笔未执行，合计恰好 500 笔。按原分组计算，逾期率下降 12.4 个百分点，95% 置信区间为 7.74 至 17.03 个百分点。

## 真实批次的操作顺序

1. 在「行业预测」的「批量分派」导入匿名数据并确认跟踪。进入「预警复核」选择「设计干预实验」。每批 2 至 5,000 笔，在首次复核、干预和获知结果前锁定分组。请确保每笔代表独立个体，避免同一人多次入组。
2. 写明 B 组额外措施和负责人，预先设定基准率、最小检测降幅、随机种子和成本假设。核对每天可执行件数、每笔分钟数和扣除其他工作后可用的总人时。**每日产能**取件数上限与「总人时 × 60 ÷ 每笔分钟数」向下取整后的较小值。系统按开始日分别核对，预留量至少为当日入组数的一半向上取整，也须覆盖该日预计分入 B 的数量。若有缺口，先调整招募节奏或人手。
3. 确认后按原始风险分五档，在档内随机分组。禁止通过换种子、删批或恢复快照重抽。旧批次可在「干预执行」补建任务，保留已有分组和回填，不补造历史时间。需要团队执行时，先按下节共享全新任务。
4. 在「干预执行」查看待处理与已逾期任务。B 组可认领、转派、确认执行或记录失败和未执行原因。即便联系失败，也应填入实际发生成本。更正已结任务时先重开，原执行状态与费用会从当前值清除并保留历史。A 组也要填写实际执行情况和处理成本，包括交叉执行。
5. 核实工单结果与损失。时间按 UTC 展示。请区分执行时间、结果可见时间与系统记录时间。用「待补数据」查漏，再在「核对本次固定投入」填入实际数额。暂未结算留空，确认无投入填 0。各笔成本中不要重复计入固定投入。

### 由团队执行

在「团队协作」打开「干预任务」。在「共享本机任务」选择本机批次和操作类别，点击「核对并共享」，核实团队、数量与授权后确认。仅支持尚未认领、执行或登记费用的全新 B 组任务。本机保留原始编号与任务序号的对应关系，务必保留发起共享的工作区。

- 建队列时传递随机队列标识、干预类别和按任务序号排列的截止时间。执行时记录状态、版本、成员标识、受控原因码、时间和费用。任务共享不传原始业务编号、输入特征、结果、损失或自由文本备注。请在获授权的业务系统中核对实际对象。
- 管理员和编辑可操作任务，复核人与查看者只读。点击「进入队列」，选择「处理」和「认领此任务」。两人同时认领同一任务，只有一人成功。管理员或当前负责人可转派给有效的管理员或编辑。由当前负责人结单。断线后选择「重试同一请求」可避免重复写入。出现版本冲突先刷新核对，避免重复执行实际操作。
- 关联后，B 组执行与费用在团队端维护。通过「我的待办」和「超时未结」检查进度。发起人刷新队列，点击「取回执行进度与成本」并确认，再点击「回到本机实验」。取回仅应用已加载的更新。核对 A 组、两组结果和损失后重新查看收益。每个团队最多 50 批，每批最多 2,500 项任务，每项最多 100 次编辑，最后一次留给结单。
- 团队任务单独保存于 SQLite，无需 R2。**恢复团队实验快照不会回滚任务**。如需查证某次操作，请核对团队任务历史。详见[团队操作手册](Team.md)。

### 批量回填与导出

在「分组与回填」下载清单，按原表头保存 UTF-8 CSV，导入预览后确认。每次最多 5,000 行、2 MB。

| 字段 | 填法 |
|---|---|
| `trial_id`、`id`、`arm` | 沿用实验、匿名编号和原分组，每个编号一行 |
| `received` | 实际接受额外干预填 1，未接受填 0，未知留空 |
| `cost` | 每笔变动处理成本，包含常规处理和额外干预 |
| `outcome` | 逾期填 `late`，按时填 `ontime` |
| `damage` | 与结果对应的实际逾期损失，按时填 0。金额均以元为单位，非负，最多两位小数 |

单元格留空通常保留旧值。更正结果时若清空损失格，旧损失会失效。在「预警复核」更正结果也会清除旧损失。关联团队后，B 组的 `received` 和 `cost` 请留空，从团队同步。清单无法补录执行时间、结果可见时间或失败原因。逐笔记录请查看「执行明细 CSV」与「操作记录 CSV」，文件含编号与人员信息，需受控保存。汇总 JSON 中的 `trialFinances` 表示本次收支，`evaluation.economics` 表示推广估算。

## 如何读收益

按最初分组分析（ITT），保留所有交叉、失败和跳过的记录。估计的是**分派额外干预这一策略的效果**。计算时以原分入 B 的笔数为准，不能只挑实际执行成功的记录。

| 口径 | 计算方法 | 直接模拟 |
|---|---|---:|
| 全批处理支出 | A、B 处理成本合计 + 本次实际固定投入 | 6,848 + 500 = 7,348 元 |
| 全批逾期损失 | 两组已确认的逾期损失合计 | 33,845 元 |
| 估计减少损失 | （A 组平均损失 − B 组平均损失）× B 组笔数 | 12,405 元 |
| 新增投入 | （B 组平均处理成本 − A 组平均处理成本）× B 组笔数 + 本次实际固定投入 | 3,542 + 500 = 4,042 元 |
| 本次净收益估计 | 估计减少损失 − 新增投入 | **8,363 元** |
| ROI | 本次净收益估计 ÷ 新增投入，仅在新增投入为正时显示 | 206.9% |

前两项是批次记录合计。净收益依赖对照组推算的反事实，不能当作账面利润。先将每笔处理成本和损失相加，再对两组均值差使用 Welch 方法估计 95% 区间，按 B 组笔数换算并扣除一次固定投入。本例区间为 **3,618.05 至 13,107.95 元**。该区间假设个体独立、固定投入已知。区间包含零时收益方向仍不确定。基线失衡、样本不足或无法计算区间时，只作探索。

分组校验异常、B 组任务未结、执行状态不一致或执行情况、结果、金额缺失时，暂停本次净收益核算。可先看已填金额与缺失计数，不能将缺失当作零。结果未齐时，「效果评估」显示最好与最坏情形的范围。避免根据中途结果提前结束实验。

「推广成本与净收益」另行比较同规模全部采用 B 与全部采用 A 的差额，按全部 1,000 笔和推广预算计算。本例按回填损失估计为 **17,226 元**。它与 500 笔 B 组的本次收益回答不同问题，两者不能相加。

## 收益验证与财务对账

[模拟对账](https://processlens.lee00c-05.workers.dev/#benefits)中，A、B 各 500 笔。只看损失与处理费时估计净增 6,947 元。核对两组新增销售贡献后再加 2,300 元，得到 9,247 元。另有本金回款增量 3,000 元，仅作现金流展示。所有数字均为演示。

1. 打开本机实验的「收益验证」，确认执行记录、两组费用、实际逾期损失和本次固定支出。涉及团队时先取回最新记录。确认后若本机依据发生变化，需重新核对。
2. 在同一时间窗按组填入销售、销售成本、本金回款、退款、其他冲销和独立账单上的净销售额。退款、冲销以正数填，不能与已计入损失的金额重叠。未知留空，确认无费用再填零。允许保存草稿。
3. 两组账单差额均应为零。核实退款及冲销完结后勾选确认，再保存复算。表内平衡不能替代财务凭证。结算记录随本机工作区保存，不随团队任务发送。导出的报告包含分组金额，请按需分享。

销售贡献为销售收入减销售成本、退款和冲销。按原分派量将对照组放大至 B 组规模。调整后净收益为减少的损失加销售贡献变化，再扣处理费差额和一次固定费用。保本量按单笔贡献稳定且固定投入不变估算。敏感性滑块不会改写已保存的收益和建议。

净收益条件区间固定补充结算额，只传播逐笔成本与损失的 Welch 不确定性。ROI 还固定新增投入，分母不为正时留空。若无法确定收入波动、固定费用或项目间相关性，请结合原始财务流水继续评估。

数据缺失时先核对。试验质量达标且逾期率确有改善、B 组实际接受率更高、两种净收益区间均为正时才建议小范围扩大。若逾期率显著恶化，或两种净收益区间均为负，建议暂停。其余情况继续观察。模拟数据不会触发真实推广。

## English

[Reconciliation demo](https://processlens.lee00c-05.workers.dev/#benefits) uses fictional transactions. In Economics, enter arm-level sales, cost of sales, principal collections, refunds, other reversals and independent statement net sales for the same window. Do not count the same item in multiple lines. Net sales must match sales minus refunds and reversals. Save incomplete entries as drafts. Confirm after inspecting both statements. Local records stay off shared task boards. Exported JSON includes settlement totals.

The assigned-volume calculation adds the change in contribution to avoided loss and subtracts additional operating and fixed spend once. Principal collections stay separate. Intervals hold supplementary totals fixed and ROI also conditions on positive observed spend. Scenarios change neither settlement nor advice. Scaling requires higher uptake, improved service and positive intervals in both scopes. Harm or a negative return under both scopes suggests pausing. Simulations cannot authorize rollout.

[Rehearse 1,000 tickets](https://processlens.lee00c-05.workers.dev/#execution) · [Design a local trial](https://processlens.lee00c-05.workers.dev/#trials) · [Team workspace](https://processlens.lee00c-05.workers.dev/#team)

**Reconcile delivery before estimating benefit.** A completed action records exposure. Verify the business outcome separately. Staff must obtain authorization and perform actual outreach or other business operations outside ProcessLens. The workbench never contacts customers.

### Rehearse contact before a deadline

1. The rehearsal starts with 1,000 synthetic tickets on one day, each at 30% risk. The 25% threshold and daily review cap produce 50 standard reviews. Randomization assigns 500 tickets to each arm and creates 500 additional tasks for B. A ticket can appear in both queues.
2. Under **Case reconciliation**, open **Manage**, enter an assignee and claim a task. Reopen it, enter the full processing cost and action time, and select **Delivered**. Open it again to record the verified outcome, the time it became known and any loss. Use zero for a verified on-time outcome.
3. Select **Simulate remaining cases**, then check **Economics**. Manual entries persist during the rehearsal and can change the totals. Refresh the rehearsal page or select **Reset rehearsal** to start over. Practice cases stay outside tracked batches and team queues.

To reproduce the table, simulate immediately after reset with no manual entries. All values are synthetic. The simulator specifies delivery and late probabilities. The [read-only trial](Intervention-study.md#english) uses a different simulation.

| Check | A | B |
|---|---:|---:|
| Assigned | 500 | 500 |
| Received the action | 22 crossovers | 452 (90.4%) |
| Late | 118 (23.6%) | 56 (11.2%) |
| Processing cost | ¥1,653 | ¥5,195 |
| Recorded losses | ¥23,125 | ¥10,720 |

B also has 27 failed attempts and 21 skipped tasks. All 500 are accounted for. The original-arm reduction in late rate is 12.4 percentage points, with a 95% interval of 7.74 to 17.03 points.

### Run a tracked trial

1. Import anonymous cases under **Industry risk**, confirm tracking, then open **Design trial** in **Risk reviews**. Use 2–5,000 independent cases before review, exposure or outcome collection. Avoid enrolling one person multiple times.
2. Specify the action, lead, baseline late rate, minimum detectable reduction, seed and cost assumptions. Daily capacity is the smaller of the case limit and available labor minutes divided by minutes per case, rounded down. Deduct competing work first. Each start date must cover at least half of its cases rounded up and the projected B count. Resolve any gap through staffing or enrollment before allocation.
3. Lock allocation within five raw-risk bands. Keep original assignments across retries, copies and restores. Existing trials can create tasks without changing prior assignments or inventing timestamps. Share fresh B tasks before working them locally if a team will handle execution.
4. In **Execution**, review open and overdue tasks. Claim, transfer or close tasks. Document failed and skipped actions, including any expense. Reopening clears current exposure and cost while retaining history. Log exposure and costs in A as well, including crossovers.
5. Record outcomes and losses. Distinguish action time, outcome availability and entry time. Times display in UTC. Check **Missing data** and **Check trial fixed cost**. Leave unsettled amounts blank. Confirm zero explicitly. Exclude the one-time charge from individual case expenses.

### Team execution

Open the intervention tasks in **Team workspace**. Under **Share local tasks**, select a batch and action category. Choose **Review and share**, verify the team, count and authorization, then confirm. Share only untouched B tasks before claims or cost entries. Keep the originating workspace, which maps task numbers to source IDs.

- Queue creation sends a random board ID, action category and ordered deadlines. Execution records include task status, revision, member IDs, controlled reason codes, timestamps and costs. The workflow excludes source case IDs, features, outcomes, losses and free-text notes. Resolve the actual business case through an authorized external system.
- Owners and editors can act. Reviewers and viewers have read access. Open the queue, select **Manage** and **Claim task**. Only one competing claim can succeed. An owner or the current assignee can transfer a task to an active owner or editor. The assignee closes it. After a disconnect, **Retry same request** avoids duplicate writes. On conflict, refresh and verify the state before performing any work again.
- Correct linked B exposure and cost on the team board. Check **My tasks** and **Overdue**. As the originator, refresh the queue, choose **Pull progress and costs** and confirm, then select **Local trial**. The pull applies only loaded updates. Reconcile A and both arms’ outcomes and losses locally. Each team supports 50 boards, each board up to 2,500 tasks, each task up to 100 edits. The final edit is reserved for closure.
- A separate SQLite ledger preserves tasks through team experiment restores. No R2 configuration is needed. Consult the task history to verify past actions. See the [team guide](Team.md#english).

### CSV and reports

Download the original UTF-8 template in **Allocation and outcomes**. Preview and confirm each import of up to 5,000 rows and 2 MB. Preserve `trial_id`, `id` and `arm`, using one row per case. Record actual exposure as `received` (1 or 0), total variable processing expense as `cost`, `outcome` as `late` or `ontime`, and actual late loss as `damage` (zero for on-time cases). Use nonnegative yuan amounts with at most two decimals.

Blanks normally preserve prior entries. When changing an outcome, clearing the loss cell invalidates the previous amount. Correcting an outcome in **Risk reviews** also clears its loss. Leave B exposure and cost blank for linked tasks and pull them from the board. This CSV does not supply action time, outcome availability or a failure reason. Restrict access to **Task CSV** and **History CSV**, which may contain case and staff identifiers. The JSON report separates `trialFinances` from the rollout scenario in `evaluation.economics`.

### Interpret the ledger

Intention-to-treat (ITT) retains all original assignments, including crossovers, failures and skips. This estimates the policy effect of assigning extra work. Use the original number assigned to B, even if fewer received it.

| Metric | Calculation | Default rehearsal |
|---|---|---:|
| Trial spend | Processing expenses in A and B plus the actual trial fixed charge | ¥7,348 |
| Trial late losses | Sum of confirmed losses in both arms | ¥33,845 |
| Estimated loss avoided | (A mean loss − B mean loss) × B size | ¥12,405 |
| Incremental spend | (B mean expense − A mean expense) × B size + actual fixed charge | ¥3,542 + ¥500 = ¥4,042 |
| Estimated trial net | Estimated loss avoided − incremental spend | **¥8,363** |
| ROI | Estimated trial net divided by positive incremental spend | 206.9% |

The first two amounts are ledger totals. Net benefit is a counterfactual estimate based on the control arm. Add loss and expense per case, form a Welch interval for the difference in means, scale by B size and deduct the fixed charge once. The rehearsal gives a **95% interval of ¥3,618.05 to ¥13,107.95** under independent cases and known fixed cost. An interval containing zero leaves the direction uncertain. Treat poor balance, small samples or missing intervals as exploratory.

Allocation errors, unfinished tasks, conflicting exposure records and missing outcomes, exposure or amounts pause trial net estimation. Check partial totals and missing counts. Unknowns remain unknown. **Effect** shows best and worst bounds for incomplete outcomes. Avoid stopping early based on interim results.

Rollout compares all B with all A at full volume using a separate budget. The recorded-loss scenario projects **¥17,226 for 1,000 cases**. Keep that projection separate from the trial estimate for 500 assigned B cases.

[Execution logic](../web/intervention.js) · [Estimation](../web/benefits.js) · [Ledger tests](../tests/check-benefits.cjs) · [Team tests](../tests/check-dispatch.mjs) · [Chrome rehearsal](../tests/check-execution-browser.cjs)
