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
 // Published model effects do not supply raw outcomes for a general A/B calculation.
 const sizes=(currency,...ns)=>({currency,arms:ns.map((n,i)=>({id:String.fromCharCode(65+i),n}))})
 const evidence=(zh,en,rows)=>({titles:[zh,en],rows})
 const bank=[[4004,616,2135],[4017,605,2162],[4008,673,2109],[4004,641,2139],[4019,608,1958]]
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
  },
  {
   id:'stores',added:'2.8.1',name:['德国门店奖金','Store bonuses'],metric:['每店月销售增量','Extra sales per store-month'],
   action:['德国连锁门店随机分配团队奖金。2014 年第二季度，比较 97 家试行店与 96 家对照店的营业表现。','A German chain randomized team bonuses across 97 incentive stores and 96 controls in Q2 2014.'],
   source:'Friebel et al. (2017) · Table 4 & §VI',url:'https://pubs.aeaweb.org/doi/pdfplus/10.1257/aer.20160788',
   basis:['取自论文模型与实施成本表述。回归剔除因翻修停业的 3 个店月。没有逐店销售或成本流水。','Published models and implementation costs. Regression excludes three store-months closed for renovations. No store ledgers.'],
   labels:{A:['常规方案','Usual pay'],B:['团队奖金','Team bonus']},unit:['门店','Stores'],
   evidenceOnly:true,design:sizes('EUR',96,97),
   inputs:{months:3,monthlyBase:27000,extraSales:820,sharePercent:56,bonus:35150,supervisors:23280,managers:4500,setup:25000,logEffect:.032,clusterSE:.014},
   evidence:evidence('对照店|试行店|月数|月销售基准 EUR|月增量 EUR|增加值占比','Control stores|Trial stores|Months|Monthly base EUR|Lift EUR|Value added share',
    [[96,97,3,27000,820,'56%']]),
   note:['销售提升约 3%。在 56% 的增加值占比和原投入下，月销售额需提高约 2.00% 才能回本。可在收益页调整假设。','Sales rose about 3%. At the original cost and 56% value added share, the break-even lift is about 2.00%. Test assumptions under Economics.'],
   moneyTitle:['三个月试验期 · 论文估算','Three-month trial · published assumptions'],
   highlights:[item('新增销售','Extra sales','€238,620'),item('投入合计','Expenses','€87,930'),item('估计净增','Estimated net','+€45,697.20')],
   moneyNote:['按 56% 计增加值。团队、主管和管理层奖金分别为 €35,150、€23,280、€4,500，实施费 €25,000 只扣一次。管理层奖金与实施费含估计值。','Apply the 56% value added share. Deduct €35,150 for teams, €23,280 for supervisors, €4,500 for managers and €25,000 once for setup. Management and setup costs include estimates.']
  },
  {
   id:'gift',added:'2.8.1',name:['德国赠礼分层','Donor gifts'],metric:['首年每封增量','First-year lift per letter'],
   action:['在两类收件人中分别随机寄出普通信或附礼信。比较 2014 年活动后首年的捐款。','Randomize ordinary mail or a gift within each donor segment. Compare donations in the first year after the 2014 campaign.'],
   source:'Cagala et al. (2021) · Table 1',url:'https://ulrich.glogowsky.userweb.mwn.de/papers/discussion_papers/glogowsky_optimal_targeting.pdf',
   basis:['表 1 第 1、4 列的未调整差值。区间用公布的标准误近似计算，金额按已取整的均差折算。','Unadjusted differences in columns 1 and 4. Approximate intervals use published standard errors. Totals scale rounded effects.'],
   labels:{A:['曾捐赠 · 普通信','Previous · plain'],B:['曾捐赠 · 附礼','Previous · gift'],C:['未捐赠 · 普通信','New · plain'],D:['未捐赠 · 附礼','New · gift']},
   evidenceOnly:true,design:sizes('EUR',1174,1180,15142,2283),unit:['收件人','Recipients'],
   inputs:{extraPerLetter:1.16,plain:.43,contrasts:[['A','B'],['C','D']],grossSE:[1.25,.07],adjustedNet:[.06,-.97]},
   evidence:evidence('人群|普通信|附礼信|每封多筹 EUR|扣费后 EUR|净额 95% 区间','Segment|Plain|Gift|Lift EUR|Net EUR|95% CI per letter',
    [[['曾捐赠','Previous donors'],1174,1180,1.24,.08,'−2.37 – 2.53'],[['未捐赠','Prior non-donors'],15142,2283,.19,-.97,'−1.11 – −0.83']]),
   note:['两类人群附礼比例不同，不能直接合并。作者优先采用的加权估计也显示，未捐赠者每封净减 €0.97，曾捐赠者的收益方向不明。','Keep the two segments separate because gift allocation ratios differ. The preferred weighted estimate also finds a €0.97 loss per prior non-donor and uncertain gains among previous donors.'],
   moneyTitle:['首年增量结余 · 仅扣新增寄送和礼品费用','First-year balance after additional gift and mailing costs'],
   highlights:[item('每封多花','Extra per letter','€1.16'),item('曾捐赠组','Previous donors','+€94.40'),item('未捐赠组','Prior non-donors','−€2,214.51')],
   moneyNote:['普通信 €0.43，附礼信 €1.59。首年单封净差乘各自附礼人数。未计后续捐赠与其他管理成本。建议暂停向未捐赠者普发礼品。','A plain letter cost €0.43 and a gift letter €1.59. Multiply each first-year net difference by its own gift count. Future gifts and overhead are excluded. Pause blanket gifting to prior non-donors.']
  },
  {
   id:'lottery',added:'2.8.1',name:['美国抽奖募捐','US prize draws'],metric:['走访捐赠率','Donation rate per door'],
   action:['比较普通走访、单奖和多奖募捐。保留无人应答的走访，按全部敲门户数计算捐赠率。','Compare ordinary outreach, a single prize and multiple prizes per attempted visit, including unanswered doors.'],
   source:'Landry et al. · NBER 11611, Tables 1–2',url:'https://www.nber.org/system/files/working_papers/w11611/w11611.pdf',
   basis:['2004 年 10 至 11 月。排除另设的种子捐款组。三组各有 7、10、15 名募捐员。','October–November 2004. Excludes the separate seed-money arm. The three groups used 7, 10 and 15 solicitors.'],
   labels:{A:['普通走访','Standard'],B:['单奖','Single prize'],C:['多奖','Multiple prizes']},unit:['走访户数','Doors'],clustered:true,
   inputs:{solicitors:[7,10,15],answered:[446,363,493]},
   design:design('USD','higher',{...arm('A',1186,113,null,452.27),fixed:0},{...arm('B',963,165,null,688.04),fixed:1000},{...arm('C',1402,177,null,752),fixed:1000}),
   note:['按募捐员随机分组，同一募捐员的走访结果可能相关。单奖组高出 7.61 个百分点，多奖组高出 3.10 个百分点。仅作描述，不使用按户独立的区间。','Randomized by solicitor. Outcomes can cluster within a solicitor. The single and multiple prizes lift response by 7.61 and 3.10 pp. Descriptive only, without independent-household intervals.'],
   moneyTitle:['按等量走访折算 · 仅扣奖品','Equal-volume comparison after prizes only'],
   highlights:[item('每组奖品面值','Prizes per treatment','$1,000'),item('单奖组','Single prize','−$679.19'),item('多奖组','Multiple prizes','−$782.64')],
   moneyNote:['按各组走访量折算，多筹 $320.81 和 $217.36，均低于奖品面值。未计人力和培训。','Standardizing to each outreach volume adds $320.81 and $217.36. Neither covers the prize. Labor and training costs remain unknown.']
  },
  {
   id:'westpac',added:'2.8.1',name:['澳洲还款提醒','Card reminders'],metric:['首月人均还款','First-month repayment per customer'],
   action:['澳大利亚 Westpac 银行比较五种还款提醒与无提醒。按原分组统计 2017 年 6 月的还款。','Westpac Australia compared five reminder variants against no reminder using June 2017 repayments by original assignment.'],
   source:'Westpac & BETA · Appendix B, Tables 1, 3–4',url:'https://www.pmc.gov.au/sites/default/files/2025-06/credit-cards-final-report.pdf',
   basis:['组总额由表 1 样本数与表 3 整数均值近似重建。分渠道结果取自表 4 的调整模型。','Arm totals use sample sizes and rounded means from Tables 1 and 3. Channel estimates come from the adjusted models in Table 4.'],
   labels:{A:['无提醒','No message'],B:['五种提醒合并','Any message']},unit:['客户','Customers'],receipts:true,
   design:design('AUD','money',arm('A',4001,null,null,4001*551),arm('B',20052,null,null,bank.reduce((s,[n,x])=>s+n*x,0))),
   inputs:{columns:['n','mean','sd'],groups:[[4001,551,1759],...bank]},
   evidence:evidence('调整后|对照|提醒|人均增量 AUD|95% 区间','Adjusted|Control|Reminder|Lift AUD|95% CI',
    [[['全部','All'],4001,20052,75,'14 – 136'],[['短信','SMS'],2427,12164,134,'67 – 201'],[['邮件','Email'],1574,7888,-16,'−132 – 101']]),
   note:['未调整均差约 A$77.58，近似 95% 区间为 A$15.80 至 A$139.36。短信与邮件受众不同，限各自渠道内比较。邮件效果不明确。','The unadjusted difference is about A$77.58 (approximate 95% CI A$15.80 to A$139.36). Compare only within channel because audiences differ. The email effect is inconclusive.'],
   moneyTitle:['首月回款增量估计 · 调整后','Estimated first-month collections · adjusted'],
   highlights:[item('全部','Overall','+A$1,503,900'),item('短信','SMS','+A$1,629,976'),item('邮件','Email','−A$126,208')],
   moneyNote:['各行按相应人数折算。渠道与整体覆盖同一批人，不能加总。回款增加不等于利润，仍需核对坏账、利息与执行成本。','Each estimate scales to its respective group. Overall and channel figures overlap. Do not add them. Collections cannot establish profit without defaults, interest and execution costs.']
  },
  {
   id:'water',added:'2.8.1',name:['英国水务催缴','Water arrears'],metric:['户均回款','Collections per household'],
   action:['Anglian Water 用两种不同文案提醒欠费家庭，比较 2017 年 10 月 18 日至 12 月 22 日的收款。','Anglian Water tested two letter designs for overdue accounts and tracked repayments from 18 October to 22 December 2017.'],
   source:'Anglian Water / The Behaviouralist · Tables 4–5',url:'https://www.anglianwater.co.uk/siteassets/household/about-us/pr19-11b-applying-behavioural-science-to-bad-debt-collection.pdf',
   basis:['以表 5 实际收款为准。原报告修正过分组问题，欠款金额和可观察天数有差异。','Observed collections from Table 5. The report corrected allocation issues. Initial balances and observation lengths differ.'],
   labels:{A:['原信','Standard'],B:['强调行动后果','Action framing'],C:['提示他人行为','Social norms']},unit:['家庭','Households'],receipts:true,
   design:design('GBP','money',arm('A',12475,null,null,822860.70),arm('B',11892,null,null,817978.14),arm('C',11891,null,null,787605.31)),
   inputs:{openingDebt:[2876416.8,2620824.8,2635465.7]},
   note:['未调整均差仅作描述。原报告校正风险等因素后，强调行动后果组每户约多收 £4，另一组效果不显著。','Unadjusted means are descriptive. After adjustment the study found about £4 extra per household for action framing and no clear effect for social norms.'],
   moneyTitle:['按各组户数折算的未调整回款差额','Unadjusted collections at each treatment volume'],
   highlights:[item('强调行动后果','Action framing','+£33,572.57'),item('提示他人行为','Social norms','+£3,265.70')],
   moneyNote:['按各组户均回款差乘本组人数。缺少执行成本和最终核销数据，不能区分提前回款与长期增收。','Multiply each mean difference by the treated household count. Without final write-offs and intervention cost, earlier payments cannot be separated from lasting gains.']
  },
  {
   id:'guatemala',added:'2.8.1',name:['危地马拉税款','Tax letters'],metric:['寄信送达率','Letter delivery rate'],
   action:['比较不寄信与五种税款催缴信。按最初分组评估 11 周效果，未确认送达的信也保留在分母中。','Compare five tax letters with no letter over 11 weeks. Keep unconfirmed deliveries in the original assigned groups.'],
   source:'Kettle et al. · WPS 7690, Tables 3–4 & §5.4',url:'https://houdekpetr.cz/%21data/papers/Kettle%20et%20al%202016.pdf',
   basis:['论文剔除两笔极端值。表 4 报告调整后人均边际效应，没有披露各组收款合计。','The analysis excludes two extreme observations. Table 4 gives adjusted marginal effects without observed arm totals.'],
   labels:{A:['不寄信','No letter'],B:['原信','Original'],C:['简化','Simplified'],D:['社会规范','Social norms'],E:['主动选择','Choice'],F:['国家荣誉','Pride']},
   evidenceOnly:true,design:sizes('USD',12397,6198,6197,6198,6198,6199),unit:['纳税人','Taxpayers'],
   inputs:{publishedGross:303366,mailing:15065},
   evidence:evidence('组别|人数|送达|付款率差（百分点）|人均增加 USD','Arm|Assigned|Delivered|Payment lift (pp)|Lift USD/person',
    [[['不寄信','No letter'],12397,'—','—','—'],[['原信','Original'],6198,4382,.4,.148],[['简化','Simplified'],6197,4316,.5,7.527],
     [['社会规范','Social norms'],6198,4332,1.7,13.972],[['主动选择','Choice'],6198,4337,1.4,17.953],[['国家荣誉','Pride'],6199,4414,1,9.491]]),
   note:['30,990 封信送达 21,781 封，送达率 70.28%。另有 9,209 封未确认送达。各项变化以不寄信组为对照。','21,781 of 30,990 letters were delivered (70.28%). Delivery was unconfirmed for 9,209. Effects are relative to no letter.'],
   moneyTitle:['待核对 · 论文总额与分组复算','Unreconciled · published and reconstructed totals'],
   highlights:[item('作者估计增收','Published lift','$303,366'),item('按组折算','From group effects','$304,267.98'),item('差异','Discrepancy','$901.98')],
   moneyNote:['原文扣 $15,065 邮费后估计增收 $288,301。各组人均效应乘人数的合计存在差异，舍入最多解释约 $15.50。需核对模型口径，暂不确认净额。','The authors estimate $288,301 after $15,065 mailing costs. Rounding can explain only about $15.50 of the discrepancy with weighted group effects. Verify the model aggregation before recognizing a net gain.']
  },
  {
   id:'rondeau',added:'2.8.1',name:['加拿大募捐退款','Refund guarantee'],metric:['捐赠率','Donation rate'],
   action:['比较不同筹款目标、挑战款与配捐。每组最初分配 750 封信，若未达标，约定退还个人捐款。','Compare fundraising targets, challenge and matching gifts with 750 letters per arm. The campaign promised refunds if the target was missed.'],
   source:'Rondeau & List · NBER 13728, Table 1 & notes 4, 6, 9',url:'https://www.nber.org/system/files/working_papers/w13728/w13728.pdf',
   basis:['公开明细的 6 个空值与逐组退信数吻合，未用零补齐。已知金额按论文汇总列示。','Six missing donations match returned letters by arm. None are imputed. Known totals follow the study table.'],
   labels:{A:['高目标','High goal'],B:['挑战款','Challenge'],C:['配捐','Matching'],D:['低目标','Low goal']},unit:['信件','Letters'],
   design:design('CAD','higher',arm('A',750,30,1,null,null,2),arm('B',750,37,1,null,null,1),arm('C',750,36,1,1235),arm('D',750,34,1,null,null,3)),
   dataURL:'https://github.com/vincentarelbundock/Rdatasets/blob/master/csv/experimentr/rondeau.csv',
   evidence:evidence('组别|退信|已知捐款 CAD（退款前）','Arm|Returned letters|Known CAD before refunds',
    [[['高目标','High goal'],2,1375],[['挑战款','Challenge'],1,1620],[['配捐','Matching'],0,1235],[['低目标','Low goal'],3,945]]),
   note:['各组均未达到目标。已知捐款差额不能认作留存收入，需逐笔核销退款。','No arm met its target. Reconcile refunds before treating any contribution difference as retained funds.'],
   moneyTitle:['退款前的已知捐款','Known donations before refunds'],
   highlights:[item('高目标对照','High control','C$1,375'),item('挑战款组','Challenge','C$1,620'),item('已知差额','Difference','+C$245')],
   moneyNote:['缺少退款流水和执行费用。含退信组在原分组汇总中保留未知金额，暂停计算净收益与 ROI。','Refund transactions and implementation costs are unavailable. Totals for arms with returns remain unknown. Net benefit and ROI are withheld.']
  },
  {
   id:'book',added:'2.8.1',name:['加拿大书店香氛','Store scent'],metric:['日均销售额','Daily sales'],
   action:['书店兼咖啡馆每天抛硬币决定是否使用巧克力香氛。比较公开数据中的 14 个对照日和 16 个干预日。','A bookstore and café flipped a coin daily to assign a chocolate scent. The data contain 14 control days and 16 scented days.'],
   source:'McGrath et al. (2016) · Table 1',url:'https://link.springer.com/article/10.1186/s40064-016-2303-5',
   dataURL:'https://github.com/vincentarelbundock/Rdatasets/blob/master/csv/experimentr/mcgrath.csv',
   basis:['论文记载 31 天，公开明细仅 30 天。未补造第 31 天，置换检验仅适用于该子集。','The paper reports 31 days but the release has 30. No day was imputed. The permutation check covers only this subset.'],
   labels:{A:['无香氛','Unscented'],B:['巧克力香氛','Scented']},unit:['观察日','Days'],
   design:design('CAD','money',arm('A',14,null,1,8055.43),arm('B',16,null,1,9792.03)),
   inputs:{adjusted:2.7,adjustedSE:41.7,permutations:100000,seed:280,p:.4925950740492595},
   note:['固定干预天数做 10 万次双侧置换，p ≈ 0.493。论文调整星期与时间趋势后，日均差约 C$2.70，标准误 C$41.70。','A two-sided test with 100,000 permutations at fixed group sizes gives p ≈ 0.493. The published time and weekday adjustment gives C$2.70 per day (SE C$41.70).'],
   moneyTitle:['日均销售额 · 未调整','Daily sales · unadjusted'],
   highlights:[item('无香氛','Unscented','C$575.39'),item('巧克力香氛','Scented','C$612.00'),item('日均差','Difference','+C$36.61')],
   moneyNote:['销售增量方向不确定。未披露毛利和香氛成本，建议补齐数据后再决定是否推广。','The effect is inconclusive. Verify sales margins and scent costs before rollout.']
  }
 ]
})()
if(typeof module!=='undefined')module.exports=FieldData
