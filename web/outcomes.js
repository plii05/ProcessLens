// A scored CSV stays temporary until a user explicitly starts tracking it.
// Tracked batches also own any trial ledger and its local reconciliation.
const RiskDesk=(()=>{
 const C=OutcomeCore,M=OutcomeMetrics,tr=(zh,en)=>english?en:zh
 const models={boston311:risk_boston311,scms:risk_scms,olist:risk_olist}
 const names={boston311:'Boston 311',scms:'SCMS',olist:'Olist'}
 const version='2.9.1'
 let batches=[],current=null,demo=null,tab=0,filter='all',term='',offset=0
 let generation=0,preview=null,proposal=null,notice='',selection=null
 const list=()=>demo?[demo,...batches]:batches
 const active=()=>current
 const simulated=()=>!!demo&&current===demo
 const openCount=()=>batches.reduce((n,b)=>n+b.rows.reduce((a,r)=>a+Number(!!r.task&&r.task.state!=='done'),0),0)
 function invalidate(){generation++;preview=null;proposal=null;selection=null;notice=''}
 function resetView(t=0){invalidate();tab=t;filter='all';term='';offset=0}
 function snapshot(){
  return {batches:structuredClone(batches),current:simulated()?null:current?.id||null}
 }
 function restore(state){
  resetView()
  demo=null
  batches=Array.isArray(state?.batches)?structuredClone(state.batches):[]
  // A saved settlement must stay tied to its original evidence. Never stamp
  // it with today's basis on reload, or implicitly clear a malformed entry
  // to the legacy no-supplement mode. Leave the original checkpoint intact.
  for(const b of batches){
   const e=b.trial?.execution
   if(e?.finance==null)continue
   try{e.finance=ValueCore.normalize(e.finance)}
   catch{
    const blank=()=>Object.fromEntries(ValueCore.fields.map(key=>[key,null]))
    e.finance={A:blank(),B:blank(),settled:false,basis:null}
   }
  }
  current=batches.find(b=>b.id===state?.current)||batches[0]||null
 }
 function choose(i){
  const b=list()[i]
  if(!b)return
  resetView();current=b;go(21)
 }
 function batchPage(){go(20);Industries.show(1)}
 function counts(b){
  let tasks=0,done=0,known=0,blocked=0
  for(const r of b.rows){
   if(r.task){tasks++;if(r.task.state==='done')done++}
   if(r.outcome)known++
   if(r.status==='overflow')blocked++
  }
  return {tasks,done,known,blocked}
 }
 function remember(r,e){
  r.explanation={expected:e.expected,sums:Array.from(e.sums),other:e.other,outOfRange:e.outOfRange}
 }
 function example(){
  if(!demo){
   const m=models.boston311,policy={method:'raw',threshold:25,cap:2,minutes:10,wage:60,loss:200,success:20}
   const input=Array.from({length:12},(_,i)=>{
    const day=i<6?'04':'05',h=String(8+i%6).padStart(2,'0'),urgent=i%6<3
    return {id:'DEMO-'+String(i+1).padStart(2,'0'),start:'2019-09-'+day+'T'+h+':00:00',
     due:urgent?'2019-09-'+day+'T'+String(+h+2).padStart(2,'0')+':00:00':'2019-09-16T17:00:00',...m.examples[urgent?0:1]}
   })
   const q=IndustryEngine.queue(m,input,policy).map(r=>({row:r,raw:r.raw,risk:r.risk,status:r.status}))
   const b=C.create('DEMO-311',m.id,policy,q)
   b.rows.forEach((r,i)=>{if(r.task)remember(r,IndustryEngine.explain(m,IndustryEngine.vector(m,input[i])))})
   demo=b
  }
  choose(0)
 }
 function pendingUsage(id){
  const used=new Map()
  for(const b of batches)if(b.model===id)for(const r of b.rows){
   if(r.status==='review'){const day=r.start.slice(0,10);used.set(day,(used.get(day)||0)+1)}
  }
  return used
 }
 function request(){
  invalidate()
  const m=Industries.model(),q=IndustryBatch.queue()
  if(!q.length)return
  const duplicate=batches.find(b=>C.sameCohort(b,m.id,q))
  if(duplicate){
   popup(tr('该批次已跟踪','Already tracked'),'<p>'+tr('本行业已存在相同编号集合。原评分、政策和处理记录将保留。','This set of IDs is already tracked. Its original scores, policy and history are retained.')+'</p><div class="toolrow">'+
    btn(tr('查看已有批次','Open existing batch'),'dlg.close();RiskDesk.choose('+list().indexOf(duplicate)+')','primary')+'</div>')
   return
  }
  const ids=new Set(q.map(x=>x.row.id))
  const overlap=batches.find(b=>b.model===m.id&&b.rows.some(r=>ids.has(r.id)))
  if(overlap){
   popup(tr('发现重复编号','Duplicate IDs'),'<p>'+tr('与已跟踪批次存在重复编号。请仅导入本行业尚未跟踪的记录。','Import only new IDs. One or more cases already exist in this industry.')+' '+esc(overlap.id)+'</p>')
   return
  }
  const policy={...Industries.settings()},id='PL-'+Date.now().toString(36).toUpperCase()+'-'+(batches.length+1)
  const batch=C.create(id,m.id,policy,q,new Date().toISOString(),pendingUsage(m.id))
  const {tasks,blocked}=counts(batch),delta=q.filter(x=>x.status==='review').length-tasks
  const parallel=ModelDesk.active(m.id)
  proposal={batch,q,source:IndustryBatch.revision(),policy:JSON.stringify(policy)}
  popup(tr('确认创建复核批次','Confirm review batch'),
   '<div class="block"><b>'+names[m.id]+' · '+q.length+tr(' 笔',' cases')+'</b><p>'+
   tr('生成复核任务 ','Review tasks ')+tasks+'　·　'+tr('名额已满 ','Over cap ')+blocked+'　·　'+tr('常规跟踪 ','Routine ')+(q.length-tasks-blocked)+'</p></div>'+
   '<p>'+tr('按本工作区同一行业已占用的每日名额调整，已完成的任务仍占用当天名额。','Daily slots already allocated in this workspace and industry count even after completion.')+'</p>'+
   (delta?'<p class="riskWarn">'+tr('较文件预览减少 ','Fewer slots than the file preview by ')+delta+tr(' 个复核名额。','.')+'</p>':'')+
   '<p>'+tr('确认后将保存所有匿名编号、起止时间、评分、分派策略和后续处理记录到本机工作区及其快照。请勿填写个人信息。','Save all anonymous IDs, dates, scores, routing policy and later decisions in this local workspace and snapshots. Do not enter personal data.')+'</p>'+
   (parallel?'<p>'+esc(parallel.id)+' · '+(batch.rows.every(r=>r.start.slice(0,10)>parallel.model.lastTestDay)?
    tr('将额外保存该版本的并行评分，原分派不变。','Parallel scores will be saved without changing routing.'):
    tr('存在与测试期重叠或更早的日期，本批不并行评分。','Earlier or overlapping dates. This batch will not receive parallel scores.'))+'</p>':'')+
   (tasks?'<label class="toggle"><input id="trackShap" type="checkbox" '+(tasks<=100?'checked':'')+'>'+tr('保留复核任务的 SHAP 贡献，大批次可能较慢','Keep SHAP contributions for review tasks. Large batches may take longer.')+'</label>':'')+
   '<p role="status" id="trackError"></p><div class="toolrow">'+btn(tr('确认跟踪','Confirm tracking'),'RiskDesk.accept(this)','primary')+btn(tr('取消','Cancel'),'RiskDesk.cancel()','tiny')+'</div>')
 }
 function cancel(){invalidate();dlg.close()}
 async function accept(button){
  const p=proposal
  if(!p||p.busy)return
  const valid=()=>proposal===p&&p.source===IndustryBatch.revision()&&Industries.model().id===p.batch.model&&JSON.stringify(Industries.settings())===p.policy
  const progress=$('#trackError')
  if(!valid()){progress.textContent=tr('数据或参数已变更，请重新预览。','Inputs changed. Preview again.');return}
  p.busy=true
  if(button)button.disabled=true
  const b=p.batch,shap=$('#trackShap')
  if(shap)shap.disabled=true
  try{
   if(shap?.checked){
    let n=0,last=Date.now()
    const total=counts(b).tasks
    for(let i=0;i<b.rows.length;i++)if(b.rows[i].task){
     remember(b.rows[i],Industries.score(p.q[i].row,true));n++
     if(Date.now()-last>=40){
      progress.textContent='SHAP · '+n+' / '+total
      await new Promise(resolve=>setTimeout(resolve,0))
      if(!valid()||dlg.open===false)return
      last=Date.now()
     }
    }
   }
   if(!valid())return
   ModelDesk.attach(b);batches.unshift(b);current=b;resetView();dlg.close();go(21);persist()
  }catch(e){
   if(proposal!==p)return
   progress.textContent=tr('创建未完成，请取消后重新操作。','Batch not created. Cancel and retry.')
  }
 }
 function remove(){
  if(!current)return
  if(!confirmUI(tr('移除当前批次及其处理记录和实验？依赖该批次的模型将失效。已创建的手动快照保留副本。','Remove the batch, history and trial? Dependent models will become inactive. Copies in existing manual snapshots will remain.')))return
  if(simulated())demo=null
  else batches=batches.filter(b=>b!==current)
  resetView();current=batches[0]||demo||null;render();persist()
 }
 function show(i){
  resetView(i);render()
 }
 function open(i){
  if(!current?.rows[i])return
  selection={batch:current,row:current.rows[i]}
  popup(tr('处理记录','Case record'),OutcomeUI.detail(current,selection.row,simulated(),tab===0))
 }
 function selected(){return selection?.batch===current?selection.row:null}
 function completeEdit(){
  selection=null;preview=null;generation++;notice='';dlg.close();render();persist()
 }
 function update(state){
  const r=selected()
  if(!r)return
  try{C.transition(current,r.id,state,$('#riskOwner').value,$('#riskAction').value)}
  catch(e){$('#taskIssue').textContent=e.message;return}
  completeEdit()
 }
 function record(){
  const r=selected(),label=$('#actualLabel').value
  if(!r)return
  if(!label||label===r.outcome){$('#outcomeIssue').textContent=tr('请选择新的实际结果。','Choose a new outcome.');return}
  if(r.outcome&&!confirmUI(tr('更正已有结果？旧值将保留在变更记录中。','Correct this outcome? History retains the old value.')))return
  try{C.single(current,r.id,label)}
  catch(e){$('#outcomeIssue').textContent=e.message;return}
  completeEdit()
 }
 function template(){
  if(current)csvOut(current.id+'-outcomes.csv',[['batch_id','id','outcome'],...current.rows.map(r=>[current.id,r.id,r.outcome||''])])
 }
 function demoLabels(){
  if(!simulated())return
  generation++
  reviewCSV('batch_id,id,outcome\n'+demo.rows.map((r,i)=>[demo.id,r.id,[0,2,6,7,10].includes(i)?'late':'ontime'].join(',')).join('\n'))
 }
 function reviewCSV(text){
  preview=null;notice=''
  if(!current)return
  try{preview=C.preview(current,text)}
  catch(e){notice=e.message}
  render()
 }
 async function load(input){
  const file=input.files?.[0]
  if(!file||!current)return
  const token=++generation,b=current
  input.value='';preview=null
  try{
   if(file.size>2000000)throw Error(tr('文件大小上限为 2 MB。','File size limit is 2 MB.'))
   const text=await file.text()
   if(token!==generation||b!==current||page!==21)return
   reviewCSV(text)
  }catch(e){if(token===generation&&b===current){notice=e.message;render()}}
 }
 function apply(){
  if(!preview||!current)return
  try{
   const n=C.apply(current,preview)
   resetView(2)
   notice=tr('已更新 '+n+' 笔结果。','Updated '+n+' outcomes.')
   render();persist()
  }catch(e){preview=null;notice=e.message;render()}
 }
 function upload(){
  if(!current){batchPage();return}
  show(1)
  $('#actualFile')?.click()
 }
 function report(){
  if(!current)return
  const b=current
  save(b.id+'-evaluation.json',JSON.stringify({batch_id:b.id,version:b.version,created:b.created,model:b.model,simulated:simulated(),
   policy:b.policy,priorUsage:b.priorUsage,interventionTrial:b.trial?.id||null,parallel:ModelDesk.compare(b),workload:counts(b),metrics:M.evaluate(b,models[b.model]),
   interpretation:'Metrics on known outcomes only. Review completion does not establish prevention or causal savings.'},null,2))
 }
 function download(){
  if(!current)return
  const b=current
  exportRecords(b.id+'-tracking.csv',b.rows.map(r=>({batch_id:b.id,model:b.model,version:b.version,simulated:simulated(),id:r.id,start:r.start,due:r.due,
   raw:r.raw,risk:r.risk,parallel_model:b.parallel?.id||'',parallel_risk:r.parallel??'',trial_arm:r.arm||'',method:b.policy.method,threshold_pct:b.policy.threshold,daily_cap:b.policy.cap,status:r.status,
   review_state:r.task?.state||'',owner:r.task?.owner||'',action:r.task?.action||'',outcome:r.outcome||''})))
 }
 function audit(){
  if(!current)return
  const entries=current.rows.flatMap(r=>[
   ...(r.task?.history||[]).map(h=>[h.at,r.id,'task',h.from,h.to,h.owner,h.action]),
   ...r.outcomeHistory.map(h=>[h.at,r.id,'outcome',h.from||'',h.to,'',h.source])
  ]).sort((a,b)=>a[0].localeCompare(b[0]))
  csvOut(current.id+'-history.csv',[['batch_id','timestamp','id','kind','from','to','owner','action_or_source'],...entries.map(r=>[current.id,...r])])
 }
 function view(){
  return OutcomeUI.view({current,batches:list(),simulated:simulated(),tab,filter,term,offset,notice,preview,models,names,counts})
 }
 return {view,snapshot,restore,active,tracked:()=>batches.slice(),openCount,example,choose,request,accept,cancel,remove,show,open,update,record,template,load,
  demoLabels,apply,upload,report,download,audit,batchPage,
  search(f){term=f.elements.searchText.value.trim();filter=f.elements.scope.value;offset=0;render()},
  move(n){offset=Math.max(0,offset+n);render()},
  leave(){invalidate()},
  closeDialog(){proposal=null;selection=null},
  openBatch(id){
   const i=list().findIndex(b=>b.id===id)
   if(i>=0)choose(i)
   else if(batches.length)choose(list().indexOf(batches[0]))
   else go(21)
  },
  openTracked(){if(batches.length&&simulated())choose(1);else go(21)},
  board(){
   const n=openCount()
   return '<div class="decisionStrip"><div><b>'+tr('预警复核','Risk reviews')+'</b><p>'+tr('已跟踪批次 ','Tracked batches ')+batches.length+' · '+tr('未完成任务 ','Open tasks ')+n+'</p></div>'+
    (demo&&batches.length?btn(tr('打开模拟批次','Open demo'),'RiskDesk.example()','tiny'):'')+
    btn(tr('查看预警复核','View risk reviews'),'RiskDesk.openTracked()','secondary')+'</div>'
  }}
})()
