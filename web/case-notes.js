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
 }
}
if(typeof module!=='undefined')module.exports=CaseNotes
