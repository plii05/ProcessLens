// Execution, outcomes and exposure all use the same local case object.
// Practice records never enter the tracked batch store or the team API.
const ActionDesk=(()=>{
 const {tr,number,rate,money,original,stats,note,section,stamp}=StudyUI
 const I=Intervention
 const who=()=>TrialDesk.selected()
 const time=ms=>ms!=null&&Number.isFinite(+ms)?stamp(new Date(+ms).toISOString()):'—'
 const fieldTime=(name,label,ms=Date.now())=>'<label>'+label+' (UTC)<input name="'+name+'" type="datetime-local" required step="1" value="'+new Date(ms??Date.now()).toISOString().slice(0,19)+'"></label>'
 const amount=(name,label,v)=>'<label>'+label+'<input name="'+name+'" type="number" min="0" max="1000000000" step="0.01" value="'+(v??'')+'" placeholder="0.00"></label>'
 const openTask=j=>j&&['active','pending'].includes(j.state)
 const expired=(j,now=Date.now())=>openTask(j)&&j.due<now
 const missing=r=>r.outcome==null||r.cost==null||r.received==null||r.damage==null
 const lab=b=>!!b?.practice
 const labels={
  pending:['待认领','Unclaimed'],active:['处理中','In progress'],done:['已执行','Delivered'],skipped:['未执行','Skipped'],failed:['执行失败','Failed'],
  claim:['认领','Claim'],transfer:['转派','Transfer'],reopen:['重新打开','Reopen'],receipt:['实际干预','Exposure'],outcome:['结果','Outcome'],sync:['同步','Sync'],
  unreachable:['无法联系','Unreachable'],capacity:['产能不足','Capacity'],declined:['拒绝','Declined'],technical:['技术异常','Technical issue'],ineligible:['不适用','Ineligible'],other:['其他','Other'],correction:['更正','Correction'],unreported:['未报告原因','Reason unknown']
 }
 const label=k=>Object.hasOwn(labels,k)?tr(...labels[k]):esc(k||'—')
 const status=j=>tag(label(j.state),openTask(j)?'blue':j.state==='done'?'':'warm')
 const when=s=>s?Date.parse(s+'Z'):NaN
 function fields(){
  return '<div class="ixCapacity"><h3>'+tr('额外干预产能','Capacity for additional work')+'</h3><p>'+
   tr('按每个开始日单独核对本批次。请先扣除常规复核和其他批次已占用的工时。','Checked by start date for this batch. Deduct standard reviews and other workloads first.')+'</p>'+
   '<div class="studyFields"><label>'+tr('每天最多执行（笔）','Daily case limit')+'<input required name="cap" type="number" min="1" max="10000" value="50"></label>'+
   '<label>'+tr('每笔耗时（分钟）','Minutes per case')+'<input name="minutes" required type="number" min="1" max="1440" value="8"></label>'+
   '<label>'+tr('每天可用总工时','Available hours per day')+'<input name="hours" required type="number" min="0.01" step="0.01" max="120000" value="8"></label>'+
   '<label>'+tr('本机负责人','Local lead')+'<input required name="lead" maxlength="80" placeholder="'+tr('班组或代号','Team or alias')+'"></label>'+
   amount('actualFixed',tr('本次实际固定投入（元）','Actual trial fixed cost (¥)'),null)+
   '<p>'+tr('尚未结算请留空。确认没有固定投入时填 0。','Leave blank until settled. Enter 0 for no fixed cost.')+'</p></div>'+
   '<div id="ixPlan" role="status"></div></div>'
 }
 function options(x,seed){
  return {cap:x.cap.valueAsNumber,minutes:x.minutes.valueAsNumber,hours:x.hours.valueAsNumber,owner:x.lead.value.trim(),
   actualFixed:x.actualFixed.value===''?null:x.actualFixed.valueAsNumber,seed}
 }
 function estimate(b,x){
  if(!b||!x.cap)return
  const el=$('#ixPlan')
  if(!el)return
  try{
   const p=I.plan(b,options(x,x.seed?.valueAsNumber??b.trial?.seed))
   const days=p.days.filter(r=>r.required>r.available)
   el.innerHTML=note(tr('预计 B 组 '+number(p.projected)+' 笔，每天最多 '+number(p.daily)+' 笔。','Expected B cases '+number(p.projected)+'. Daily capacity '+number(p.daily)+'. ')+
    (p.ok?tr('各日均可覆盖。','All days covered.'):tr('有 '+days.length+' 天产能不足，请先调整招募批次或增加人手。',days.length+' days over capacity. Reduce enrollment or add staff before allocation.')),!p.ok)+
     (days.length?table(tr('开始日|预留件数|可执行|缺口','Start date|Reserve|Capacity|Shortfall'),days.slice(0,5).map(d=>[esc(d.day),d.required,d.available,d.required-d.available])):'')
  }catch(e){el.textContent=e.message}
 }
 function setup(b,f,seed){
  const o=options(f.elements,seed),p=I.plan(b,o)
  if(!o.owner)throw Error(tr('请填写本批负责人。','Enter a lead.'))
  if(!p.ok)throw Error(tr('产能不足，尚未锁定分组。请核对每日件数和工时。','Allocation paused. Check daily slots and hours.'))
  return o
 }
 function attach(f){
  const b=who()
  if(b.demo||b.trial.execution)return
  try{I.init(b,setup(b,f,b.trial.seed));render();persist()}catch(e){$('#ixAttach').textContent=e.message}
 }
 function decorate(b){
  // Only decorate the reproducible synthetic example; never infer action
  // times from legacy imported outcomes.
  b.trial.execution={actualFixed:500,owner:'Demo',minutes:8,hours:80,cap:500}
  let no=0
  for(const r of b.rows)if(r.arm==='B')r.intervention={no:++no,state:r.received?'done':'skipped',owner:'Demo',reason:r.received?'':'unreported',at:null,due:null,history:[],version:0}
  return b
 }
 function sandbox(){
  const now=Date.now(),dt=n=>new Date(n).toISOString().slice(0,19)
  const rows=Array.from({length:1000},(_,i)=>({id:'DEMO-'+String(i+1).padStart(4,'0'),start:dt(now-3600000),due:dt(now+(i%10===0?-15:120)*60000),raw:.3,risk:.3,
   status:i<50?'review':'overflow',task:i<50?{state:'pending',owner:'',action:'',history:[]}:null,outcome:null,outcomeHistory:[]}))
  const b={id:'SIM-OPS',model:'boston311',rows,policy:{cap:50,threshold:25}}
  TrialLog.lock(b,{baseline:.2,mde:.08,seed:20261223,loss:200,fixed:500,action:'contact'})
  I.init(b,{owner:'Demo',seed:b.trial.seed,cap:500,hours:75,minutes:8,actualFixed:500})
  return Object.assign(b,{demo:true,practice:true})
 }
 function simulate(){
  const b=who()
  if(!lab(b)||b.simulated||!confirmUI(tr('保留手动录入，模拟其余执行和结果？仅用于演练。','Keep manual entries and simulate the remaining cases for practice?')))return
  let seed=7357
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const at=Date.now()-2000
  for(const r of b.rows){
   const update=o=>I.edit(b,r.id,{...o,version:r.executionVersion||0})
   const j=r.intervention,dose=random(),noise=random(),loss=Math.round(100+200*random()),base=2+Math.floor(3*random())
   if(openTask(j)){
    const op=dose<.9?'done':dose<.95?'failed':'skipped'
    if(j.state==='pending')update({op:'claim',owner:'Demo'})
    update({op,owner:j.owner||'Demo',reason:op==='done'?'':op==='failed'?'unreachable':'capacity',at,cost:base+(op==='done'?8:op==='failed'?3:0)})
   }else if(!j&&r.received==null)update({op:'receipt',received:Number(dose<.05),cost:base+(dose<.05?8:0),at})
   if(!r.outcome){
    const late=noise<(r.received?.11:.21)
    update({op:'outcome',outcome:late?'late':'ontime',damage:late?loss:0,visibleAt:Date.now()})
   }
  }
  b.simulated=true;TrialDesk.show(2)
 }
 let filter='B',offset=0,query='',ref=null,editing=null
 function reset(){filter='B';offset=0;query='';ref=null;editing=null}
 function select(k){filter=k;offset=0;render()}
 function search(value){query=value.trim().toLowerCase();offset=0;render()}
 function move(n){offset=Math.max(0,offset+n);render()}
 function fixed(form){
  const b=who()
  if(b.demo&&!b.practice)return
  try{
   const x=form.elements
   I.setFixed(b,x.amount.value===''?null:x.amount.valueAsNumber,x.reason.value.trim())
   render();if(!b.demo)persist()
  }catch(e){$('#ixFixedError').textContent=e.message}
 }
 function settlement(b){
  if(!b.trial.execution||b.demo&&!lab(b))return ''
  return '<details class="ixFixed"><summary>'+tr('核对本次固定投入','Check trial fixed cost')+' · '+money(b.trial.execution.actualFixed)+'</summary><form onsubmit="event.preventDefault();ActionDesk.fixed(this)"><div class="studyFields">'+
   amount('amount',tr('实际固定投入（元）','Actual fixed spend (¥)'),b.trial.execution.actualFixed)+
   '<label>'+tr('变更原因','Reason for change')+'<input name="reason" maxlength="100" required></label><div><button type="submit" class="secondary">'+tr('更新记录','Update amount')+'</button></div></div><div id="ixFixedError" role="alert"></div></form></details>'
 }
 function summary(b){
  const js=b.rows.map(r=>r.intervention).filter(Boolean),regular=b.rows.filter(r=>r.task).length
  const pending=js.filter(openTask).length,overdue=js.filter(j=>expired(j)).length
  const cross=b.rows.filter(r=>r.arm==='A'&&r.received===1).length
  const done=js.filter(j=>j.state==='done').length
  return {regular,assigned:js.length,closed:js.length-pending,delivered:done,open:pending,overdue,
   failed:js.filter(j=>j.state==='failed').length,skipped:js.filter(j=>j.state==='skipped').length,crossovers:cross,unreconciled:b.rows.filter(missing).length}
 }
 function view(b){
  const x=b.trial.execution
  if(!x)return section(tr('为已分组批次补建任务','Set up tasks for an existing trial'),
   note(tr('保留原分组与已有回填。历史记录没有时间的部分会保留为空。','Preserve assignments and recorded values. Unknown historical times stay blank.'))+
   '<form oninput="ActionDesk.estimate(TrialDesk.selected(),this.elements)" onsubmit="event.preventDefault();ActionDesk.attach(this)">'+fields()+
   '<button class="primary" type="submit">'+tr('核对产能并建立任务','Confirm capacity and create tasks')+'</button><p id="ixAttach" role="alert"></p></form>')
  if(ref!==b){reset();ref=b}
  const s=summary(b),live=!b.demo||lab(b),js=b.rows
  const checks={B:r=>r.arm==='B',open:r=>openTask(r.intervention),late:r=>expired(r.intervention),exceptions:r=>['skipped','failed'].includes(r.intervention?.state),
   A:r=>r.arm==='A',cross:r=>r.arm==='A'&&r.received===1,gaps:missing}
  const names={B:['B 组任务','B tasks'],open:['待处理','Open'],late:['已逾期','Overdue'],exceptions:['未执行与失败','Skipped or failed'],A:['A 组记录','Control A'],cross:['交叉执行','Crossovers'],gaps:['待补数据','Missing data']}
  const indexes=js.map((r,i)=>i).filter(i=>checks[filter](js[i])&&(!query||js[i].id.toLowerCase().includes(query)||js[i].intervention?.owner?.toLowerCase().includes(query)))
  if(offset>=indexes.length)offset=Math.max(0,Math.floor((indexes.length-1)/12)*12)
  const end=Math.min(offset+12,indexes.length)
  const trButtons=Object.keys(checks).map(k=>btn(tr(...names[k])+' '+js.filter(checks[k]).length,"ActionDesk.select('"+k+"')",filter===k?'chosen':'')).join('')
  const body=indexes.slice(offset,end).map(i=>{
   const r=js[i],j=r.intervention
   return [original(r.id)+(j?' · #'+j.no:'')+'<br>'+tag(r.arm,'blue'),
    j?status(j)+(j.reason?'<br><small>'+label(j.reason)+'</small>':''):r.received===1?tag(tr('已交叉','Crossover'),'warm'):r.received===0?tr('常规','Standard'):'—',
    j?original(j.owner||'—')+'<br><small>'+time(j.due)+'</small>'+(expired(j)?tag(tr('已逾期','Overdue'),'warm'):''):'—',
    money(r.cost)+' / '+money(r.damage),r.outcome==='late'?tr('逾期','Late'):r.outcome==='ontime'?tr('按时','On time'):'—',
    btn(live?tr('处理与回填','Manage'):tr('查看','Inspect'),'ActionDesk.open('+i+')','tiny')]
  })
  const hint=x.link?note(tr('此批次已关联团队任务。请在团队协作中执行并取回进度，再核对结果和损失。','Linked to a team board. Pull the latest execution records there, then review outcomes and losses.'),true):''
  return '<section class="studyCard ixPanel"><div class="row"><h2>'+tr('干预执行台','Intervention queue')+'</h2><div class="row">'+
   (!b.demo?btn(x.link?tr('前往团队同步','Team sync'):tr('共享到团队','Share with team'),'DispatchDesk.enter()','secondary'):'')+
   btn(tr('执行明细 CSV','Task CSV'),'ActionDesk.exportRows()','tiny')+btn(tr('操作记录 CSV','History CSV'),'ActionDesk.audit()','tiny')+'</div></div>'+
   '<div id="ixStats">'+stats([[tr('常规复核','Standard reviews'),number(s.regular),tr('沿用原队列','Separate queue')],[tr('B 组额外任务','Extra B tasks'),number(s.assigned),tr('已执行 ','Delivered ')+s.delivered],[tr('待处理','Open'),s.open,tr('逾期 ','Overdue ')+s.overdue],[tr('待补数据','Missing data'),s.unreconciled,tr('含 A、B 两组','Both arms')]])+'</div>'+
   '<div class="ixTrack" role="img" aria-label="'+tr('执行进度','Task progress')+'">'+[s.delivered,s.failed,s.skipped,s.open].map((v,i)=>'<i class="ixS'+i+'" style="width:'+(100*v/Math.max(1,s.assigned))+'%"></i>').join('')+'</div>'+
   '<div class="ixKey">'+[tr('已执行','Delivered'),tr('失败','Failed'),tr('未执行','Skipped'),tr('待处理','Open')].map((v,i)=>'<span><i class="ixS'+i+'"></i>'+v+' '+[s.delivered,s.failed,s.skipped,s.open][i]+'</span>').join('')+'</div>'+
   (live?'<p>'+tr('负责人 ','Lead ')+original(x.owner)+' · '+number(x.cap)+tr(' 笔/日 · ',' per day · ')+number(x.minutes)+tr(' 分钟/笔 · ',' min per case · ')+number(x.hours,2)+tr(' 工时/日。处理成本填写整笔业务的变动成本，含常规处理。未执行也需核对成本。',' hours per day. Log total variable costs including routine handling, even for skipped cases.')+'</p>':'')+
   hint+settlement(b)+'</section>'+
   '<section class="studyCard"><div class="row"><h2>'+tr('逐笔对账','Case reconciliation')+'</h2>'+
   '<form class="ixFind" onsubmit="event.preventDefault();ActionDesk.search(this.elements.term.value)"><input name="term" aria-label="'+tr('编号或负责人','Case or owner')+'" placeholder="'+tr('编号或负责人','Case or owner')+'" value="'+esc(query)+'" maxlength="80"><button class="tiny" type="submit">'+tr('查找','Find')+'</button></form></div>'+
   '<div class="riskTabs">'+trButtons+'</div><div id="ixRows">'+(body.length?table(tr('编号 / 组别|执行状态|执行人 / 截止 UTC|成本 / 损失|结果|操作','Case / arm|Status|Owner / deadline UTC|Cost / loss|Outcome|Action'),body):note(tr('没有匹配的记录。','No matching cases.')))+'</div>'+
   '<div class="row"><span>'+(indexes.length?offset+1:0)+'–'+end+' / '+indexes.length+'</span><div class="row">'+(offset?btn(tr('上一页','Prev'),'ActionDesk.move(-12)','tiny'):'')+(end<indexes.length?btn(tr('下一页','Next'),'ActionDesk.move(12)','tiny'):'')+'</div></div></section>'
 }
 function open(i){
  const b=who(),r=b.rows[i],j=r.intervention,live=!b.demo||lab(b)
  editing={b,r,version:r.executionVersion}
  const frozen=j&&b.trial.execution.link
  const submit=(op,txt,cls='secondary')=>'<button type="submit" class="'+cls+'" value="'+op+'">'+txt+'</button>'
  const cost=amount('cost',tr('实际处理成本（元）','Processing cost (¥)'),r.cost)
  const at=fieldTime('at',tr('实际操作时间','Action time'),j?.at??r.receiptAt)
  const reason='<label>'+tr('原因或说明','Reason or note')+'<input name="reason" maxlength="200" placeholder="'+tr('失败、未执行、重开时必填','Required for failed, skipped or reopened tasks')+'"></label>'
  let ops=''
  if(!live||frozen)ops=note(frozen?tr('执行记录来自团队，请在团队任务中更正。','Update execution on the team board.'):tr('只读模拟记录','Read-only simulation'))
  else if(!j)ops='<div class="studyFields"><label>'+tr('实际执行情况','Exposure')+'<select name="received" required><option value="">—</option><option value="0" '+(r.received===0?'selected':'')+'>'+tr('常规流程','Standard care')+'</option><option value="1" '+(r.received===1?'selected':'')+'>'+tr('交叉执行','Crossover')+'</option></select></label>'+cost+at+'</div>'+
    note(tr('A 组仍归入原对照组。交叉执行请记录发生时间。','A retains its original assignment. Record when any crossover took place.'))+submit('receipt',tr('保存实际干预','Save exposure'))
  else if(!openTask(j))ops='<div class="studyFields">'+reason+'</div>'+submit('reopen',tr('重开并清除当前执行与成本','Reopen and clear exposure and cost'))
  else ops='<div class="studyFields"><label>'+tr('执行人 / 转交给','Assignee')+'<input name="owner" required maxlength="80" value="'+esc(j.owner)+'"></label>'+cost+at+reason+'</div><div class="row">'+
     (j.state==='pending'?submit('claim',tr('认领','Claim')):submit('transfer',tr('转派','Transfer')))+
     submit('done',tr('确认已执行','Delivered'),'primary')+submit('failed',tr('执行失败','Failed'))+submit('skipped',tr('未执行','Skipped'))+'</div>'
  const events=(j?.history||r.executionHistory||[]).slice(-12).reverse()
  popup(tr('逐笔记录','Case record')+' · '+r.id+' / '+r.arm,
   '<div class="ixDialog"><p>'+(j?status(j)+'　'+original(j.owner||'—')+' · '+tr('执行时间 ','Action ')+time(j.at):tr('对照组','Control group'))+
   '　'+tr('成本 ','Cost ')+money(r.cost)+' · '+tr('损失 ','Loss ')+money(r.damage)+'</p>'+
   '<form id="ixEdit" onsubmit="event.preventDefault();ActionDesk.saveEdit(this,event.submitter.value)">'+ops+'</form>'+
   (live?'<form id="ixResult" onsubmit="event.preventDefault();ActionDesk.saveEdit(this,\'outcome\')"><h3>'+tr('核实业务结果','Check outcome')+'</h3>'+
    '<div class="studyFields"><label>'+tr('实际结果','Outcome')+'<select name="outcome" required><option value="">—</option><option value="ontime" '+(r.outcome==='ontime'?'selected':'')+'>'+tr('按时','On time')+'</option><option value="late" '+(r.outcome==='late'?'selected':'')+'>'+tr('逾期','Late')+'</option></select></label>'+
    amount('damage',tr('实际损失（元）','Actual loss (¥)'),r.damage)+fieldTime('visibleAt',tr('结果可见时间','Outcome known at'),r.visibleAt)+'</div>'+
    '<p>'+tr('已核实无损失请填 0，未结算留空。执行完成后仍需核实结果。','Use 0 for a verified zero loss. Leave unsettled amounts blank. Verify the outcome separately.')+'</p>'+
    submit('outcome',tr('记录结果','Record outcome'),'primary')+'</form>':'')+
   '<p role="alert" id="ixError"></p>'+
   (events.length?'<details><summary>'+tr('最近操作','Recent history')+'</summary>'+table(tr('记录时间|操作|人员|说明|成本','Recorded|Action|Owner|Reason|Cost'),events.map(h=>[stamp(h.at),label(h.op),original(h.owner||'—'),label(h.reason),money(h.cost)]))+'</details>':'')+'</div>')
 }
 function saveEdit(form,op){
  const x=form.elements
  try{
   if(!editing||editing.b!==who()||editing.b.demo&&!lab(editing.b))throw Error(tr('请重新打开任务。','Reopen the case.'))
   const {b,r,version}=editing
   if(r.arm==='B'&&op!=='outcome'&&b.trial.execution.link)throw Error(tr('请在团队协作中执行。','Manage this task in Team.'))
   const payload={version,op,owner:x.owner?.value,reason:x.reason?.value}
   if(['failed','done','skipped','receipt'].includes(op))Object.assign(payload,{cost:x.cost.valueAsNumber,at:when(x.at.value)})
   if(op==='receipt')payload.received=x.received.value===''?null:+x.received.value
   if(op==='outcome')Object.assign(payload,{outcome:x.outcome.value,damage:x.damage.value===''?null:x.damage.valueAsNumber,visibleAt:when(x.visibleAt.value)})
   if((op==='reopen'||op==='outcome'&&r.outcome!=null||op==='receipt'&&r.received!=null)&&
    !confirmUI(tr('确认更正？原值将保留在历史中。','Correct this record? Previous values stay in history.')))return
   I.edit(b,r.id,payload)
   editing=null;dlg.close();render()
   if(!b.demo)persist()
  }catch(e){$('#ixError').textContent=e.message}
 }
 function strip(){
  const batches=RiskDesk.tracked(),i=batches.findIndex(b=>b.trial?.execution&&b.rows.some(r=>openTask(r.intervention)))
  if(i<0)return ''
  const work=batches.flatMap(b=>b.trial?.execution?b.rows.map(r=>r.intervention).filter(openTask):[])
  return '<div class="decisionStrip"><div><b>'+tr('干预执行','Intervention tasks')+'</b><p>'+tr('本机待处理 ','Local open ')+work.length+tr(' · 逾期 ',' · Overdue ')+work.filter(j=>expired(j)).length+'</p></div>'+
    btn(tr('查看干预任务','Open execution queue'),'TrialDesk.choose('+i+');TrialDesk.show(3)','secondary')+'</div>'
 }
 function exportRows(){
  const b=who(),iso=t=>t==null?'':new Date(t).toISOString()
  csvOut(b.id+'-execution.csv',[['trial_id','case_id','arm','regular_review','task_no','state','owner','reason','due_utc','action_utc','received','cost','outcome','result_visible_utc','damage','simulated'],
   ...b.rows.map(r=>{
    const j=r.intervention
    return [b.trial.id,r.id,r.arm,r.task?.state||'',j?.no||'',j?.state||'',j?.owner||'',j?.reason||'',iso(j?.due),iso(j?.at??r.receiptAt),
     r.received??'',r.cost??'',r.outcome??'',iso(r.visibleAt),r.damage??'',Number(!!b.demo)]
   })])
 }
 function audit(){const b=who();csvOut(b.id+'-execution-history.csv',I.audit(b))}
 return {strip,fields,estimate,setup,attach,decorate,sandbox,simulate,view,summary,open,saveEdit,exportRows,audit,reset,move,select,search,fixed,settlement,time,label,status,expired,fieldTime,when}
})()
