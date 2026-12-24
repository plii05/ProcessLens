// Only a new, untouched tracking batch can be enrolled. A and B both keep
// standard review. B receives one additional, explicitly specified intervention.
const TrialLog=(()=>{
 const tr=(zh,en)=>typeof english!=='undefined'&&english?en:zh
 const fail=(zh,en)=>{throw Error(tr(zh,en))}
 const columns=['trial_id','id','arm','outcome','received','cost','damage']
 const fields=columns.slice(3),pending=new WeakMap()
 const pristine=b=>!!b&&!b.demo&&!b.trial&&b.rows.length>=2&&b.rows.every(r=>r.arm==null&&fields.every(k=>r[k]==null)&&
   !r.outcomeHistory.length&&(!r.task||r.task.state==='pending'&&!r.task.history.length))
 function plan(b,o){
  if(!pristine(b))fail('请使用至少两笔、尚未开始复核和回填的全新批次。','Use at least two fresh cases before any review or outcome entry.')
  if(typeof o.action!=='string'||!o.action.trim()||o.action.trim().length>100)
   fail('请用 1 至 100 个字符说明额外干预措施。','Describe the additional action in 1–100 characters.')
  const design=TrialCore.design(o.baseline,o.mde)
  const trial={id:'T-'+b.id,seed:o.seed,action:o.action.trim(),baseline:o.baseline,mde:o.mde,planned:design.total,loss:o.loss,fixed:o.fixed}
  if(![o.loss,o.fixed].every(x=>Number.isFinite(x)&&x>=0&&x<=1e9))fail('金额须在 0 至 10 亿之间。','Use amounts from zero to one billion.')
  if(!Number.isInteger(o.seed)||o.seed<1||o.seed>4294967295)fail('请输入 1 至 4294967295 的整数种子。','The seed must be an integer from 1 to 4294967295.')
  return trial
 }
 function lock(b,options){
  const trial=plan(b,options)
  const assigned=TrialCore.assign(b.rows.map(({id,raw})=>({id,raw})),trial.seed)
  trial.created=new Date().toISOString()
  b.trial=trial
  for(const [i,r] of b.rows.entries())Object.assign(r,{arm:assigned[i].arm,received:null,cost:null,damage:null,trialHistory:[]})
 }
 function template(b){
  return [columns,...b.rows.map(r=>[b.trial.id,r.id,r.arm,...fields.map(k=>r[k]??'')])]
 }
 // Changing a known outcome invalidates a loss recorded for the old outcome.
 // Keep the previous figure auditable, including corrections from the review tab.
 function invalidateLoss(row,at){
  if(row.arm&&row.damage!=null){
   row.trialHistory.push({at,field:'damage',from:row.damage,to:null})
   row.damage=null
  }
 }
 const stateOf=r=>[r.id,r.arm,r.raw,r.executionVersion,r.outcomeHistory.length,r.trialHistory.length,...fields.map(k=>r[k])]
 function preview(b,text){
  if(!b.trial||b.demo)fail('当前实验不可修改。','This trial cannot be edited.')
  if(typeof text!=='string'||text.length>2000000)fail('文件过大。','File too large.')
  let incoming
  try{incoming=csv(text,columns)}catch{fail('请使用实验清单原表头及 UTF-8 编码。','Retain the trial template headers and UTF-8 encoding.')}
  if(incoming.length<1||incoming.length>5000)fail('每次需导入 1 至 5,000 条记录。','Import 1 to 5,000 rows.')
  const rows=new Map(b.rows.map(r=>[r.id,r])),seen=new Set(),changes=[]
  let corrections=0
  incoming.forEach(([trial,id,arm,outcome,received,cost,damage],i)=>{
   const r=rows.get(id)
   const bad=(zh,en)=>fail('第 '+(i+1)+' 条 · '+zh,'Record '+(i+1)+' · '+en)
   if(trial!==b.trial.id||!r||r.arm!==arm)bad('实验、编号或分组不匹配。','Wrong trial, case ID or assignment.')
   if(seen.has(id))bad('重复编号。','Duplicate case ID.')
   seen.add(id)
   if(!['','late','ontime'].includes(outcome)||!['','0','1'].includes(received))bad('实际结果或干预状态无效。','Invalid outcome or treatment indicator.')
   for(const val of [cost,damage])if(val!==''&&(!/^\d+(?:\.\d{1,2})?$/.test(val)||+val>1e9))bad('请填写非负金额，最多两位小数。','Use nonnegative amounts with up to two decimal places.')
   const next={outcome:outcome||r.outcome,received:received===''?r.received:+received,cost:cost===''?r.cost:+cost,
    damage:damage===''?(outcome&&outcome!==r.outcome?null:r.damage):+damage}
   if(next.damage!==null&&(!next.outcome||next.outcome==='ontime'&&next.damage!==0))
    bad('损失需关联实际结果，按时的损失必须为零。','Loss requires an outcome and must be zero for on-time cases.')
   const diff=fields.filter(k=>r[k]!==next[k])
   if(!diff.length)return
   if(r.arm==='B'&&b.trial.execution?.link&&diff.some(k=>k==='cost'||k==='received'))
    bad('B 组执行情况和成本已由团队管理，请留空并到团队任务中核对。','B exposure and cost come from Team. Leave them blank and check the shared board.')
   const correction=diff.some(k=>r[k]!=null)
   if(correction)corrections++
   changes.push(Object.freeze({id,arm,next:Object.freeze(next),correction,diff:Object.freeze(diff),before:Object.freeze(Object.fromEntries(fields.map(k=>[k,r[k]])))}))
  })
  const result=Object.freeze({changes:Object.freeze(changes),corrections,skipped:incoming.length-changes.length})
  pending.set(result,{b,trial:b.trial,link:b.trial.execution?.link,revisions:b.rows.map(stateOf)})
  return result
 }
 function apply(b,update){
  const state=pending.get(update)
  if(!state||state.b!==b||b.trial!==state.trial||state.link!==b.trial.execution?.link||b.rows.length!==state.revisions.length||
     b.rows.some((r,i)=>stateOf(r).some((v,k)=>v!==state.revisions[i][k])))
    fail('预览已过期，请重新导入。','Preview expired. Import again.')
  const now=new Date().toISOString(),rows=new Map(b.rows.map(r=>[r.id,r]))
  for(const {id,next,diff} of update.changes){
   const r=rows.get(id)
   for(const field of diff){
    const h={at:now,from:r[field],to:next[field]}
    if(field==='outcome')r.outcomeHistory.push({...h,source:'trial-csv'})
    else r.trialHistory.push({...h,field})
    r[field]=next[field]
   }
   if(typeof Intervention!=='undefined')Intervention.fromCSV(r,diff,now)
  }
  pending.delete(update)
  return update.changes.length
 }
 function audit(b){
  const rows=b.rows.flatMap(r=>[...(r.trialHistory||[]),...r.outcomeHistory.map(h=>({...h,field:'outcome'}))]
   .map(h=>[b.trial.id,h.at,r.id,r.arm,h.field,h.from??'',h.to??'']))
  return [['trial_id','timestamp','id','arm','field','from','to'],...rows.sort((a,b)=>a[1].localeCompare(b[1]))]
 }
 return {pristine,plan,lock,template,preview,apply,invalidateLoss,audit}
})()
