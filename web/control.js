// All figures are per log or per repeated batch. No external calls.
const newControls=()=>({groups:[],deadline:24,setup:1200,unit:.25,monthly:4,extra:5})
let ctrl=newControls(),pathA=0,pathB=1,pathTerm='',taskTerm='',lanePage=0,taskScope='全部',spaceName='默认工作区'
function resetControls(){
 boardMode=0;pages8=[0,0,0];ctrl=newControls();pathA=0;pathB=d.paths.length>1?1:0;pathTerm=taskTerm='';lanePage=0;taskScope='全部'
}
const labels7={block:'活动重复',hours:'历时超限',end:'末节点不符',doc:'材料缺失或待确认',spec:'偏离参考路径',signal:'已标记统计异常'}
function groupUI(){
 const choices=Object.entries(labels7).map(([k,v])=>'<label class="toggle"><input type="checkbox" name="criteria" value="'+k+'">'+v+'</label>').join('')
 const rules=ctrl.groups.map((g,i)=>[esc(g.team),g.keys.map(k=>labels7[k]).join(g.all?' 且 ':' 或 '),routingCounts[i],btn('移除','dropBranch('+i+')','tiny')])
 return '<section>'+head('并行会签',tag(ctrl.groups.length+' / 6 组','blue'))+
 '<p>勾选触发条件，为命中的事项增加独立会签组。每组单独确认，全部通过后才可批准。附加条件独立于基础开关，场景强制复核始终生效。</p>'+
 (rules.length?table('会签组|触发条件|本次命中|操作',rules):'')+
 '<div class="toolrow">'+choices+'</div><div class="controls"><label>匹配方式<select id="match7"><option value="all">全部满足 AND</option><option value="any">任一满足 OR</option></select></label><label>会签组名称<input id="group7" maxlength="32" placeholder="例如 交付质检组"></label>'+btn('添加会签组','addBranch()','primary')+'</div><p id="branchErr" role="alert"></p></section>'
}
let routingCounts=[]
function branchPanel(){
 const a=Lab.plan(d,config())
 routingCounts=ctrl.groups.map(g=>a.filter(x=>x.checks?.some(y=>y.team===g.team)).length)
 return groupUI()
}
function addBranch(){
 const keys=[...document.querySelectorAll('[name=criteria]:checked')].map(x=>x.value),team=$('#group7').value.trim()
 if(ctrl.groups.length>=6||!keys.length||!team||ctrl.groups.some(x=>x.team===team))return $('#branchErr').textContent='请选择条件并填写未使用的组名，最多 6 组。'
 ctrl.groups.push({team,keys,all:$('#match7').value==='all'})
 cancelFrozen();render();toast('已更新会签条件，原预约已取消')
}
function dropBranch(i){ctrl.groups.splice(i,1);cancelFrozen();render()}
// A check's key records the branch definition. Its thresholds and evidence live
// in the frozen batch rules, including in snapshots created before this check.
function reviewChanges(before,after){
 const changed=new Set(['hours','end'].filter(k=>before[k]!==after[k]))
 if(JSON.stringify(before.completion)!==JSON.stringify(after.completion))changed.add('end')
 if(before.seq?.length!==after.seq?.length||before.seq?.some((v,i)=>v!==after.seq[i]))changed.add('spec')
 const fields=new Map()
 const value=(rule,k,id)=>Object.hasOwn(rule[k]||{},id)?rule[k][id]:null
 return (check,id)=>{
  // A removed branch can still have an outstanding obligation from an older run.
  if(!fields.has(check.key)){
   let keys
   try{keys=JSON.parse(check.key).keys}catch{}
   fields.set(check.key,Array.isArray(keys)?keys:null)
  }
  const keys=fields.get(check.key)
  return !keys||keys.some(k=>changed.has(k)||
   k==='doc'&&['docs','holds'].some(f=>value(before,f,id)!==value(after,f,id))||
   k==='signal'&&JSON.stringify(value(before,'signals',id))!==JSON.stringify(value(after,'signals',id)))
 }
}
function inheritTasks(row,old,needsReview){
 row.task=old.task?{...old.task}:null
 const merged=new Map((old.checks||[]).map(c=>[c.team,{...c,ok:c.ok&&!needsReview(c,old.id)}]))
 for(const c of row.checks||[])if(merged.get(c.team)?.key!==c.key)merged.set(c.team,c)
 if(merged.size)row.checks=[...merged.values()]
}
function checkLog(row,who,note,action,batch){
 if(!who.trim()||!note.trim())throw Error('请填写经办人和处理说明')
 const at=new Date().toISOString()
 ;(row.log??=[]).push({batch,at,action,who:who.trim(),note:note.trim(),from:row.status,to:row.status,team:row.team,previous:row.team})
 row.at=at
}
function signCheck(row,j,who,note,batch){
 const c=row.checks?.[j]
 if(row.status!=='待复核'||!c||c.ok)throw Error('该分支当前不可确认')
 checkLog(row,who,note,'会签通过 · '+c.team,batch)
 c.ok=true
}
function signAt(i,j){
 try{signCheck(run.rows[i],j,$('#who').value,$('#why').value,run.id)}
 catch(e){$('#decisionErr').textContent=e.message;return}
 persist();trace(i)
}
function checkPanel(row,i){
 if(!row.checks?.length)return ''
 return '<div class="block"><b>并行会签</b><p>在下方填写经办人和依据，再逐组确认。退回和重新打开后需重新会签。</p>'+row.checks.map((c,j)=>'<div class="row"><b>'+esc(c.team)+'</b>'+(c.ok?tag('已通过'):row.status==='待复核'?btn('确认通过','signAt('+i+','+j+')','tiny'):tag('待补正','warm'))+'</div>').join('')+'</div>'
}
function prepareTasks(rows,hours,now=Date.now()){
 rows.forEach(x=>{if(isOpen(x)&&!x.task)x.task={owner:'',priority:x.first==='policy'?'高':'普通',due:now+hours*36e5}})
}
function overdue(x,now=Date.now()){return isOpen(x)&&x.task&&x.task.due<=now}
function localTime(t){const dt=new Date(t);return new Date(t-dt.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function taskEdit(i){
 const x=run.rows[i],t=x.task
 popup('分配任务 · '+x.id,'<p>'+esc(x.reason)+'</p><label>负责人<input id="person7" maxlength="40" value="'+esc(t.owner)+'"></label><label>优先级<select id="priority7">'+['普通','高','紧急'].map(p=>'<option '+(p===t.priority?'selected':'')+'>'+p+'</option>').join('')+'</select></label><label>截止时间（本地）<input type="datetime-local" id="due7" value="'+localTime(t.due)+'"></label><label>经办人<input id="operator7" maxlength="40"></label><p id="taskErr"></p>'+btn('保存任务','saveTask('+i+')','primary'))
}
function saveTask(i){
 const x=run.rows[i],due=Date.parse($('#due7').value),owner=$('#person7').value.trim(),priority=$('#priority7').value,who=$('#operator7').value.trim()
 if(!Number.isFinite(due)||!owner||!who)return $('#taskErr').textContent='请填写负责人、有效时间和经办人'
 checkLog(x,who,owner+' · '+priority+' · '+new Date(due).toLocaleString(),'分配任务',run.id)
 x.task={owner,priority,due};dlg.close();render();persist()
}
function tasks(){return RiskDesk.board()+(typeof ActionDesk!=='undefined'?ActionDesk.strip():'')+workflowTasks()}
function workflowTasks(){
 if(!run)return '<section><h2>尚未生成任务</h2><p>执行工作流后，需复核的事项会进入看板。</p>'+btn('预览并执行','go(3)','primary')+'</section>'
 prepareTasks(run.rows,run.rule.reviewHours||24,Date.parse(run.time))
 const active=run.rows.map((x,i)=>({x,i})).filter(t=>isOpen(t.x))
 const now=Date.now(),late=x=>overdue(x,now),urgent=x=>late(x)?0:({紧急:1,高:2,普通:3})[x.task.priority]
 const lists={'全部':()=>true,'已超时':late,'待分配':x=>!x.task.owner,'待会签':x=>x.checks?.some(c=>!c.ok),'已退回':x=>x.status==='已退回'}
 const result=active.filter(({x})=>lists[taskScope](x)&&[x.id,x.team,x.task.owner].some(t=>t.toLowerCase().includes(taskTerm.toLowerCase()))).sort((a,b)=>urgent(a.x)-urgent(b.x)||a.x.task.due-b.x.task.due)
 const last=Math.max(0,Math.ceil(result.length/15)-1)
 lanePage=Math.min(last,lanePage)
 return metrics(Object.entries(lists).slice(0,4).map(([n,f],i)=>[n==='全部'?'未结事项':n,active.filter(({x})=>f(x)).length,'笔 · 各分类可重叠',[4,7,0,3][i]]))+
 '<section>'+head('复核队列 · #'+run.id,switch8(['列表','看板'],taskMode,'modeTasks8')+btn('导出全部任务','exportTasks()','tiny'))+'<p>超时自动升至队首，随后按优先级与截止时间排序。每分钟更新，仅在本页运行，不发送外部消息。</p><div class="toolrow">'+Object.keys(lists).map(n=>btn(n,"scopeTasks('"+n+"')",taskScope===n?'primary':'tiny')).join('')+'</div><form class="toolrow" onsubmit="event.preventDefault();taskTerm=this.elements.term.value.trim();pages8=[0,0,0];lanePage=0;render()"><input aria-label="任务检索" name="term" value="'+esc(taskTerm)+'" placeholder="编号、负责人或处理组"><button>筛选</button></form>'+
 (result.length?taskMode?lanes8(result):table('编号|状态|负责人 / 组|优先级|截止时间|操作',result.slice(15*lanePage,15*lanePage+15).map(({x,i})=>[esc(x.id),tag(x.status),esc((x.task.owner||'未分配')+' / '+x.team),late(x)?tag('超时升级','warm'):x.task.priority,new Date(x.task.due).toLocaleString(),btn('分配','taskEdit('+i+')','tiny')+btn('处理','trace('+i+')')])):'<p>此筛选下暂无任务。</p>')+
 (taskMode?'<small>共 '+result.length+' 笔，按当前状态分列。退回的任务统一放在已退回列。</small>':'<div class="toolrow">'+result.length+' 笔 · 第 '+(lanePage+1)+' 页 '+(lanePage?btn('上一页','lanePage--;render()'):'')+(lanePage<last?btn('下一页','lanePage++;render()'):'')+'</div>')+'</section>'
}
function scopeTasks(n){taskScope=n;pages8=[0,0,0];lanePage=0;render()}
function exportTasks(){csvOut('tasks.csv',[['id','status','team','owner','priority','due_utc','late','pending_checks'],...run.rows.filter(isOpen).map(x=>[x.id,x.status,x.team,x.task.owner,x.task.priority,new Date(x.task.due).toISOString(),!!overdue(x),(x.checks||[]).filter(c=>!c.ok).map(c=>c.team).join(' / ')])])}
if(typeof window!=='undefined'&&window.setInterval)window.setInterval(()=>{if(page===15&&!dlg.open&&!document.activeElement?.matches('input,textarea,select')&&($('article form input')?.value||'')===taskTerm)render()},60000)
function estimate(rows,r,c){
 const auto=rows.filter(x=>!x.reason).length,checks=rows.reduce((a,x)=>a+(x.checks||[]).filter(y=>!y.ok).length,0)
 const hours=(auto*r.min-checks*c.extra)/60,benefit=hours*r.cost-auto*c.unit
 return {cases:rows.length,...(r.completion?{in_progress:rows.filter(x=>x.status==='在途').length,unconfirmed:rows.filter(x=>x.status==='待确认').length}:{}),auto,checks,hours,benefit,firstMonth:benefit*c.monthly-c.setup,payback:benefit>0?Math.ceil(c.setup/benefit):null}
}
function outcomes(){
 const current=config(),base={...current,groups:[],hours:rule.hours},calc7=r=>estimate(buildBatch(d,r,run),r,ctrl)
 return [{name:'不新增会签',...calc7(base)},...[.75,1,1.25].map(k=>({name:(k===1?'当前方案':'时限 × '+k)+' · '+num(k*rule.hours)+' h',...calc7({...current,hours:rule.hours*k})}))]
}
function costPage(){
 if(!Lab.completionReady(rule))return completionNotice()
 const data=outcomes(),x=data[2],money=v=>'¥ '+num(v)
 const q=compare(),staff=q.results[0].n?(q.recommended?.staff||'上限内无解'):0
 return metrics([['每批净释放工时',num(x.hours)+' h','扣除 '+x.checks+' 次新增会签',7],['每批净收益',money(x.benefit),'人工折算减自动化开销',3],['首月净收益',money(x.firstMonth),'已扣一次投入',1],['回本批次',x.payback===null?'无法回本':x.payback+' 批','按当前日志重复估算',4]])+
 '<section>'+head('成本假设',btn('修改基础参数','go(2)'))+'<p>每笔人工归档 '+rule.min+' 分钟，每小时 ¥ '+rule.cost+'。假设每批组成相同，常规复核成本前后相抵。工时价值不等同于现金节省，未计错放损失。</p><div class="controls">'+
 [['一次投入（元）','setup',0],['自动归档单价（元）','unit',0],['会签用时（分钟 / 组）','extra',0],['每月批次','monthly',1],['新任务期限（小时）','deadline',1]].map(([label,k,min])=>field(label,k+'7',ctrl[k],min,1000000).replace('type="number"','type="number" step="any"')).join('')+btn('更新测算','updateCosts()','primary')+'</div></section>'+
 '<section>'+head('同批方案对比',btn('下载测算','saveCosts()','tiny'))+table('方案|自动归档|人工复核|'+(rule.completion?'在途|':'')+'待会签次数|净工时|首月净收益',data.map(r=>[r.name,r.auto,r.cases-r.auto-(r.in_progress||0),...(rule.completion?[r.in_progress]:[]),r.checks,num(r.hours),money(r.firstMonth)]))+
 '<p>调整流程历时上限时，会签中的历时条件也同步变化。所有方案均保留上批未结任务及既有会签要求。此处仅做模拟。</p><div class="block">基础复核建议人数 · '+staff+'<p>按每笔 '+mins+' 分钟、复核期限 '+sla+' 分钟、超时率不超过 5% 的先到先服务模型估算。独立会签用时只计入收益，人员建议未包含会签组。</p>'+btn('调整人力仿真','go(7)')+'</div>'+btn('编辑会签条件','go(5)','tiny')+' '+btn('预览执行','go(3)','primary')+'</section>'
}
function updateCosts(){
 const n={...ctrl}
 for(const k of ['setup','unit','monthly','extra','deadline']){
 const el=$('#'+k+'7'),v=el.valueAsNumber
 if(!el.checkValidity()||!Number.isFinite(v)||k==='monthly'&&!Number.isInteger(v))return toast('请检查输入范围，每月批次须为正整数')
 n[k]=v
 }
 if(n.deadline!==ctrl.deadline)cancelFrozen()
 ctrl=n;render()
}
function saveCosts(){
 const a=outcomes()
 csvOut('economics.csv',[[...Object.keys(a[0]),'minutes','hourly','setup','unit','monthly','extra'],...a.map(x=>[...Object.values(x),rule.min,rule.cost,ctrl.setup,ctrl.unit,ctrl.monthly,ctrl.extra])])
}
function pathsPage(){
 const choices=d.paths.map((x,i)=>({x,i})).filter(({x,i})=>i===pathA||i===pathB||x.seq.join(' → ').includes(pathTerm))
 const pick=(name,key,value)=>'<label>'+name+'<select onchange="'+key+'=+this.value;render()">'+choices.map(({x,i})=>'<option value="'+i+'" '+(value===i?'selected':'')+'>#'+(i+1)+' · '+x.count+' 笔 · '+esc(short(x.seq.join(' → '),56))+'</option>').join('')+'</select></label>'
 const pools=new Map()
 d.list.forEach((x,i)=>{const k=JSON.stringify(x.a.map(e=>e.n));if(!pools.has(k))pools.set(k,[]);pools.get(k).push(i)})
 const ids=[pathA,pathB].map(j=>pools.get(JSON.stringify(d.paths[j].seq)))
 const averages=ids.map(a=>mean(a.map(i=>d.list[i].h)))
 const a=mine(ids[0].flatMap(i=>d.list[i].a.map(e=>[d.list[i].id,e.n,new Date(e.t).toISOString()])))
 const b=mine(ids[1].flatMap(i=>d.list[i].a.map(e=>[d.list[i].id,e.n,new Date(e.t).toISOString()])))
 const edges=new Map()
 ;[a,b].forEach((pool,j)=>pool.es.forEach(e=>{const k=JSON.stringify([e.from,e.to]);if(!edges.has(k))edges.set(k,{name:e.from+' → '+e.to,v:[0,0]});edges.get(k).v[j]=e.avg*e.h.length/pool.list.length}))
 const ranked=[...edges.values()].sort((x,y)=>Math.abs(y.v[1]-y.v[0])-Math.abs(x.v[1]-x.v[0]))
 return '<section>'+head('路径对比 · '+d.paths.length+' 种变体',btn('查看全量诊断','go(1)'))+'<form class="toolrow" onsubmit="event.preventDefault();pathTerm=this.elements.keyword.value.trim();render()"><input name="keyword" aria-label="活动关键词" placeholder="按活动筛选备选路径" value="'+esc(pathTerm)+'"><button>筛选路径</button>保留已选项 · '+choices.length+' 个选项</form><div class="controls">'+pick('基准 A','pathA',pathA)+pick('对照 B','pathB',pathB)+'</div></section>'+
 '<div class="pair">'+ids.map((v,j)=>'<section>'+head((j?'B':'A')+' · '+v.length+' 笔 · '+num(averages[j])+' h',btn('查看样本','trace('+v[0]+')'))+'<p>'+esc(d.paths[j?pathB:pathA].seq.join(' → '))+'</p></section>').join('')+'</div>'+
 '<section>'+head('平均历时差 · B − A',tag(num(averages[1]-averages[0])+' h','blue'))+'<p>按每笔累计间隔分解，未出现的流转记为零。仅表示观察差异，不推断因果。点击流转查看包含它的流程。</p>'+table('流转|A 小时|B 小时|差值',ranked.slice(0,50).map(e=>[btn(esc(e.name),'showEdge('+d.es.findIndex(t=>t.from+' → '+t.to===e.name)+')'),num(e.v[0]),num(e.v[1]),num(e.v[1]-e.v[0])]))+'</section>'
}
function showEdge(i){
 const e=d.es[i],items=[]
 d.list.forEach((x,j)=>x.a.forEach((a,k)=>{if(k&&a.n===e.to&&x.a[k-1].n===e.from)items.push([j,(a.t-x.a[k-1].t)/36e5])}))
 popup(e.from+' → '+e.to,'<p>全日志 '+items.length+' 次 · 按间隔降序显示前 30 条</p>'+table('实例|间隔',items.sort((a,b)=>b[1]-a[1]).slice(0,30).map(([j,h])=>[btn(esc(d.list[j].id),'trace('+j+')'),num(h)+' h'])))
}
let spaceKeys=[]
async function spaces(){
 if(!db)return toast('需要允许浏览器本地存储')
 spaceKeys=(await tx('readonly',s=>s.getAllKeys())).filter(k=>k.startsWith('space:'))
 popup('切换工作区','<div class="block">当前 · '+esc(spaceName)+'<p>'+esc(title)+' · '+d.list.length+' 笔</p></div><p>切换前自动保存当前进度，并取消本页预约。新工作区从采购示例开始，可自行导入。所有工作区共享本机快照库。</p><label>新工作区名称<input id="newSpace" maxlength="32"></label>'+btn('创建并切换','changeSpace(-1)','primary')+'<p id="spaceErr"></p>'+spaceKeys.map((k,i)=>'<div class="mark">'+head(esc(k.slice(6)),btn('打开','changeSpace('+i+')','tiny'))+'</div>').join(''))
}
async function changeSpace(i){
 if(!ready)return
 const name=i<0?$('#newSpace').value.trim():spaceKeys[i].slice(6)
 if(!name||name===spaceName||i<0&&spaceKeys.includes('space:'+name))return $('#spaceErr').textContent='请填写新的工作区名称'
 const before=structuredClone(picture()),key='space:'+name
 clearTimeout(saveTick);ready=false;saveVersion++
 try{
 await vaultPending
 const next=i<0?null:await tx('readonly',s=>s.get(key))
 if(i>=0&&!next)throw Error()
 spaceName=name
 if(next)applyPicture(next);else{RiskDesk.restore();ModelDesk.restore();TrialDesk.restore();FieldDesk.restore();DecisionDesk.restore();ImpactDesk.restore();restoreDemo()}
 const saved=await vaultCommit(picture(),before,next?key:'')
 if(saved!=='saved'){spaceName=before.spaceName;applyPicture(before);dlg.close();return}
 vaultState();dlg.close();toast('已打开 '+name)
 }catch{spaceName=before.spaceName;applyPicture(before);toast('切换失败，已恢复原工作区')}
 finally{ready=true;persist()}
}
async function saveRetry(write,wait){
 for(let i=0;i<3;i++){
 try{return await write()}catch(e){if(i===2)throw e;await wait(300*(i+1))}
 }
}
