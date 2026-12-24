// Trial-period accounting and an ITT estimate at the number actually assigned
// to B. No task identifiers, staff names, histories or free text in exports.
const Benefits=(()=>{
 const moneyOK=x=>Number.isFinite(x)&&x>=0&&x<=1e9&&Math.round(x*100)/100===x
 const fen=x=>Math.round(x*100)
 const yuan=x=>x/100
 function summarize(batch,m){
  const {a,b,n}=m
  const fixed=batch.trial.execution?.actualFixed
  const actualFixed=moneyOK(fixed)?fixed:null
  const totals={A:{cost:0,damage:0},B:{cost:0,damage:0}}
  const states={pending:0,active:0,done:0,failed:0,skipped:0,untracked:0}
  const missing={outcome:n-a.known-b.known,receipt:n-a.receivedN-b.receivedN,cost:0,damage:0}
  let conflicts=0
  for(const row of batch.rows){
   for(const field of ['cost','damage']){
    if(moneyOK(row[field]))totals[row.arm][field]+=fen(row[field])
    else missing[field]++
   }
   if(row.arm!=='B')continue
   const state=row.intervention?.state
   if(!Object.hasOwn(states,state))states.untracked++
   else states[state]++
   if(['done','failed','skipped'].includes(state)&&row.received!=null&&row.received!==Number(state==='done'))conflicts++
  }
  const closed=states.done+states.failed+states.skipped
  const execution={...states,assigned:b.n,closed,open:b.n-closed,conflicts,
   treated:b.received,notTreated:b.receivedN-b.received,controlTreated:a.received,
   confirmedRate:b.received/b.n,missingB:b.n-b.receivedN}
  const loggedCost=yuan(totals.A.cost+totals.B.cost)
  const loggedLoss=yuan(totals.A.damage+totals.B.damage)
  const actual={
   fixed:actualFixed,
   loggedCost:missing.cost===n?null:loggedCost,
   loggedLoss:missing.damage===n?null:loggedLoss,
   processing:missing.cost?null:loggedCost,
   loss:missing.damage?null:loggedLoss,
   spend:missing.cost||actualFixed===null?null:yuan(totals.A.cost+totals.B.cost+fen(actualFixed))
  }
  const invalidAllocation=m.flags.includes('allocation')
  const reconciled=!invalidAllocation&&!execution.open&&!conflicts&&!Object.values(missing).some(Boolean)&&actualFixed!==null
  let estimate=null
  if(reconciled){
   // Scale the control arm to the assigned B volume, not just the subset
   // that received the intervention. Costs include failed attempts in B
   // and crossover cases in A. Money is accumulated in integer fen.
   const comparable=key=>Math.floor(totals.A[key]/a.n)*b.n+(totals.A[key]%a.n)*b.n/a.n
   const avoided=comparable('damage')-totals.B.damage
   const extra=totals.B.cost-comparable('cost')
   const spend=extra+fen(actualFixed)
   const net=avoided-spend
   // TrialCore already calculates Welch uncertainty on the sum of loss
   // and cost. Only the half-width scales with volume. Recenter on this
   // trial's estimate, with its own fixed charge, independent of rollout.
   const interval=m.economics.observed?.ci
   const radius=interval?(interval[1]-interval[0])/2*b.n/n:0
   const totalNet=yuan(net)
   const ci=radius>0?[totalNet-radius,totalNet+radius]:null
   estimate={basis:'ITT',volume:b.n,avoidedLoss:yuan(avoided),incrementalCost:yuan(extra),
    incrementalSpend:yuan(spend),totalNet,perAssigned:totalNet/b.n,ci,roi:spend>0?net/spend:null}
  }
  const status=invalidAllocation||conflicts?'conflict':!reconciled?'incomplete':!m.ready||!estimate.ci?'exploratory':
   estimate.ci[0]>0?'positive':estimate.ci[1]<0?'negative':'uncertain'
  return {simulated:!!batch.demo,execution,missing,actual,estimate,invalidAllocation,reconciled,status}
 }
 function view(batch,m){
  const {tr,number,rate,money,section,note,stats}=StudyUI
  const {execution:e,actual:a,missing:d,estimate:q,status,simulated,invalidAllocation}=summarize(batch,m)
  const labels=tr({
   conflict:'核对记录',incomplete:'待补齐',exploratory:'仅供探索',positive:'净收益区间为正',negative:'净收益区间为负',uncertain:'区间包含零'
  },{
   conflict:'Check records',incomplete:'Incomplete',exploratory:'Exploratory',positive:'Positive interval',negative:'Negative interval',uncertain:'Interval spans zero'
  })
  const count=(k,v)=>k+' '+number(v)
  const pct=x=>x===null?'—':rate(x,1)
  const pair=(k,v)=>k+' '+money(v)
  const gaps=[
   invalidAllocation&&tr('分组校验异常','Allocation mismatch'),
   e.conflicts&&count(tr('任务与执行记录不符','Conflicting receipts'),e.conflicts),
   e.open&&count(tr('未结或无任务的 B 组记录','Open or untracked B cases'),e.open),
   d.receipt&&count(tr('缺执行记录','Missing receipts'),d.receipt),
   d.outcome&&count(tr('缺结果','Missing outcomes'),d.outcome),
   d.cost&&count(tr('缺处理成本','Missing costs'),d.cost),
   d.damage&&count(tr('缺逾期损失','Missing losses'),d.damage),
   a.fixed===null&&tr('本次固定投入未填，无投入请填 0','Enter the trial fixed cost, including zero')
  ].filter(Boolean)
  const hints=tr({
   exploratory:'样本、基线或区间不足以支持明确判断，先核对效果评估。',
   positive:'区间下限高于零。扩大范围前，先核对执行能力和新增成本。',
   negative:'区间上限低于零。建议先检查执行成本与未执行原因。',
   uncertain:'区间包含零，目前无法确认净收益方向。'
  },{
   exploratory:'Review sample size, balance and uncertainty before drawing a conclusion.',
   positive:'The lower bound is positive. Check capacity and marginal costs before expanding.',
   negative:'The upper bound is negative. Review operating costs and reasons for missed interventions.',
   uncertain:'The interval includes zero. The sign of the net benefit remains uncertain.'
  })
  const side=simulated?tr('模拟数据 · ','Simulation · '):''
  const short=e.controlTreated||e.notTreated
  const complete=(total,left)=>number(total-left)+' / '+number(total)
  const receipt=(d.receipt?tr('已知记录中，','Among recorded cases, '):'')+count(tr('A 组交叉执行','A received action'),e.controlTreated)+' · '+count(tr('B 组未执行','B missed action'),e.notTreated)
  const ledger=stats([
   [tr('B 组已确认执行','B confirmed uptake'),pct(e.confirmedRate),number(e.treated)+' / '+number(e.assigned)+tr(' 笔分组记录',' assigned')],
   [tr('全批处理支出','Trial spend'),money(a.spend),pair(tr('含本次固定投入','Includes fixed'),a.fixed)],
   [tr('全批逾期损失','Trial late losses'),money(a.loss),tr('已填 ','Logged ')+complete(m.n,d.damage)],
   [tr('扣费后减少的损失','Avoided loss after costs'),money(q?.totalNet),'ROI '+(q?pct(q.roi):'—')]
  ])
  const statement=q?
   '<div class="studyConditions"><span>'+pair(tr('估计减少损失','Estimated loss avoided'),q.avoidedLoss)+'</span><span>'+
    pair(tr('新增处理成本','Extra processing cost'),q.incrementalCost)+'</span><span>'+
    pair(tr('新增投入合计','Incremental spend'),q.incrementalSpend)+'</span><span>'+
    tr('净收益 95% 区间 ','95% net interval ')+(q.ci?q.ci.map(money).join(' ～ '):'—')+'</span></div>':
   ''
  const advice=gaps.length?tr('暂缓核算净收益。','Net estimate on hold. ')+gaps.join(' · '):hints[status]
  const caveat=tr('仅估算原分组下的分派效果。','Estimate reflects original assignment.')
  const rows=[
   [tr('处理成本','Processing costs'),complete(m.n,d.cost),money(a.loggedCost)],
   [tr('逾期损失','Late losses'),complete(m.n,d.damage),money(a.loggedLoss)],
   [tr('本次固定投入','Trial fixed cost'),a.fixed===null?'0 / 1':'1 / 1',money(a.fixed)]
  ]
  return section(tr('本次干预收支 · 损失与处理费','Trial ledger and benefit · losses and costs'),
   ledger+statement+note(advice,!!gaps.length||status==='negative')+
   '<p>'+receipt+(short?' · '+caveat:'')+'</p>'+
   '<details><summary>'+tr('核对已填金额与估算方法','Reconcile logged amounts and calculation')+'</summary>'+
   table(tr('全批项目|已填 / 应填|已填金额合计','Trial item|Logged / expected|Amount logged'),rows)+
   '<p>'+tr('全批支出包含 A、B 两组的处理成本和本次固定投入。净收益是基于原始分组（ITT）的估计，无法直接从账面读出。将每笔逾期损失与处理成本相加，按原分组计算组均值。用 A 组均值减去 B 组均值，乘以原始 B 组人数，再扣一次本次固定投入。交叉执行、失败和跳过的记录均保留。',
    'Trial spend includes processing in both arms and the trial fixed charge. The estimate uses original assignment (ITT), including crossovers, failed attempts and skips. Add loss and processing cost per case. Multiply the difference in means (A minus B) by the original size of B and subtract the trial fixed charge once.')+'</p>'+
   '<p>'+tr('95% 置信区间采用 Welch 方法，假设个体独立。ROI 为净收益估计除以新增投入，仅在新增投入为正时显示。下方推广估计独立使用推广预算。',
    'The 95% Welch interval uses combined cost and loss per independent case. ROI divides estimated net benefit by positive incremental spend. The rollout estimate below uses its own budget.')+'</p></details>',
   tag(side+labels[status],simulated||status!=='positive'?'warm':''))
 }
 return {summarize,view}
})()
if(typeof module!=='undefined')module.exports=Benefits
