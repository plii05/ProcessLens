// B tasks live beside, never inside, the original risk-review task.
// received, outcome, cost and damage stay on the case used by TrialCore.
const Intervention=(()=>{
 const closed=new Set(['done','skipped','failed'])
 const fail=(zh,en)=>{throw Error(typeof english!=='undefined'&&english?en:zh)}
 const check=(ok,zh,en)=>{if(!ok)fail(zh,en)}
 const stamp=ms=>new Date(ms).toISOString()
 const validDate=ms=>Number.isSafeInteger(ms)&&ms>=0&&ms<=8640000000000000
 function time(value=Date.now()){
  const ms=typeof value==='string'?Date.parse(value):value
  check(validDate(ms),'时间无效。','Invalid timestamp.')
  return ms
 }
 function past(value,now){
  const ms=value===undefined?now:value
  check(validDate(ms)&&ms<=now,'请填写有效的实际时间，不能晚于现在。','Enter a valid timestamp no later than now.')
  return ms
 }
 function due(value){
  // Input logs use wall-clock dates. Preserve the displayed values on a
  // common UTC scale, including the entire final day for date-only cases.
  check(typeof value==='string'&&/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d)?$/.test(value),
   '请核对原始时限。','Check the source deadline.')
  const iso=value+(value.length===10?'T23:59:59.999Z':'.000Z'),ms=Date.parse(iso)
  check(validDate(ms)&&stamp(ms)===iso,'请核对原始时限。','Check the source deadline.')
  return ms
 }
 function amount(n,optional=false){
  if(optional&&n==null)return null
  check(Number.isFinite(n)&&n>=0&&n<=1e9&&Math.round(n*100)/100===n,
   '请输入 0 至 10 亿之间的金额，最多两位小数。','Enter amounts from zero to one billion with up to two decimal places.')
  return n
 }
 function label(value,isOwner,required=false){
  const s=typeof value==='string'?value.trim():''
  check((value==null||typeof value==='string')&&(!required||s)&&s.length<=(isOwner?80:500)&&
   !/[\x00-\x1f\x7f]/.test(s),
   isOwner?'请填写负责人，最多 80 个字符。':'请填写原因，最多 500 个字符。',
   isOwner?'Enter an owner in up to 80 characters.':'Enter a reason in up to 500 characters.')
  return s
 }
 const settings=(o,required=false)=>({
  cap:o.cap,minutes:o.minutes,hours:o.hours,owner:label(o.owner,true,required),
  actualFixed:amount(o.actualFixed,true)
 })
 function plan(b,o){
  check(Array.isArray(b?.rows)&&b.rows.length>=2&&b.rows.length<=5000,
   '单批实验需 2 至 5,000 笔。','Use 2 to 5,000 cases per trial.')
  const {cap,minutes,hours}=settings(o)
  check(Number.isInteger(cap)&&cap>0&&cap<=10000&&Number.isInteger(minutes)&&minutes>0&&minutes<=1440&&
   Number.isFinite(hours)&&hours>0&&hours<=120000,
   '请核对每日件数、单笔分钟数和每日总人时。','Check the case cap, minutes per case and total daily labor hours.')
  const daily=Math.min(cap,Math.floor((hours*60+1e-8)/minutes))
  // The risk-stratified split need not be 50/50 on any given day. Check
  // the same seed once, without exposing assignments or retrying the draw.
  const arms=b.trial?b.rows:o.seed==null?null:TrialCore.assign(b.rows.map(({id,raw})=>({id,raw})),o.seed)
  const calendar=new Map()
  b.rows.forEach((r,i)=>{
   const day=r.start?.slice(0,10)
   check(!!day,'请核对入组日期。','Check the enrollment date.')
   due(day);due(r.due)
   if(!calendar.has(day))calendar.set(day,{day,count:0,projected:arms?0:null,available:daily})
   const slot=calendar.get(day)
   slot.count++
   if(arms?.[i].arm==='B')slot.projected++
  })
  const days=[...calendar.values()].sort((a,b)=>a.day.localeCompare(b.day))
  let required=0,shortage=0,projected=arms?0:null
  for(const day of days){
   day.required=Math.max(Math.ceil(day.count/2),day.projected||0)
   day.shortage=Math.max(0,day.required-daily)
   required+=day.required
   shortage+=day.shortage
   if(arms)projected+=day.projected
  }
  return {required,available:days.length*daily,daily,projected,minutesRequired:required*minutes,shortage,ok:!shortage,days}
 }
 const histories=r=>r.intervention?.history||r.executionHistory
 function log(r,op,source,now,previous=null,reason=''){
  const t=r.intervention
  histories(r).push({at:stamp(now),op,source,from:previous?.state??null,to:t?.state??null,
   previousOwner:previous?.owner||'',owner:t?.owner||'',reason,actionAt:t?.at??r.receiptAt??null,
   visibleAt:r.visibleAt??null,received:r.received,cost:r.cost,outcome:r.outcome,damage:r.damage,version:r.executionVersion})
 }
 const imported=received=>received===1?'done':received===0?'skipped':'pending'
 function init(b,o,clock){
  check(b?.trial,'请先锁定分组。','Lock assignment first.')
  if(b.trial.execution)return b.trial.execution
  check(TrialCore.verify(b.rows,b.trial.seed),'原始分组不一致。','Original assignment mismatch.')
  const now=time(clock),opts=settings(o,true),p=plan(b,o)
  check(p.ok,'当天产能不足，请在分组前调整招募节奏或增加可用工时。',
   'Daily capacity is insufficient. Adjust recruitment or staffing before allocation.')
  // Stage the entire ledger before touching any rows. For a trial created
  // before 2.8, recorded exposure is retained but its date is unknown.
  let n=0
  const entries=b.rows.map(r=>{
   const task=r.arm==='B'?{no:++n,version:0,due:due(r.due),state:imported(r.received),
    owner:'',at:null,reason:r.received===0?'unreported':'',history:[]}:null
   const entry={executionVersion:0,receiptAt:null,visibleAt:null,...(task?{intervention:task}:{executionHistory:[]})}
   if([r.received,r.outcome,r.cost,r.damage].some(v=>v!=null)){
    log({...r,...entry},'import','legacy',now,null,task?.reason)
   }
   return entry
  })
  // The same queue key is retained even when a pre-share workspace copy is restored.
  const key=globalThis.crypto?.randomUUID?.()
  b.trial.execution={...opts,...(key?{key}:{}),created:stamp(now),history:[{at:stamp(now),op:'fixed',from:null,to:opts.actualFixed,reason:''}]}
  b.rows.forEach((r,i)=>Object.assign(r,entries[i]))
  return b.trial.execution
 }
 function setFixed(b,value,reason='',clock){
  check(b?.trial?.execution&&(!b.demo||b.practice),'请启用执行台账，静态示例不可修改。','Enable the execution ledger. Static demos are read-only.')
  const e=b.trial.execution,at=stamp(time(clock)),to=amount(value,true),from=e.actualFixed
  if(to===from)return false
  e.history.push({at,op:'fixed',from,to,reason:label(reason,false)})
  e.actualFixed=to
  return true
 }
 // TrialLog.audit and OutcomeCore share the same history arrays. Never
 // infer a label from an action, or infer an action from a known outcome.
 function write(r,values,source,now){
  const at=stamp(now)
  for(const [field,to] of Object.entries(values)){
   const from=r[field]
   if(from===to)continue
   const change={at,from,to,source}
   if(field==='outcome')r.outcomeHistory.push(change)
   else r.trialHistory.push({...change,field})
   r[field]=to
  }
 }
 function edit(b,id,p,clock){
  check(b?.trial?.execution&&(!b.demo||b.practice),'请启用执行台账，静态示例不可修改。','Enable the execution ledger. Static demos are read-only.')
  const r=b.rows.find(row=>row.id===id)
  check(!!r&&Number.isSafeInteger(p.version)&&r.executionVersion===p.version,'记录已变更，请重新打开。','Case changed. Open the latest record.')
  const now=time(clock),t=r.intervention,prior=t&&{state:t.state,owner:t.owner}
  const {op}=p
  const reason=label(p.reason,false,['skipped','failed','reopen'].includes(op))
  let fields={},change=null,update={}
  if(op==='outcome'){
   check(['late','ontime'].includes(p.outcome),'请选择实际结果。','Select the outcome.')
   const damage=amount(p.damage,true)
   check(p.outcome!=='ontime'||damage===null||damage===0,'按时损失须为零或留空。','On-time loss must be zero or blank.')
   fields={outcome:p.outcome,damage}
   update.visibleAt=past(p.visibleAt,now)
  }else if(op==='receipt'){
   check(r.arm==='A'&&[0,1].includes(p.received),'请核对 A 组的实际干预。','Check actual exposure for arm A.')
   fields={received:p.received,cost:amount(p.cost)}
   update.receiptAt=p.received?past(p.at,now):null
  }else{
   check(r.arm==='B'&&!!t,'只有 B 组有额外任务。','Only arm B has an additional task.')
   check(t.cloudVersion==null&&!b.trial.execution.link,'请在团队队列处理已共享的任务。','Use the team queue for shared tasks.')
   const owner=label(p.owner??t.owner,true,op!=='reopen')
   const permitted=op==='claim'&&t.state==='pending'||op==='transfer'&&t.state==='active'&&owner!==t.owner||
    closed.has(op)&&['pending','active'].includes(t.state)&&(!t.owner||owner===t.owner)||
    op==='reopen'&&closed.has(t.state)
   check(permitted,'请检查任务状态和负责人。更正已结束的任务前请先重开。',
    'Check status and owner. Reopen a closed task before correcting it.')
   change={state:'active',owner,at:null,reason,version:t.version+1}
   if(closed.has(op)){
    change.state=op
    change.at=past(p.at,now)
    fields={received:Number(op==='done'),cost:amount(p.cost)}
   }else if(op==='reopen'){
    change.owner=t.owner
    change.state=t.owner?'active':'pending'
    fields={received:null,cost:null}
   }
  }
  write(r,fields,'intervention',now)
  Object.assign(r,update)
  if(change)Object.assign(t,change)
  r.executionVersion++
  log(r,op,'local',now,prior,reason)
  return r
 }
 // The ordinary CSV does not contain time of delivery, visibility time or
 // a failure reason. Clear superseded metadata, keeping the original log.
 function fromCSV(r,diff,now){
  if(!histories(r)||!diff.length)return
  const task=r.intervention,prior=task&&{state:task.state,owner:task.owner}
  if(diff.includes('outcome'))r.visibleAt=null
  if(diff.includes('received')){
   r.receiptAt=null
   if(task)Object.assign(task,{state:imported(r.received),at:null,reason:r.received===0?'unreported':''})
  }
  if(task&&(diff.includes('received')||diff.includes('cost')))task.version++
  r.executionVersion++
  log(r,'import','trial-csv',time(now),prior,task?.reason)
 }
 function fromOutcome(r,now){
  if(!histories(r))return
  r.visibleAt=null
  r.executionVersion++
  log(r,'outcome','review',time(now),r.intervention)
 }
 function sync(r,remote,clock){
  const t=r?.intervention
  check(r?.arm==='B'&&!!t&&remote?.no===t.no&&Number.isSafeInteger(remote.version)&&remote.version>=0,
   '任务编号或版本不匹配。','Task number or version mismatch.')
  if(t.cloudVersion!=null&&remote.version<=t.cloudVersion)return false
  const now=time(clock),{state,version}=remote,isClosed=closed.has(state)
  check((isClosed||['pending','active'].includes(state))&&remote.due===t.due,
   '请核对任务时限与状态。','Check task deadline and state.')
  const owner=label(remote.owner,true),reason=label(remote.reason,false)
  check((state==='pending'?!owner:!!owner)&&(isClosed?validDate(remote.at):remote.at==null&&remote.cost==null),
   '云端执行记录不完整。','Incomplete team task record.')
  const at=isClosed?remote.at:null,cost=isClosed?amount(remote.cost):null
  const prior={state:t.state,owner:t.owner}
  write(r,{received:isClosed?Number(state==='done'):null,cost},'team',now)
  Object.assign(t,{version,cloudVersion:version,state,owner,at,reason})
  r.executionVersion++
  log(r,'sync','team',now,prior,reason)
  return true
 }
 function audit(b){
  const events=[],id=b.trial.id
  const header=['trial_id','recorded_at','id','arm','task_no','operation','source','revision','from','to','previous_owner',
    'owner','reason','due_utc','execution_utc','result_visible_utc','received','cost','outcome','damage','actual_fixed']
  const iso=ms=>ms==null?'':stamp(ms)
  for(const e of b.trial.execution?.history||[])
   events.push([id,e.at,'','','',e.op,'local','','','','','',e.reason||'','','','','','','','',e.to??''])
  for(const r of b.rows)for(const h of histories(r)||[]){
   events.push([id,h.at,r.id,r.arm,r.intervention?.no??'',h.op,h.source,h.version,h.from??'',h.to??'',
    h.previousOwner,h.owner,h.reason,iso(r.intervention?.due),iso(h.actionAt),iso(h.visibleAt),
    h.received??'',h.cost??'',h.outcome??'',h.damage??'',''])
  }
  return [header,...events.sort((a,b)=>a[1].localeCompare(b[1]))]
 }
 return {plan,init,edit,setFixed,fromCSV,fromOutcome,sync,audit}
})()
