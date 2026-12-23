// The latest workspace and named checkpoints share one local IndexedDB store.
let db,ready=false,saveTick,dbState='连接中',lastSaved=0,saveVersion=0
let holds=Object.create(null)
let agentText='',floor=35,proposal=null,selectedGate='hours',zoom=1,positions={},agentLog=null
function initDesk(){
 resetAI();resetResearch();resetOps();Ship.restore();Industries.restore()
 holds=Object.create(null)
 agentText='';proposal=null;agentLog=null;selectedGate='hours';positions={};zoom=1
}
function picture(){
 return {decisions:DecisionDesk.snapshot(),fieldStudies:FieldDesk.snapshot(),trialSelection:TrialDesk.snapshot(),learning:ModelDesk.snapshot(),tracking:RiskDesk.snapshot(),industries:Industries.snapshot(),shipping:Ship.snapshot(),reviewSettings:[...reviewSettings],studyHours,studyClean,spaceName,ctrl,pathA,pathB,priorRuns,signals,rows:d.rows,title,rule,rev,run,holds,steps,standard,owners,docs,training,budget,mins,sla,limit,positions,zoom,floor:Number.isFinite(floor)&&floor>=16&&floor<=100?floor:35,agentLog,page,currentBatch,settings,rsTab,onPublic}
}
function applyPicture(s){
 const data=mine(s.rows)
 d=data;initLab();initDesk()
 ctrl=s.ctrl||newControls();pathA=s.pathA||0;pathB=s.pathB??pathB;priorRuns=s.priorRuns||[];signals=Object.assign(Object.create(null),s.signals);title=s.title;rule=s.rule;rev=s.rev;run=s.run;steps=s.steps;standard=s.standard;spec=d.paths[standard].seq
 holds=Object.assign(Object.create(null),s.holds);owners=s.owners;docs=Object.assign(Object.create(null),s.docs);training=s.training
 budget=s.budget;mins=s.mins;sla=s.sla;limit=s.limit;positions=s.positions;zoom=s.zoom;floor=s.floor;agentLog=s.agentLog
 currentBatch=s.currentBatch||null;settings={...defaults(),...s.settings};rsTab=s.rsTab||0;onPublic=!!s.onPublic
 Ship.restore(s.shipping);Industries.restore(s.industries);RiskDesk.restore(s.tracking);ModelDesk.restore(s.learning);TrialDesk.restore(s.trialSelection);FieldDesk.restore(s.fieldStudies);DecisionDesk.restore(s.decisions)
 reviewSettings=reviewDefaults.map((v,i)=>{const x=s.reviewSettings?.[i];return Number.isInteger(x)&&x>=0&&x<=reviewMax[i]?x:v})
 studyHours=[24,48,72,120,168].includes(s.studyHours)?s.studyHours:72;studyClean=s.studyClean!==false
 go(s.page)
}
function statusDB(t){
 dbState=t
 const el=$('#sync')
 if(el)el.textContent=t
}
function tx(mode,fn){
 return new Promise((resolve,reject)=>{
   const t=db.transaction('spaces',mode)
   let req=fn(t.objectStore('spaces'))
   t.oncomplete=()=>resolve(req?.result)
   t.onabort=()=>reject(t.error)
 })
}
function persist(){
 if(!db||!ready)return
 const stamp=++saveVersion
 statusDB('正在保存')
 const time=Date.now()
 return saveRetry(()=>stamp===saveVersion&&ready?tx('readwrite',s=>s.put({...picture(),time},'latest')):null,ms=>new Promise(resolve=>setTimeout(resolve,ms))).then(()=>{
 if(stamp===saveVersion){lastSaved=time;statusDB('已保存到本机')}
 }).catch(()=>{if(stamp===saveVersion)statusDB('重试失败 · 请导出')})
}
function dirty(){
 if(!ready||!db)return
 clearTimeout(saveTick)
 statusDB('正在保存')
 saveTick=setTimeout(persist,150)
}
async function boot(){
 let state
 try{
 db=await new Promise((ok,fail)=>{
 const req=indexedDB.open('ProcessLens-03',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('spaces')
 req.onsuccess=()=>ok(req.result)
 req.onerror=()=>fail(req.error)
 req.onblocked=()=>fail(Error('blocked'))
 })
 state=await tx('readonly',s=>s.get('latest'))
 }catch{db=null}
 try{if(state){spaceName=state.spaceName||spaceName;applyPicture(state)}else restoreDemo()}catch{db=null;restoreDemo()}
 if(typeof location!=='undefined'){
  if(location.hash==='#learning')go(22)
  if(location.hash==='#learning-demo')ModelDesk.example('boston311')
  if(location.hash==='#trials')go(23)
  if(location.hash==='#trial-demo')TrialDesk.example()
  const fieldRoute=()=>{if(/^#field(?:-|$)/.test(location.hash||''))FieldDesk.route(location.hash);else if(/^#team(?:-|$)/.test(location.hash||''))TeamDesk.route(location.hash);else DecisionDesk.route(location.hash)}
  fieldRoute()
  window.addEventListener('hashchange',fieldRoute)
  if(location.hash==='#industry')go(20)
  if(location.hash==='#reviews')go(21)
  if(location.hash==='#review-demo')RiskDesk.example()
 }
 ready=true
 if(db){lastSaved=state?.time||0;statusDB('已保存到本机');persist()}else statusDB('仅本次会话')
 document.addEventListener('change',dirty)
 window.addEventListener('pagehide',persist)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
}
let marks=[]
async function vault(){
 if(!db)return popup('本机存档','<p>当前环境未提供 IndexedDB，刷新后会丢失进度。建议用普通浏览器窗口打开在线版。</p>')
 try{
 const keys=(await tx('readonly',s=>s.getAllKeys())).filter(k=>k.startsWith('m-')).reverse()
 marks=await Promise.all(keys.map(async k=>[k,await tx('readonly',s=>s.get(k))]))
 popup('本机存档','<p>自动保存当前日志、规则、已确认的分派、训练样本、复核进度、预警批次、模型版本和干预实验。定时器、未提交文本和预览不保存。只在当前浏览器及站点生效。</p><div class="block">'+head('当前工作区',tag(dbState))+'<p>'+esc(title)+' · '+d.list.length+' 笔</p><label>快照名称<input id="markName" maxlength="36" placeholder="例如 调整前的规则"></label>'+btn('新建快照','checkpoint()','primary')+'</div>'+head('历史快照',tag(marks.length+' / 6','blue'))+
 (marks.map(([k,v],i)=>'<div class="mark">'+head(esc(v.label),btn('恢复','recall('+i+')')+btn('删除','forget('+i+')','tiny'))+'<p>'+new Date(v.time).toLocaleString()+' · '+v.rows.length+' 条事件</p></div>').join('')||'<p>还没有手动快照</p>')+'<br>'+btn('清空所有本机工作区和快照','clearDesk()','tiny'))
 }catch{toast('读取存档失败')}
}
async function checkpoint(){
 if(marks.length>=6)return toast('请先删除一个旧快照')
 const time=Date.now(),label=$('#markName').value.trim()||title+' · '+new Date().toLocaleTimeString()
 try{await tx('readwrite',s=>s.put({...picture(),time,label},'m-'+time));await vault()}catch{toast('快照保存失败，请检查存储空间')}
}
function recall(i){
 if(!confirmUI('恢复快照会替换当前工作区并取消定时。快照之后新增的预警批次、复核、回填、模型版本和干预实验也会被替换。继续吗？'))return
 dlg.close();applyPicture(marks[i][1]);persist();toast('已恢复快照')
}
async function forget(i){
 if(!confirmUI('删除此快照？'))return
 await tx('readwrite',s=>s.delete(marks[i][0]));await vault()
}
async function clearDesk(){
 if(!confirmUI('永久清除本机的 ProcessLens 工作区和全部快照，恢复示例？'))return
 clearTimeout(saveTick);ready=false
 try{await tx('readwrite',s=>s.clear());marks=[];spaceName='默认工作区';dlg.close();RiskDesk.restore();ModelDesk.restore();TrialDesk.restore();FieldDesk.restore();DecisionDesk.restore();restoreDemo()}finally{ready=true;persist()}
}
