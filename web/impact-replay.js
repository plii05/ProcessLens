// Equal-budget queue replay, separate from the original immediate threshold policy.
// Freeze the queue first. Scoring never sees the outcome or the time of eventual closure.
const ImpactReplay=(()=>{
 const hour=3600000,day=24*hour,deadline=72,draws=2000,seed=290
 const defaults={cap:2,minutes:10,wage:60,value:200,prevention:10}
 const limits={cap:100,minutes:1440,wage:100000,value:1000000,prevention:100}
 const ids=['fifo','deadline','risk']
 let settings={...defaults},cached=null,comparison=null
 const date=t=>new Date(t).toISOString().slice(0,10)
 const byArrival=(a,b)=>a.arrival-b.arrival||Number(a.id)-Number(b.id)
 const rank={
  fifo:byArrival,
  deadline:(a,b)=>a.due-b.due||byArrival(a,b),
  risk:(a,b)=>b.risk-a.risk||byArrival(a,b)
 }
 const nextMidnight=t=>(Math.floor(t/day)+1)*day
 function freeze(events){
  const next=nextMidnight(events[1].t)
  const due=events[0].t+deadline*hour
  // An A6 already observed disqualifies the ticket, even if later reopened.
  for(const event of events){
   if(event.t>next)break
   if(event.n==='A6')return 'closed'
  }
  return due<=next?'expired':'open'
 }
 function prepare(){
  if(cached)return cached
  const data=Review.prepare(true,deadline)
  const events=new Map(Study.log(true).list.map(x=>[x.id,x.a]))
  const queues=new Map(),labels=new Map()
  const excluded={closed:0,expired:0}
  for(const r of data.rows){
   const history=events.get(r.id),state=freeze(history)
   if(state!=='open'){excluded[state]++;continue}
   const start=history[0].t
   const x={id:r.id,arrival:r.time,due:start+deadline*hour,risk:r.probs.at(-1),start:date(start)}
   if(!queues.has(r.day))queues.set(r.day,[])
   queues.get(r.day).push(x)
   labels.set(x.id,r.late)
  }
  cached={queues,labels,eligible:data.rows.length,train:data.train,cut:new Date(data.cut).toISOString(),excluded}
  return cached
 }
 function allocate(queues,cap){
  const chosen=Object.fromEntries(ids.map(k=>[k,new Set()]))
  for(const group of queues.values()){
   for(const k of ids)for(const x of group.slice().sort(rank[k]).slice(0,cap))chosen[k].add(x.id)
  }
  return chosen
 }
 // Conditional on fitted scores and frozen routing decisions. Each cluster
 // carries its paired hit difference, including clusters with zero change.
 function interval(groups){
  const values=[...groups.values()]
  if(values.length<2)return null
  const sample=[]
  let state=seed
  for(let b=0;b<draws;b++){
   let total=0
   for(let i=0;i<values.length;i++){
    state=state*16807%2147483647
    total+=values[Math.floor(state/2147483647*values.length)]
   }
   sample.push(total)
  }
  sample.sort((a,b)=>a-b)
  return [sample[Math.ceil(draws*.025)-1],sample[Math.ceil(draws*.975)-1]]
 }
 // All selected tickets still incur labor. Give a hit economic credit only
 // if its review can finish on time, assuming simultaneous midnight starts.
 function feasible(data,selected,minutes){
  const counts={fifo:0,deadline:0,risk:0}
  for(const rows of data.queues.values()){
   for(const x of rows){
    if(nextMidnight(x.arrival)+minutes*60000>x.due||!data.labels.get(x.id))continue
    for(const k of ids)if(selected[k].has(x.id))counts[k]++
   }
  }
  return counts
 }
 function compare(data,cap,selected=allocate(data.queues,cap)){
  const hits={fifo:0,deadline:0,risk:0}
  const starts=new Map(),days=new Map()
  let late=0,onlyRisk=0,onlyDeadline=0
  for(const [dayKey,rows] of data.queues){
   for(const x of rows){
    const y=Number(data.labels.get(x.id))
    late+=y
    for(const k of ids)if(selected[k].has(x.id))hits[k]+=y
    const change=y*(Number(selected.risk.has(x.id))-Number(selected.deadline.has(x.id)))
    if(change>0)onlyRisk++
    if(change<0)onlyDeadline++
    starts.set(x.start,(starts.get(x.start)||0)+change)
    days.set(dayKey,(days.get(dayKey)||0)+change)
   }
  }
  return {eligible:data.eligible,queued:data.labels.size,late,days:days.size,starts:starts.size,
   reviews:selected.risk.size,firstInHits:hits.fifo,deadlineHits:hits.deadline,riskHits:hits.risk,
   difference:hits.risk-hits.deadline,onlyRisk,onlyDeadline,interval95:interval(starts),queueInterval95:interval(days)}
 }
 function inputs(values){
  const result={}
  for(const [k,limit] of Object.entries(limits)){
   const v=values?.[k]
   if(!Number.isInteger(v)||v<0||v>limit)throw Error('Invalid '+k)
   result[k]=v
  }
  return result
 }
 function snapshot(){return {...settings}}
 function restore(input){
  try{settings=inputs(input)}catch{settings={...defaults}}
 }
 function report(){
  const data=prepare()
  const {cap,minutes,wage,value,prevention}=settings
  if(comparison?.cap!==cap){
   const selected=allocate(data.queues,cap)
   comparison={cap,selected,result:compare(data,cap,selected)}
  }
  const available=feasible(data,comparison.selected,minutes)
  const r=comparison.result
  const scenarioHours=r.reviews*minutes/60
  const scenarioCost=Math.round(r.reviews*minutes*wage*100/60)/100
  const net=(feasibleHits,p)=>Math.round(feasibleHits*p*value-scenarioCost*100)/100
  const policies=ids.map((id,i)=>{
   const hits=[r.firstInHits,r.deadlineHits,r.riskHits][i]
   const feasibleHits=available[id]
   return {id,reviews:r.reviews,hits,feasibleHits,tooLateHits:hits-feasibleHits,misses:r.late-hits,falseAlarms:r.reviews-hits,
    precision:r.reviews?hits/r.reviews:null,recall:r.late?hits/r.late:null,
    breakEven:feasibleHits*value>0?scenarioCost/(feasibleHits*value):null,scenarioNet:net(feasibleHits,prevention)}
  })
  const sensitivity=[...new Set([0,5,10,20,prevention])].sort((a,b)=>a-b).map(preventionPct=>
   ({preventionPct,...Object.fromEntries(policies.map(p=>[p.id,net(p.feasibleHits,preventionPct)]))}))
  return {type:'helpdesk-equal-budget',source:'https://data.mendeley.com/datasets/39bp3vv62t/1',
   evidence:'Historical routing replay. Monetary amounts and prevention are assumptions. No observed savings.',
   cut:data.cut,train:data.train,deadlineHours:deadline,excluded:{...data.excluded},
   timing:'At the midnight after event two, remove prior A6 and already due cases. Rank by arrival, earliest due or original full risk. No carryover.',
   feasibility:'Assume parallel reviews starting at midnight. Only hits with review completion at or before the deadline count toward benefits. All reviews incur labor.',
   pairing:{target:'Risk hits minus earliest deadline hits',blocks:'start day, with queue day as sensitivity',
    method:'Paired percentile bootstrap of total differences. Fitted scores and assignments fixed.',draws,seed},
   settings:snapshot(),currency:'CNY',summary:{...r,interval95:r.interval95.slice(),queueInterval95:r.queueInterval95.slice(),
    scenarioHours,scenarioCost},policies,sensitivity,realizedNet:null}
 }
 function view(){
  const {tr,number,rate,money,stats,section,note}=StudyUI
  const {summary:s,policies,settings:cfg,sensitivity,excluded,train,cut}=report()
  const cutoff=cut.slice(0,19).replace('T',' ')
  const names=tr(['先到先审','临近时限优先','模型风险优先'],['First in','Earliest due','Highest risk'])
  const labs=tr(['每日名额','分钟 / 笔','人工费 ¥ / 小时','避免一次超时的价值 ¥','假设干预成功率 %'],
   ['Slots / day','Minutes / review','Labor ¥ / hour','Value per avoided breach ¥','Assumed prevention %'])
  const signed=x=>(x>0?'+':'')+number(x)
  const range=xs=>xs.map(signed).join(' ～ ')
  const inputs=Object.keys(cfg).map((k,i)=>'<label>'+labs[i]+'<input type="number" required min="0" step="1" max="'+limits[k]+'" name="'+k+'" value="'+cfg[k]+'"></label>').join('')
  const settingsForm='<form onsubmit="event.preventDefault();ImpactReplay.apply(this)"><div class="studyFields">'+inputs+
   '<div class="toolrow"><button type="submit" class="primary">'+tr('重新计算','Recalculate')+'</button>'+
   '<button type="button" onclick="ImpactReplay.reset()">'+tr('恢复默认','Reset')+'</button></div></div></form>'
  const finding=!s.reviews?tr('名额为零，没有工单进入复核。','Zero capacity means no reviews.'):
   s.difference===0?tr('模型与临近时限优先命中数相同。','The model and earliest-deadline rule tied.'):
   s.difference<0?tr('模型未胜过临近时限优先，少命中 '+number(-s.difference)+' 笔。','The model flagged '+number(-s.difference)+' fewer breaches than earliest due.'):
    tr('模型比临近时限优先多命中 '+number(s.difference)+' 笔。','The model flagged '+number(s.difference)+' more breaches than earliest due.')
  const overlap=s.interval95[0]<=0&&s.interval95[1]>=0||s.queueInterval95[0]<=0&&s.queueInterval95[1]>=0
  const next=s.reviews===0?'':overlap?tr('至少一种分组区间含零，暂不能确定哪种排序更好。','At least one interval includes zero. The preferred order remains uncertain.'):
   tr('下一批请保留两种排序作前瞻比较。','Keep both rankings for prospective comparison on a new cohort.')
  const intro=section(tr('同等复核预算下，哪种排序能多发现超时工单？','Which queue finds more breaches on the same budget?'),
   '<p>'+tr('在真实 Helpdesk 日志中重放每日队列。三种排序使用完全相同的名额。命中表示选中的工单后来确实超时。','Replay daily queues from the public Helpdesk log with identical review slots. A hit is a selected ticket that later breached the deadline.')+'</p>'+
   stats([[tr('可排队工单','Queued'),number(s.queued),tr('其中超时 ','Late ')+number(s.late)],
    [tr('每种策略复核','Reviews per policy'),number(s.reviews),number(s.days)+tr(' 个有单日期',' active dates')],
    [tr('模型相对临期规则','Risk vs earliest due'),signed(s.difference),tr('命中数之差','Hit difference')],
    [tr('配对 95% 区间','Paired 95% interval'),range(s.interval95),tr('按工单开始日','By ticket start date')]])+
   note(finding+tr('',' ')+next,!!s.reviews&&s.difference<0)+
   table(tr('队列顺序|复核|命中|误报|漏报|精确率|召回率','Priority|Reviews|Hits|False alarms|Misses|Precision|Recall'),
    policies.map((p,i)=>[names[i],number(p.reviews),number(p.hits),number(p.falseAlarms),number(p.misses),rate(p.precision,1),rate(p.recall,1)]))+
   '<details><summary>'+tr('核对样本与配对结果','Check sample and pairing')+'</summary><p>'+
   tr('按开始时间在 '+cutoff+' 切分，排除跨切点工单，用 '+number(train)+' 笔拟合。测试期第二步可预警 '+number(s.eligible)+' 笔。到次日零点，先排除已出现 A6 的 '+number(excluded.closed)+' 笔，再排除已到 72 小时时限的 '+number(excluded.expired)+' 笔。剩余工单只排队一次，未选中不顺延。模型沿用第二步时的时间、活动和星期评分，不使用后续标签排序。',
    'Split by start time at '+cutoff+' and purge crossing tickets. Fit on '+number(train)+' cases. Of '+number(s.eligible)+' eligible at event two, '+number(excluded.closed)+' had A6 by the next midnight. Another '+number(excluded.expired)+' reached 72 hours. Each remaining case enters once, without carryover. Ranking uses the original event-two elapsed time, activity and weekday score, never later labels.')+'</p><p>'+
   tr('仅模型命中 '+s.onlyRisk+' 笔，仅临期规则命中 '+s.onlyDeadline+' 笔。按 '+s.starts+' 个开始日配对重抽 2,000 次。改按队列日重抽，95% 区间为 '+range(s.queueInterval95)+'。模型和选择固定，多次调参后的区间仅供探索。',
    s.onlyRisk+' risk-only hits and '+s.onlyDeadline+' earliest-due-only hits. Resample '+s.starts+' start dates in pairs 2,000 times. Grouping by queue day gives a 95% interval of '+range(s.queueInterval95)+'. Scores and selections are fixed. Treat repeated tuning as exploratory.')+'</p>'+
   '<a href="https://data.mendeley.com/datasets/39bp3vv62t/1" target="_blank" rel="noopener noreferrer">Helpdesk · Ilya Verenich (2016) ↗</a></details>',
   tag(tr('真实日志 · 历史回放','Real log · Historical replay'),'blue'))
  const cost=section(tr('复核成本与保本条件','Review costs and break-even'),
   settingsForm+
   '<p>'+tr('导出使用上次计算的设置。每种排序预计用时 '+number(s.scenarioHours,2)+' 小时，人工费 '+money(s.scenarioCost)+'。','Exports use the last calculated settings. Each policy takes an assumed '+number(s.scenarioHours,2)+' hours and '+money(s.scenarioCost)+' in labor.')+'</p>'+
   '<p>'+tr('假设每笔工单都能在零点同时开始复核。只有在时限内可完成复核的命中才计入收益。来不及完成的工单仍占用名额并计入人工费。','Reviews are assumed to start in parallel at midnight. Only hits whose review can finish by the deadline count toward benefits. Late reviews still use slots and incur labor.')+'</p>'+
   table(tr('队列顺序|全部命中|可按时复核|时间不足|假设净收益 ¥|保本成功率','Priority|All hits|Feasible hits|Too late|Modeled net ¥|Break-even prevention'),
    policies.map((p,i)=>[names[i],number(p.hits),number(p.feasibleHits),number(p.tooLateHits),money(p.scenarioNet),rate(p.breakEven,2)]))+
   '<details><summary>'+tr('比较不同干预成功率的假设净收益','Compare net scenarios at different prevention rates')+'</summary>'+
   table([tr('成功率','Prevention'),...names].join('|'),sensitivity.map(p=>[p.preventionPct+'%',...ids.map(id=>money(p[id]))]))+'</details>'+
   note(tr('假设净收益 = 可按时复核的命中数 × 假设成功率 × 单次避免损失 − 全部复核人工费。忽略其他投入，保本率超过 100% 表示该条件下无法回本。原日志没有干预记录，不能确认实际节省。','Modeled net = feasible hits × assumed prevention × loss avoided per breach − all review labor. Other costs are excluded. Above 100% means break-even is infeasible. The source has no intervention records to establish actual savings.'),true),
   tag(tr('假设金额','Assumed costs'),'warm'))
  return intro+cost
 }
 function apply(form){
  if(form.checkValidity&&!form.checkValidity())return
  const vals=Object.fromEntries(Object.keys(defaults).map(k=>[k,form.elements[k].value===''?null:Number(form.elements[k].value)]))
  try{settings=inputs(vals)}catch{return}
  render()
 }
 function reset(){restore();render()}
 return {view,report,snapshot,restore,apply,reset,freeze,allocate,compare,feasible}
})()
