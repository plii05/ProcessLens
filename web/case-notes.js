// Each note describes the original comparison. Decisions suggest follow-up work.
const CaseNotes={
 retail:{
  sector:['零售','Retail'],
  question:['促销邮件能多卖多少？','How much do promotional emails add to sales?'],
  finding:['合并两类邮件后，购买率比不发邮件高 0.495 个百分点，两周销售额估计增加 25,480 美元。','Across both offers, the purchase rate was 0.495 percentage points higher than with no email. Estimated extra sales were $25,480 over two weeks.'],
  decision:['分开比较两类邮件，按实际毛利率测算每封邮件的费用上限。','Compare the two offers separately and use actual margins to set a cost ceiling per email.'],
  caution:['缺少毛利率、退款和发送费用，暂时无法确认利润。','Margins, refunds and delivery costs are unknown, so profit remains uncertain.']
 },
 nhs:{
  sector:['医疗服务','Healthcare'],
  question:['写明爽约成本能减少爽约吗？','Does stating the cost of a missed visit reduce no-shows?'],
  finding:['相比原短信，写明爽约成本的短信每千次预约约少 26 次爽约。','The cost reminder had about 26 fewer no-shows per 1,000 bookings than the standard text.'],
  decision:['小范围试用新文案，同时跟踪实际接诊量和取消后补约量。','Pilot the new text and track completed visits and rebooked slots.'],
  caution:['这里只比较原试验的两种文案，同一患者可能有多次预约。','This comparison covers two of four messages and may include repeat patients.']
 },
 dk:{
  sector:['医疗服务','Healthcare'],
  question:['爽约罚款能覆盖管理成本吗？','Do no-show fines cover administrative costs?'],
  finding:['实收罚款仅覆盖估算行政成本的 26.2%，缺口为 18,980 丹麦克朗。','Fines collected covered 26.2% of estimated administrative costs, leaving a DKK 18,980 shortfall.'],
  decision:['暂缓扩大罚款范围，先核对后续回款和追加追缴费用。','Hold off on expanding fines until later receipts and collection costs are known.'],
  caution:['统计截至结清或移交追缴时，未计入后续回款。','Receipts were tracked only until payment or referral for collection.']
 },
 falk:{
  sector:['公益募捐','Fundraising'],
  question:['募捐信附赠明信片划算吗？','Do gift postcards pay for themselves?'],
  finding:['合并两种赠卡方案，与不附卡相比，扣除制卡费后估计多筹得 16,183 瑞郎。','Compared with no gift, the two postcard offers together raised an estimated CHF 16,183 more after card costs.'],
  decision:['分别记录赠一张和四张卡的成本，再决定下轮寄哪种。','Track costs for the one-card and four-card offers separately before choosing the next mailing.'],
  caution:['金额剔除了 39 笔超过 500 瑞郎的捐款，估计值随筛选门槛变化。','The estimate excludes 39 gifts above CHF 500 and varies with that cutoff.']
 },
 match:{
  sector:['公益募捐','Fundraising'],
  question:['承诺配捐能提高每封信的筹款额吗？','Does a matching offer raise more per letter?'],
  finding:['相比普通募捐信，配捐信的捐赠率高 0.418 个百分点，每封信的个人捐款估计多 0.154 美元。','Compared with a standard letter, a match raised the donation rate by 0.418 percentage points. Donors gave an estimated $0.154 more per letter.'],
  decision:['下轮以每封信的净筹款额为主指标，单列配捐资金与执行成本。','Track net proceeds per letter next time and record matching funds and operating costs separately.'],
  caution:['每封信的捐款增量区间包含零，尚不能确认金额上升。','The interval for extra donations per letter includes zero, so the increase is uncertain.']
 },
 geneva:{
  sector:['医疗服务','Healthcare'],
  question:['分步提醒能减少爽约吗？','Do reminders in stages reduce no-shows?'],
  finding:['与不提醒相比，分步提醒后的爽约率可能高 1.82 个百分点，也可能低 12.28 个百分点。','Compared with no reminder, the no-show rate could be 1.82 percentage points higher or 12.28 points lower.'],
  decision:['先补齐 150 条缺失的预约结果，再评估提醒效果和收益。','Recover the 150 missing outcomes before assessing the effect and financial return.'],
  caution:['研究方估算的 1,846 欧元净增收益仍待验证。','The authors’ estimated net gain of €1,846 remains unverified.']
 },
 hmcts:{
  sector:['公共服务','Public services'],
  question:['催缴短信能多收回多少钱？','How much more do payment reminders collect?'],
  finding:['合并四种短信后，七天内人均回款比不发短信多约 6.48 英镑。','Across four text variants, seven-day receipts were about £6.48 higher per person than with no text.'],
  decision:['延长观察期，核对短信带来的是新增回款还是提前到账。','Extend follow-up to see whether texts increase total receipts or simply speed up payments.'],
  caution:['缺少长期回款和完整催缴成本，无法确认净收益。','Long-term receipts and full collection costs are unknown, leaving net returns uncertain.']
 },
 stores:{
  sector:['零售','Retail'],
  question:['团队奖金能覆盖全部投入吗？','Did store bonuses pay for themselves?'],
  finding:['97 家门店三个月估计净增 45,697 欧元，按列明投入计算回报率约 52%。','Over three months the 97 stores gained an estimated €45,697 net, about 52% on included costs.'],
  decision:['逐店核对奖金与增加值，在扩大范围前复验约 2% 的销售增长门槛。','Verify bonuses and value added by store. Retest the roughly 2% sales lift needed to break even.'],
  caution:['增加值占比取历史值。销售效应的不确定性足以使净收益转负。','The value-added share is historical. Uncertainty in sales lift allows for a net loss.']
 },
 gift:{
  sector:['公益募捐','Fundraising'],
  question:['给未捐赠过的人寄礼物划算吗？','Should first-time prospects receive a gift?'],
  finding:['每封多筹 0.19 欧元，附礼每封多花 1.16 欧元。首年每封净减 0.97 欧元。','Each letter raised €0.19 more but cost €1.16 extra, a first-year loss of €0.97 per letter.'],
  decision:['暂停向未捐赠人群普发，单独评估老捐赠者。','Pause blanket mailings to new prospects. Assess previous donors separately.'],
  caution:['老捐赠者的收益区间跨零。两类人群送礼比例不同，不能混算。','The interval spans zero for previous donors. The two groups had different assignment rates.']
 },
 lottery:{
  sector:['公益募捐','Fundraising'],
  question:['捐赠率提高能抵消奖品费用吗？','Did higher participation pay for the prizes?'],
  finding:['按全部走访户数，单奖组捐赠率高 7.61 个百分点，扣奖品后估计少 679 美元。','Across all visits the single prize raised participation by 7.61 percentage points but left about $679 less after the prize.'],
  decision:['先按走访量设奖品预算，再核算人力与培训。','Set a prize budget for the planned visits, then include staff and training.'],
  caution:['按募捐员分组，走访户并非独立样本。此处只扣奖品面值。','Solicitors were randomized. Visits are clustered and only prize face values were deducted.']
 },
 westpac:{
  sector:['金融服务','Banking'],
  question:['信用卡还款提醒值得持续发送吗？','Should repayment reminders continue?'],
  finding:['首月调整后人均多还 75 澳元。短信组比本渠道对照多还 134 澳元，邮件效果不明确。','Adjusted payments rose A$75 per person in month one. SMS added A$134 against its own control. Email was inconclusive.'],
  decision:['追踪长期坏账、利息与发送费用，再决定是否扩大短信覆盖。','Track defaults, interest and delivery costs before expanding SMS.'],
  caution:['客户还本不等于银行利润。不同渠道客户构成不同。','Principal repayments are cash collections. Profit is unknown and channel populations differ.']
 },
 water:{
  sector:['公共服务','Public services'],
  question:['换一种催缴信能多收回多少钱？','How much did revised water bills recover?'],
  finding:['强调行动后果的信件每户多收约 2.82 英镑，按该组户数估计多收 33,573 英镑。','The consequence-focused letter collected £2.82 more per household, about £33,573 at the observed volume.'],
  decision:['按账龄追踪长期回款，再核对新增成本。','Track long-run receipts by arrears age and verify incremental costs.'],
  caution:['样本经分组修正，入组日期不同。这里是未调整均差，可能仅提前收款。','Assignment issues were corrected and entry dates varied. The raw difference may reflect faster payment.']
 },
 guatemala:{
  sector:['公共服务','Public services'],
  question:['催缴信的增收估计能对上账吗？','Can the revenue estimate be reconciled?'],
  finding:['30,990 封信送达 21,781 封。按分组估算与论文总额相差 901.98 美元。','Of 30,990 letters, 21,781 arrived. The estimates by arm differ from the reported total by $901.98.'],
  decision:['保留未送达对象，核实哪些分组和模型进入了总额。','Keep unsuccessful deliveries in the denominator. Verify which arms and models entered the total.'],
  caution:['论文提供调整边际效应。差异超出舍入范围，暂不确认净额。','Adjusted marginal effects are reported. The gap exceeds rounding and net receipts remain unreconciled.']
 },
 rondeau:{
  sector:['公益募捐','Fundraising'],
  question:['目标未达成还能确认捐款收入吗？','Can donations be recognized below the target?'],
  finding:['挑战款组已知捐款多 245 加元。各组都未达标，约定需退还个人捐款。','The challenge arm raised C$245 more before refunds. All groups missed their targets, triggering the donor refund terms.'],
  decision:['逐笔核实退款与冲销，核清前暂缓确认收入。','Reconcile refunds and reversals before recognizing receipts.'],
  caution:['没有退款流水，6 封退信保留缺失。','Refund records are unavailable. The 6 returned letters retain missing outcomes.']
 },
 book:{
  sector:['零售','Retail'],
  question:['店内香氛能带动销售吗？','Does a chocolate scent lift store sales?'],
  finding:['30 条公开记录中日均多卖 36.61 加元，置换检验未显示明确提升。','Across 30 released days, daily sales were C$36.61 higher. The permutation test was inconclusive.'],
  decision:['核对缺少的日期，延长试验并记录毛利和香氛费用。','Check dates, extend follow-up and record margins and scent costs.'],
  caution:['论文记载 31 天，数据包只有 30 天。结论限于公开记录。','The paper reports 31 days but only 30 appear in the file. Results cover the released days.']
 }
}
if(typeof module!=='undefined')module.exports=CaseNotes
