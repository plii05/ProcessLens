// Decisions belong to one batch. Historical rows are never mutated by a replay.
let priorRuns=[], signals=Object.create(null), intake=null
function resetOps(){resetControls();priorRuns=[];signals=Object.create(null);intake=null}
function routeSignals(){
 if(onPublic||rsData!==d||rsTab!==1||!rsResult)return
 const flagged=rsResult.rows.filter(x=>x.flags.length)
 if(!flagged.length||!confirmUI('将 '+flagged.length+' 笔异常加入下次执行的人工复核？已加入的编号会更新证据。'))return
 cancelFrozen()
 for(const x of flagged)signals[x.id]={z:settings.z,flags:x.flags}
 go(3)
}
function cancelFrozen(){clearTimeout(alarm);deadline=0;proposal=null}
function clearSignals(){
 if(!confirmUI('移除下次执行的统计异常标记？历史批次不变。'))return
 cancelFrozen();signals=Object.create(null);render()
}
function signalPanel(){
 let n=Object.keys(signals).length
 return n?'<section>'+head('统计异常 · '+n+' 笔',btn('清除标记','clearSignals()','tiny'))+'<p>下次执行强制转人工，和其他原因合并。标记保留到手动清除或切换日志。调整标记会取消旧预约。</p>'+btn('回到异常检测','openAnomaly()')+'</section>':''
}
function openAnomaly(){onPublic=false;rsTab=1;go(13)}
function isOpen(x){return ['待复核','已退回'].includes(x.status)}
function buildBatch(data,r,prev){
 const rows=Lab.plan(data,r)
 if(!prev)return rows
 const needsReview=reviewChanges(prev.rule,r)
 rows.forEach((x,i)=>{
  const old=prev.rows[i].suspended||prev.rows[i]
  if(old.id!==x.id)throw Error('批次与日志不匹配')
  if(!isOpen(old))return
  // Preserve pending work when the new completion set makes this case
  // ineligible. Resume it only after it qualifies again, with fresh checks.
  if(x.first==='completion'){x.suspended=old;return}
  inheritTasks(x,old,prev.rows[i].suspended?()=>true:needsReview);x.reason=[x.reason,'上批未结'].filter(Boolean).join('、')
  x.status=old.status;x.team=old.team;x.log=[...(old.log||[])];x.at=old.at
  x.origin=old.origin||{batch:prev.id,reason:old.reason,signal:Object.hasOwn(prev.rule.signals||{},x.id)?prev.rule.signals[x.id]:null}
 })
 return rows
}
function replayMessage(){
 return '新建批次并按当前规则重新判断已结事项？未结事项将保留状态和记录。'+(priorRuns.length>=5?'最早的历史批次将移出，请先导出需要保留的记录。':'保留最近 5 个历史批次。')
}
function batchChanges(){
 const pending=x=>(x.checks||[]).filter(c=>!c.ok).map(c=>c.team)
 return buildBatch(d,config(),run).flatMap((x,i)=>{
  const old=run.rows[i],before=pending(old),after=pending(x)
  if(x.status===old.status&&before.length===after.length&&before.every((team,j)=>team===after[j]))return []
  return [[x.id,old.status,x.status,x.reason,before.join(' / '),after.join(' / ')]]
 })
}
function preRun(){
 let html=signalPanel()+'<section>'+head('复核安排',btn('调整成本和期限','go(14)'))+'<p>会签组 '+ctrl.groups.length+' 个 · 新任务期限 '+ctrl.deadline+' 小时 · 未结事项沿用原期限</p></section>'
 if(!run)return html
 let changed=batchChanges()
 return html+'<section>'+head('重跑预览 · 对比 #'+run.id,tag(changed.length+(english?' status or sign-off changes':' 笔状态或待会签变化'),'blue'))+
 '<p>保留 '+run.rows.filter(isOpen).length+' 笔未结事项。已结事项重新判断。执行前可下载全部变化。</p>'+
 (changed.length?table(english?'ID|Before|After|Reason|Pending before|Pending after':'编号|原状态|新状态|原因|原待会签|新待会签',changed.slice(0,6).map(([id,a,b,reason,old,next])=>[esc(id),a,b,esc(reason||'符合归档条件'),esc(old||'—'),esc(next||'—')]))+btn('下载变化清单','exportChanges()'):'')+'</section>'
}
function exportChanges(){
 csvOut('changes.csv',[['case_id','before','after','reason','pending_before','pending_after'],...batchChanges()])
}
function decide(row,action,who,note,batch,team){
 const transitions={'待复核':{'批准':'人工批准','退回':'已退回','转派':'待复核'},'已退回':{'补正提交':'待复核'},'人工批准':{'重新打开':'待复核'},'自动归档':{'重新打开':'待复核'}}
 const status=transitions[row.status]?.[action]
 if(!status||!who.trim()||!note.trim())throw Error('请填写经办人和处理说明')
 if(action==='转派'&&(!team.trim()||team.trim()===row.team))throw Error('请填写不同的接收组')
 if(action==='批准'&&row.checks?.some(c=>!c.ok))throw Error('请先完成所有会签')
 if(['退回','重新打开'].includes(action))for(const c of row.checks||[])c.ok=false
 // An automatically archived case has no reviewer. Use the batch's frozen
 // material assignment or end-gate owner, even if the draft rules have changed.
 const reopened=action==='重新打开'&&row.team==='归档库'
 const at=new Date().toISOString(),target=action==='转派'?team.trim():reopened?Lab.reviewTeam(run?.rule||{},row.id,'end'):row.team
 ;(row.log??=[]).push({batch,at,action,who:who.trim(),note:note.trim(),from:row.status,to:status,team:target,previous:row.team})
 Object.assign(row,{status,at,team:target})
 if(action==='重新打开'){
  const hours=run?.rule.reviewHours||24
  if(row.task)row.task.due=Date.parse(at)+hours*36e5
  else prepareTasks([row],hours,Date.parse(at))
 }
}
function decisionView(x,i){
 if(x.first==='completion')return '<p>'+esc(x.reason)+'</p>'
 const signal=Object.hasOwn(run.rule.signals||{},x.id)?run.rule.signals[x.id]:null
 let actions=x.status==='待复核'?['退回','转派','批准']:x.status==='已退回'?['补正提交']:['重新打开']
 return checkPanel(x,i)+(x.origin?'<p>继承自 #'+x.origin.batch+' · '+esc(x.origin.reason)+'</p>':'')+
 [signal,x.origin?.signal].filter(Boolean).map(s=>'<div class="block">检测阈值 '+s.z+s.flags.map(f=>'<p>'+esc(f.from+' → '+f.to+' · '+f.kind)+' · '+fmtHours(f.h)+'</p>').join('')+'</div>').join('')+
 (x.log||[]).map(e=>'<div class="step"><b>#'+e.batch+' · '+esc(e.action)+' · '+'<span data-original>'+esc(e.who)+'</span></b><p data-original>'+esc(e.note)+'</p><small>'+esc(e.team)+' · '+new Date(e.at).toLocaleString()+'</small></div>').join('')+
 '<label>经办人<input maxlength="40" id="who"></label><label>处理说明或补正依据<textarea id="why" maxlength="800" style="height:76px"></textarea></label>'+
 (actions.includes('转派')?'<label>接收组（仅转派时填写）<input id="dest" maxlength="48"></label>':'')+
 '<p role="alert" id="decisionErr" style="color:#ab4028"></p><div class="toolrow">'+actions.map(a=>btn(a==='批准'?'批准归档':a,"recordDecision("+i+",'"+a+"')",a===actions.at(-1)?'primary':'tiny')).join('')+'</div>'
}
function recordDecision(i,a){
 try{decide(run.rows[i],a,$('#who').value,$('#why').value,run.id,$('#dest')?.value||'')}
 catch(e){$('#decisionErr').textContent=e.message;return}
 if(page===15){dlg.close();render();persist();return}
 const q=$('#query').value,team=$('#teamFilter').value
 dlg.close();render();$('#query').value=q;if([...$('#teamFilter').options].some(o=>o.value===team))$('#teamFilter').value=team;updateRows();persist();toast(a+'已记录')
}
function runShelf(){
 return '<section>'+head('批次存档',btn('导出处置记录','auditCSV()','tiny'))+
 '<p>当前剩余 '+run.rows.filter(isOpen).length+' 笔未结。退回后可提交补正，再由人工复核。归档后仍可重新打开。</p>'+
 (priorRuns.length?table('历史批次|执行时间|未结|完整记录',priorRuns.map((r,i)=>['#'+r.id,new Date(r.time).toLocaleString(),r.rows.filter(isOpen).length,btn('下载 JSON','saveBatch('+i+')')])):'')+'</section>'
}
function saveBatch(i){save('batch-'+priorRuns[i].id+'.json',JSON.stringify(priorRuns[i],null,2))}
function auditCSV(){
 csvOut('decisions.csv',[['batch','case_id','time','action','operator','from','to','previous_team','team','note'],...run.rows.flatMap(x=>(x.log||[]).map(e=>[e.batch,x.id,e.at,e.action,e.who,e.from,e.to,e.previous,e.team,e.note]))])
}
function inspectLog(rows){
 if(!rows.length||rows.length>50000)throw Error('请导入 1 至 50,000 条事件')
 const issues=[],seen=new Set(),ids=new Map(),unique=[]
 let duplicates=0,unordered=0,local=0
 rows.forEach(([id,n,t],i)=>{
  let reason=[]
  if(!id)reason.push('编号为空')
  if(!n)reason.push('活动为空')
  const dt=eventMillis(t)
  if(!Number.isFinite(dt))reason.push('日期或时间无效')
  if(reason.length){issues.push([i+1,id,n,t,reason.join('、')]);return}
  const key=JSON.stringify([id,n,dt])
  if(seen.has(key))duplicates++
  else{unique.push(rows[i]);seen.add(key)}
  if(dt<ids.get(id))unordered++
  ids.set(id,dt)
  if(!/(Z|[+-]\d\d:?\d\d)$/.test(t))local++
 })
 return {rows,issues,unique,duplicates,unordered,local,count:ids.size}
}
function previewFile(rows,name,s){
 intake={...inspectLog(rows),name,s}
 const {issues,duplicates,unordered,local,count}=intake
 let mismatch=s&&!rows.some(r=>r[1]===s.seq.at(-1))
 popup('导入预检','<p>'+esc(name)+' · '+rows.length+' 条事件 · '+count+' 笔有效编号</p><div class="block">无效 '+issues.length+' 条　重复 '+duplicates+' 条　乱序 '+unordered+' 条<p>乱序将按时间排列。'+local+' 条时间按本机时区解析。</p>规则 · '+esc(s?.title||'通用流程')+'</div>'+
 (mismatch?'<p>未找到模板末节点「'+esc(s.seq.at(-1))+'」，请核对活动名。</p>':'')+
 (issues.length?table('事件序号|编号|问题',issues.slice(0,6).map(r=>[r[0],esc(r[1]),r[4]]))+btn('下载全部错误','errorFile()')+'<p>请修正后重新选择文件。当前工作区未改变。</p>':
 table('编号|活动|时间 · 前 3 条',rows.slice(0,3).map(r=>r.map(v=>'<span data-original>'+esc(v)+'</span>')))+
 (duplicates?'<label class="toggle"><input id="dedup" type="checkbox">仅保留编号、活动、时刻相同的第一条</label>':'')+
 '<p>确认后替换当前工作区、全部批次和定时任务。手动快照保留。</p>')+
 '<div class="toolrow">'+btn('重新选择','importer()','tiny')+(!issues.length&&!mismatch?btn('确认替换并导入','acceptLog()','primary'):'')+'</div>')
}
function errorFile(){csvOut('errors.csv',[['event','case_id','activity','timestamp','error'],...intake.issues])}
function acceptLog(){
 const {rows,unique,s,name}=intake
 const selected=$('#dedup')?.checked?unique:rows
 reset(selected,name,!s)
 if(s){bindScenario(s);render()}
 dlg.close();toast('已导入 '+selected.length+' 条事件')
}
function nextSteps(){
 const n=run?.rows.filter(isOpen).length
 return '<div class="toolrow">'+(run?btn('批次 #'+run.id+' · '+n+' 笔未结','go(4)','primary'):btn('检查异常','openAnomaly()','primary'))+btn('诊断瓶颈','go(1)','tiny')+btn('模拟规则','go(2)','tiny')+btn(run?'比较重跑方案':'预览分流','go(3)','tiny')+'</div>'
}

// Completion on generic event logs is an explicit decision. Never infer a
// closed case from frequency. Keep the draft with this workspace and keep
// each executed batch independent of later edits.
function pendingCompletion(){return {confirmed:false,ends:[],allOpen:false}}
function migrateTerminalRules(){
 if(rule.template||rule.builtIn||rule.completion)return
 if(['采购验收流程 · 模拟数据','pandas · GitHub Actions','Helpdesk · 13,619 events','Helpdesk · 13,710 events'].includes(title)){
  rule.builtIn=true;return
 }
 rule.completion=pendingCompletion()
 for(const b of [run,...priorRuns])if(b&&!b.rule.completion&&!b.rule.template){
  b.rule.completion=pendingCompletion()
  for(const row of b.rows)if(row.status==='自动归档'){
   row.previousStatus=row.status
   row.status='待确认';row.reason='请先确认完成条件';row.first='completion';row.team='—'
  }
 }
}
function completionCaption(r){
 if(!r.completion)return r.end
 if(!Lab.completionReady(r))return '待确认'
 return r.completion.allOpen?'本批全部在途':r.completion.ends.join('、')
}
function completionNotice(){
 if(!rule.completion)return ''
 const ready=Lab.completionReady(rule)
 return '<div class="decisionStrip"><div><b>'+(ready?'已确认完成条件':'请先确认完成条件')+'</b>'+
 (ready?'<p><span data-original>'+esc(completionCaption(rule))+'</span></p>':'<p>日志最后一步可能仍在处理中。确认完成条件后才可执行。</p>')+
 '</div>'+btn(ready?'修改完成条件':'选择完成节点','go(2)',ready?'secondary':'primary')+'</div>'
}
function canRun(r=rule){
 if(Lab.completionReady(r)&&Lab.completionReady(rule)&&
   JSON.stringify(r.completion)===JSON.stringify(rule.completion))return true
 toast('请先确认完成条件')
 return false
}
function terminalChoices(search=''){
 const counts=new Map()
 for(const x of d.list){
  const n=x.a.at(-1).n
  counts.set(n,(counts.get(n)||0)+1)
 }
 const selected=new Set(rule.completion.ends)
 const term=search.trim().toLowerCase()
 const entries=[...counts].filter(([n])=>n.toLowerCase().includes(term)).sort((a,b)=>b[1]-a[1])
 const index=new Map(d.ns.map(({n},i)=>[n,i]))
 return entries.slice(0,60).map(([name,n])=>
  '<label class="terminalOption"><input type="checkbox" name="terminal" value="'+index.get(name)+'" '+(selected.has(name)?'checked':'')+
  ' onchange="changeTerminal(this)"><span data-original>'+esc(name)+'</span><small>'+n+' 笔</small></label>').join('')+
  (!entries.length?'<p>未找到匹配的末节点</p>':entries.length>60?'<p>仅展示前 60 项，输入活动名可查找其他末节点。</p>':'')
}
function terminalSummary(){
 const c=rule.completion
 if(!c.ends.length&&!c.allOpen)return '请选择代表业务已完结的末节点。'
 const selected=new Set(c.ends),count=d.list.filter(x=>selected.has(x.a.at(-1).n)).length
 return '<b>'+count+' 笔已完结 · '+(d.list.length-count)+' 笔在途</b> '+
  (c.allOpen?'本批全部在途':'<span data-original>'+esc(c.ends.join('、'))+'</span>')
}
function terminalPanel(){
 if(!rule.completion)return ''
 const c=rule.completion,ready=Lab.completionReady(rule)
 return '<section class="terminalPanel">'+head('确认完成条件','<span id="completionState">'+tag(ready?'已确认':'待确认',ready?'':'warm')+'</span>')+
 '<p>最常见路径的末节点为「<span data-original>'+esc(d.paths[0].seq.at(-1))+'</span>」。它可能仍在处理中。可多选完成节点。其余实例视为在途，不归档、不分派复核。</p>'+
 (new Set(d.list.map(x=>x.a.at(-1).n)).size>8?'<input id="findTerminal" type="search" aria-label="查找末节点" placeholder="查找末节点" oninput="filterTerminal()">':'')+
 '<div class="terminalList" id="terminalList">'+terminalChoices()+'</div>'+
 '<label class="terminalOption"><input type="checkbox" id="terminalAllOpen" '+(c.allOpen?'checked':'')+' onchange="changeTerminal(this)">本批没有已完结实例</label>'+
 '<div class="row"><div role="status" id="completionSummary">'+terminalSummary()+'</div>'+
 '<button class="primary" id="confirmTerminal" onclick="confirmTerminals()" '+(ready||!c.ends.length&&!c.allOpen?'disabled':'')+'>确认完成条件</button></div></section>'
}
function filterTerminal(){$('#terminalList').innerHTML=terminalChoices($('#findTerminal')?.value||'')}
function changeTerminal(input){
 const c=rule.completion
 let ends=new Set(c.ends),allOpen=false
 if(input.id==='terminalAllOpen'){
  ends.clear()
  allOpen=input.checked
  for(const el of document.querySelectorAll('[name=terminal]'))el.checked=false
 }else{
  const node=d.ns[Number(input.value)].n
  if(input.checked)ends.add(node);else ends.delete(node)
  $('#terminalAllOpen').checked=false
 }
 cancelFrozen()
 rule.completion={confirmed:false,ends:[...ends],allOpen}
 $('#completionState').innerHTML=tag('待确认','warm')
 $('#completionSummary').innerHTML=terminalSummary()
 $('#confirmTerminal').disabled=!ends.size&&!allOpen
 $('#preview').innerHTML='<h2>模拟结果</h2><p>请先确认完成条件</p>'
 dirty()
}
function confirmTerminals(){
 const c=rule.completion
 if(!c||(!c.ends.length&&!c.allOpen))return toast('请先确认完成条件')
 const seen=new Set(d.list.map(x=>x.a.at(-1).n))
 if(c.ends.some(x=>!seen.has(x))||c.ends.length&&c.allOpen)return toast('请先确认完成条件')
 cancelFrozen()
 rule.completion={...c,confirmed:true}
 rule.end=c.ends[0]||d.paths[0].seq.at(-1)
 $('#completionState').innerHTML=tag('已确认')
 $('#confirmTerminal').disabled=true
 calc()
 persist()
}
