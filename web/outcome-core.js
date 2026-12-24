// Track only explicit, local review batches. A task decision is never an outcome.
const OutcomeCore=(()=>{
 const tr=(zh,en)=>typeof english!=='undefined'&&english?en:zh
 const fail=(zh,en)=>{throw Error(tr(zh,en))}
 const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(id)
 const validScore=p=>Number.isFinite(p)&&p>=0&&p<=1
 const validOutcome=v=>v==='late'||v==='ontime'
 const models=['boston311','scms','olist']
 const limits={threshold:100,cap:10000,minutes:1440,wage:100000,loss:1000000,success:100}
 const clock=()=>new Date().toISOString()
 function timestamp(now){
  if(typeof now!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(now)||!Number.isFinite(Date.parse(now)))
   fail('操作时间无效。','Invalid operation time.')
  try{IndustryEngine.stamp(now.slice(0,19),true)}catch{fail('操作时间无效。','Invalid operation time.')}
  return now
 }
 function copyPolicy(policy){
  if(!['raw','platt','isotonic'].includes(policy?.method))fail('评分方式无效。','Invalid scoring method.')
  const result={method:policy.method}
  for(const [key,max] of Object.entries(limits)){
   const v=policy[key]
   if(!Number.isInteger(v)||v<0||v>max)fail('无效的策略参数 · '+key,'Invalid policy setting · '+key)
   result[key]=v
  }
  return result
 }
 function create(id,model,settings,queue,now=clock(),priorUsage=new Map()){
  if(!validId(id)||!models.includes(model))fail('批次编号或行业无效。','Invalid batch ID or industry.')
  if(!Array.isArray(queue)||!queue.length||queue.length>5000)fail('每批限 1 至 5,000 条。','Use 1 to 5,000 cases per batch.')
  const created=timestamp(now),policy=copyPolicy(settings),seen=new Set()
  const prior={}
  if(typeof priorUsage?.get!=='function')fail('历史名额记录无效。','Invalid previous usage.')
  let previous='',used=0,reserved=0
  const rows=queue.map((entry,i)=>{
   const {row,raw,risk}=entry||{}
   const bad=(zh,en)=>fail('数据行 '+(i+1)+' · '+zh,'Record '+(i+1)+' · '+en)
   if(!validId(row?.id)||seen.has(row.id))bad('编号无效或重复。','Invalid or duplicate ID.')
   seen.add(row.id)
   const {start,due}=row
   try{
    IndustryEngine.stamp(start,model!=='scms')
    IndustryEngine.stamp(due,model==='boston311')
   }catch{bad('日期格式错误。','Invalid date.')}
   // Olist deadlines are inclusive calendar days even for a late evening dispatch.
   if(start<previous||due<(model==='olist'?start.slice(0,10):start))bad('时间顺序错误。','Invalid deadline or start order.')
   if(!validScore(raw)||!validScore(risk)||(policy.method==='raw'&&risk!==raw))bad('评分无效。','Invalid score.')
   const day=start.slice(0,10)
   if(day!==previous.slice(0,10)){
    used=0
    const count=priorUsage.get(day)
    reserved=count===undefined?0:count
    if(!Number.isSafeInteger(reserved)||reserved<0)bad('历史名额记录无效。','Invalid previous usage.')
    if(reserved)prior[day]=reserved
   }
   previous=start
   // Check the standalone queue first. Apply the existing reservations only to
   // the saved decision, without changing the caller's scores or the daily cap.
   const expected=risk<policy.threshold/100?'routine':used>=policy.cap?'overflow':'review'
   if(entry.status!==expected)bad('分派与当前策略不符，请重新计算。','Queue and policy disagree. Recalculate before tracking.')
   const status=expected==='review'&&used>=policy.cap-reserved?'overflow':expected
   if(expected==='review')used++
   // Do not retain extra CSV fields, example features, caller-owned objects or labels.
   const task=status==='review'?{state:'pending',owner:'',action:'',history:[]}:null
   return {id:row.id,start,due,raw,risk,status,task,outcome:null,outcomeHistory:[]}
  })
  return {id,model,version:'2.9.0',created,policy,priorUsage:prior,rows}
 }
 // Reordering a CSV, switching calibrators or changing staffing does not create new cases.
 function sameCohort(batch,model,queue){
  if(batch?.model!==model||!Array.isArray(queue)||batch.rows.length!==queue.length)return false
  const ids=new Set(batch.rows.map(row=>row.id))
  return queue.every(item=>ids.delete(item?.row?.id))&&ids.size===0
 }
 function find(batch,id){
  const row=batch.rows.find(r=>r.id===id)
  if(!row)fail('本批次没有该编号。','Unknown case ID for this batch.')
  return row
 }
 function transition(batch,id,state,owner,action='',now=clock()){
  const {task}=find(batch,id)
  if(!task)fail('本笔未分配复核任务。','This case has no review task.')
  const from=task.state
  if(!(state==='active'&&['pending','active','done'].includes(from)||state==='done'&&['pending','active'].includes(from)))
   fail('任务状态已变化，请重新打开任务。','This transition is unavailable. Reopen the task and check its status.')
  if(typeof owner!=='string'||!owner.trim()||owner.trim().length>80)fail('请填写负责人，最多 80 个字符。','Enter an owner, up to 80 characters.')
  if(typeof action!=='string'||action.trim().length>500)fail('处理记录最多 500 个字符。','Use up to 500 characters for the review note.')
  owner=owner.trim();action=action.trim()
  if((state==='done'||from==='done')&&!action)fail('完成或重新打开任务时请填写处理说明。','A note is required when completing or reopening a task.')
  if(from===state&&owner===task.owner&&action===task.action)return task
  const event={at:timestamp(now),from,to:state,owner,action}
  task.history.push(event)
  Object.assign(task,{state,owner,action})
  return task
 }

 // The preview holds no mutable reference to the batch. Bind the original batch and
 // row revisions privately so that later edits, even A → B → A, cannot be overwritten.
 const previews=new WeakMap()
 function preview(batch,text){
  if(typeof text!=='string'||text.length>2000000)fail('请使用不超过 2 MB 的结果 CSV。','Use a results CSV up to 2 MB.')
  let data
  try{data=csv(text,['batch_id','id','outcome'])}
  catch{fail('请检查 CSV 表头 batch_id,id,outcome、列数、引号和 UTF-8 编码。','Check CSV headers batch_id,id,outcome, column counts, quotes and UTF-8 encoding.')}
  if(!data.length||data.length>5000)fail('每次导入 1 至 5,000 条结果。','Import 1 to 5,000 result rows.')
  const rows=new Map(batch.rows.map(r=>[r.id,r])),seen=new Set(),checks=[],changes=[]
  let unchanged=0,skipped=0,corrections=0
  data.forEach(([batchId,id,to],i)=>{
   const bad=(zh,en)=>fail('数据行 '+(i+1)+' · '+zh,'Record '+(i+1)+' · '+en)
   if(batchId!==batch.id)bad('批次编号不符。','Wrong batch ID.')
   if(!rows.has(id))bad('本批次没有该编号。','Unknown case ID.')
   if(seen.has(id))bad('编号重复。','Duplicate case ID.')
   seen.add(id)
   if(!to){skipped++;return}
   if(!validOutcome(to))bad('outcome 仅可填 late 或 ontime。','Use late or ontime for outcome.')
   const row=rows.get(id),from=row.outcome
   checks.push({id,from,revision:row.outcomeHistory.length})
   if(from===to){unchanged++;return}
   if(from!==null)corrections++
   changes.push(Object.freeze({id,from,to}))
  })
  const result=Object.freeze({changes:Object.freeze(changes),unchanged,skipped,corrections})
  previews.set(result,{batch,checks})
  return result
 }
 function write(row,to,source,at){
  if(row.outcome===to)return 0
  if(row.arm)TrialLog.invalidateLoss(row,at)
  row.outcomeHistory.push({at,from:row.outcome,to,source})
  row.outcome=to
  if(row.arm&&typeof Intervention!=='undefined')Intervention.fromOutcome(row,at)
  return 1
 }
 function apply(batch,plan,now=clock()){
  const saved=previews.get(plan)
  const stale=()=>fail('批次或结果已变化，请重新导入并预览。','Batch or outcomes changed. Import and preview again.')
  if(!saved||saved.batch!==batch)stale()
  const at=timestamp(now),rows=new Map(batch.rows.map(r=>[r.id,r]))
  for(const {id,from,revision} of saved.checks){
   const row=rows.get(id)
   if(!row||row.outcome!==from||row.outcomeHistory.length!==revision)stale()
  }
  for(const {id,to} of plan.changes)write(rows.get(id),to,'csv',at)
  previews.delete(plan)
  return plan.changes.length
 }
 function single(batch,id,outcome,now=clock()){
  if(!validOutcome(outcome))fail('请选择逾期或按时。','Choose late or on time.')
  return write(find(batch,id),outcome,'manual',timestamp(now))
 }
 return {create,sameCohort,transition,preview,apply,single}
})()
