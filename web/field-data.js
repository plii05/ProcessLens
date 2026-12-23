// Public experiments, aggregate arms only. Weights describe the design, never
// realized sizes. Unknown values stay null. Notes refer to the cited contrast,
// including the pooled mix where multiple versions were sent.
const FieldData=(()=>{
 const arm=(id,n,events,weight,revenue=null,cost=null,missing=0)=>
  ({id,n,events,missing,weight,revenue,cost,cogs:null,loss:null,fixed:null})
 const design=(currency,direction,...arms)=>({currency,direction,arms,control:'A',randomized:true})
 const item=(zh,en,value,other=value)=>({label:[zh,en],value:[value,other]})
 // HMCTS publishes means rounded to pence, not raw totals. Retain exactly
 // those means when calculating differences and the pooled weighted mean.
 const receipts=(id,n,pence)=>arm(id,n,null,1,n*pence/100)
 return [
  {
   id:'retail',name:['零售邮件','Retail email'],metric:['购买率','Purchase rate'],
   action:['发送男装或女装促销邮件，跟踪两周内的购买与消费。','Track purchases and spending for two weeks after sending either product email.'],
   source:'Hillstrom (2008) · MineThatData',url:'https://blog.minethatdata.com/2008/03/minethatdata-e-mail-analytics-and-data.html',
   basis:['从 64,000 条客户记录汇总，未购买者计入人均消费。','Aggregated from 64,000 customers. Spend includes nonbuyers.'],
   labels:{A:['不发邮件','No email'],B:['男装邮件','Menswear'],C:['女装邮件','Womenswear']},
   design:design('USD','higher',arm('A',21306,122,1,13908.33),arm('B',21307,267,1,30311.69),arm('C',21387,189,1,23038.11)),
   pool:['B','C'],
   note:['两类邮件合并后，购买率提高 0.495 个百分点。服饰类别指邮件内容，与客户性别无关。','Pooling both emails gives a 0.495 pp purchase lift. Categories describe the offer, not the recipient.'],
   moneyTitle:['两类邮件合并后的增量销售额','Sales lift across both emails'],
   highlights:[item('人均增量','Lift per customer','+$0.597'),item('人均增量 95% 区间','95% interval per customer','$0.376 – $0.816'),item('估计增量销售额','Estimated sales lift','+$25,479.61')],
   moneyNote:['按 42,694 名邮件组客户估算。人均金额区间来自组内 50,000 次重抽样。缺少毛利率、退款和发送成本，无法确认利润。','Estimate for 42,694 assigned customers. The interval uses 50,000 within-arm bootstrap draws. Margin, returns and email costs are unknown.']
  },
  {
   id:'nhs',name:['英国预约短信','UK appointment texts'],metric:['爽约率','No-show rate'],
   action:['两组均提前五天发送短信，干预文案写明爽约造成的具体损失。','Both arms received a text five days ahead. One version specified the cost of a missed appointment.'],
   source:'Hallsworth et al. (2015) · Trial 1, Table 2',url:'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0137306',
   basis:['按论文汇总数，选取首次试验四组中的两组，共 5,011 次预约。','Published counts for two of the four arms in trial one, covering 5,011 appointments.'],
   labels:{A:['原文案','Standard text'],B:['注明爽约成本','Specific cost']},
   design:design('GBP','lower',arm('A',2566,284,null),arm('B',2445,206,null)),
   note:['分配单位是预约，同一人可能多次预约。区间按独立记录近似，未校正原研究其他文案的比较。','Randomization was by appointment. Intervals assume independence and do not adjust for repeat patients or omitted trial arms.'],
   moneyTitle:['爽约减少能释放多少名额？','How much capacity could this free?'],
   highlights:[item('每千次预约少爽约','Fewer misses per 1,000','约 26 次','About 26'),item('95% 区间','95% interval','约 10–43 次','About 10–43')],
   moneyNote:['两种文案均在一条短信的长度内，发送费用不变。研究未披露新增收入，须核实空出的名额能否再利用。','Both versions cost the same to send. Revenue depends on how many slots can be reused and was not reported.']
  },
  {
   id:'dk',name:['丹麦预约罚款','Danish no-show fines'],metric:['爽约率','No-show rate'],
   action:['预约信提前告知无故缺席将罚款 250 丹麦克朗。','Appointment letters announced a DKK 250 fine for missing a visit without notice.'],
   source:'Blæhr et al. (2018) · Tables 2–5',url:'https://bmjopen.bmj.com/content/8/4/e019969',
   basis:['论文汇总的 6,746 次随机预约，分母包括后来取消的预约。','Published counts for all 6,746 randomized appointments, including later cancellations.'],
   labels:{A:['不罚款','No fine'],B:['预告罚款','Fine notice']},
   design:design('DKK','lower',arm('A',3413,131,1,0,0),arm('B',3333,130,1,27*250,19916+1348+4466)),
   note:['未见爽约率下降。若只统计未取消的预约，两组爽约率分别为 4.86% 和 4.95%。','No clear reduction. Among uncancelled appointments, no-show rates were 4.86% and 4.95%.'],
   moneyTitle:['截至结清或移交时的罚款收支','Fine receipts and expenses at settlement or referral'],
   highlights:[item('已收罚款','Paid fines','DKK 6,750'),item('估算行政成本','Admin cost','DKK 25,730'),item('实收减行政成本','Balance','−DKK 18,980')],
   moneyNote:['130 笔罚款已缴 27 笔，覆盖行政成本的 26.2%，后续追缴未知。另按产能损失与行政成本核算，每次预约多耗 9.52 克朗（95% 区间 −3.41 至 22.44）。两项口径分开解读。','27 of 130 fines covered 26.2% of administrative cost. Later collections are unknown. Separately, administration plus lost capacity cost DKK 9.52 more per appointment (95% CI −3.41 to 22.44). Do not add the two measures.']
  },
  {
   id:'falk',name:['瑞士赠卡募捐','Swiss postcard appeal'],metric:['捐赠率','Donation rate'],
   action:['向潜在捐赠者寄信，比较不附卡、附一张和附四张明信片。','Compare fundraising letters with no gift, one postcard or four postcards.'],
   source:'Falk (2007) · Tables I & III, notes 5–6',url:'https://onlinelibrary.wiley.com/doi/10.1111/j.1468-0262.2007.00800.x',
   basis:['论文汇总的 9,846 封信。捐赠率保留所有人，金额按原研究剔除 39 笔超过 500 瑞郎的捐款。','Published totals for 9,846 letters. Response rates retain everyone. Amounts exclude 39 gifts above CHF 500 as in the paper.'],
   labels:{A:['不附卡','No card'],B:['附一张卡','One card'],C:['附四张卡','Four cards']},
   design:design('CHF','higher',arm('A',3262,397,1,24673),arm('B',3237,465,1,27106),arm('C',3347,691,1,40877)),
   pool:['B','C'],
   note:['合并两个赠卡组后，捐赠率提高 5.39 个百分点。两个版本的制卡费用未单独披露。','Pooling the two gift arms yields a 5.39 pp response lift. Separate production costs for each version are unavailable.'],
   moneyTitle:['按本次两种赠卡方案的投放比例估算','Estimate for the actual mix of postcard offers'],
   highlights:[item('估计净增筹款','Net lift estimate','+CHF 16,183'),item('更换门槛后的估计','Cutoff sensitivity','CHF 12,705–17,219'),item('计入下轮后累计净增','Including next mailing','+CHF 14,150')],
   moneyNote:['按无卡组均值估算全部不送卡时的捐款，从实际筛选后总额中减去该估计和约 2,000 瑞郎受资助的制卡费。门槛改为 300、400、1,000 瑞郎可检验敏感性，金额方差未公布，无法估计净额置信区间。','Subtract expected donations without cards and about CHF 2,000 in sponsored card costs from the filtered total. Alternative cutoffs of CHF 300, 400 and 1,000 test sensitivity. No variance was published for a net benefit interval.']
  },
  {
   id:'match',name:['美国配捐信','US matching gifts'],metric:['捐赠率','Donation rate'],
   action:['两组都收到募捐信，干预组另获配捐承诺。','Both groups received a fundraising letter. One group also received a matching offer.'],
   source:'Karlan & List (2007) · Table 2A',url:'https://doi.org/10.1257/aer.97.5.1774',
   basis:['从 50,083 条记录汇总，各种配捐方案合并为一组，只统计捐赠者本人支付的金额。','Aggregated from 50,083 records. All matching offers are pooled. Amounts exclude the matching funds.'],
   labels:{A:['普通募捐信','Standard letter'],B:['有配捐承诺','Match offered']},
   design:design('USD','higher',arm('A',16687,298,1,13571),arm('B',33396,736,2,32289.70)),
   note:['计划按普通信与配捐信 1∶2 分组。捐赠率提高 0.418 个百分点，单封筹款增幅仍不确定。','The planned split was 1:2. Response rose by 0.418 pp, while the amount raised per letter remains uncertain.'],
   moneyTitle:['更多人捐款，单封筹款额是否提高？','Did more donors translate to higher proceeds per letter?'],
   highlights:[item('每封增量','Lift per letter','+$0.154'),item('每封增量 95% 区间','95% interval per letter','−$0.004 – $0.311')],
   moneyNote:['组内 50,000 次重抽样得到的区间包含零。研究未给出完整增量成本，无法确认净收益。','The interval from 50,000 within-arm bootstrap draws spans zero. Incremental costs are incomplete, so net benefit is unknown.']
  },
  {
   id:'geneva',name:['日内瓦分步提醒','Geneva reminders'],metric:['爽约率','No-show rate'],
   action:['预约前 48 小时先打电话，未联系上再按条件发短信或信件。','Call 48 hours ahead, then try a text or letter if needed.'],
   source:'Junod Perron et al. (2010) · Fig. 1, Tables 2 & 4',url:'https://link.springer.com/article/10.1186/1471-2296-11-79',
   basis:['论文汇总 2,123 次预约。对照组缺失 93 条结果，提醒组缺失 57 条。','Published summary of 2,123 bookings. Outcomes are missing for 93 controls and 57 assigned reminders.'],
   labels:{A:['不提醒','No reminder'],B:['分步提醒','Sequential reminders']},
   design:design('EUR','lower',arm('A',1071,122,null,null,0,93),arm('B',1052,82,null,null,61+8+157+2340,57)),
   note:['保留全部 150 条未知结果。将缺失结果分别按最好和最坏情况处理，爽约率降幅范围跨越零。','Keep all 150 unknown outcomes. Under best and worst completions, the possible reduction spans zero.'],
   moneyTitle:['研究方公布的三个月估算','Authors’ three-month estimate'],
   highlights:[item('新增接诊估值','Value of added visits','€4,412'),item('提醒成本','Reminder cost','€2,566'),item('作者估算净增','Authors’ estimate','+€1,846')],
   moneyNote:['研究方按新增 55 次接诊估值，缺少部分预约的实际结果。工作台暂停计算净收益与 ROI。','The authors valued 55 additional visits. With incomplete booking outcomes, the workbench withholds net benefit and ROI.']
  },
  {
   id:'hmcts',name:['英国逾期催缴','UK fine collection'],metric:['七天人均回款','Seven-day receipts per person'],
   action:['比较不发短信与四种催缴文案，按最初分组统计七天内回款。','Compare four text reminders with no message using seven-day receipts by original assignment.'],
   source:'Haynes et al. (2013) · Phase 1, Table 2',url:'https://www.povertyactionlab.org/sites/default/files/research-paper/694%20Collection%20of%20Delinquent%20Fines%20May2013.pdf',
   basis:['第一阶段共 1,817 人。各组金额总计按原文四舍五入的人均值乘人数近似计算。','Phase one enrolled 1,817 people. Arm totals are approximations from published rounded means multiplied by group sizes.'],
   labels:{A:['不发短信','No text'],B:['普通短信','Standard'],C:['注明金额','Amount'],D:['注明姓名','Name'],E:['姓名和金额','Name and amount']},
   design:design('GBP','money',receipts('A',366,446),receipts('B',361,862),receipts('C',364,1053),receipts('D',362,1287),receipts('E',364,1174)),
   pool:['B','C','D','E'],
   note:['本例仅比较金额，不能从人均回款推算付款人数。保留所有被分配者，包括未收到短信的人。','Mean receipts cannot identify how many paid. Keep all assigned subjects, including those whose texts were not delivered.'],
   moneyTitle:['合并四种文案后的七天回款','Seven-day receipts across all four text variants'],
   highlights:[item('无短信组人均','No text per person','£4.46'),item('短信组人均','Any text per person','£10.94'),item('人均增加','Lift per person','+£6.48')],
   moneyNote:['只看姓名短信组，相较无短信组人均多收 8.41 英镑（原文单项 95% 区间 3.44 至 13.38）。未披露完整成本和长期追缴差额。','The name-only text raised receipts by £8.41 versus no text (published single-contrast 95% CI £3.44 to £13.38). Full costs and long-term collections are unknown.']
  }
 ]
})()
if(typeof module!=='undefined')module.exports=FieldData
