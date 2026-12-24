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
 return {impact:ImpactDesk.snapshot(),decisions:DecisionDesk.snapshot(),fieldStudies:FieldDesk.snapshot(),trialSelection:TrialDesk.snapshot(),learning:ModelDesk.snapshot(),tracking:RiskDesk.snapshot(),industries:Industries.snapshot(),shipping:Ship.snapshot(),reviewSettings:[...reviewSettings],studyHours,studyClean,spaceName,ctrl,pathA,pathB,priorRuns,signals,rows:d.rows,title,rule,rev,run,holds,steps,standard,owners,docs,training,budget,mins,sla,limit,positions,zoom,floor:Number.isFinite(floor)&&floor>=16&&floor<=100?floor:35,agentLog,page,currentBatch,settings,rsTab,onPublic}
}
function applyPicture(s){
 const data=mine(s.rows)
 d=data;initLab();initDesk()
 ctrl=s.ctrl||newControls();pathA=s.pathA||0;pathB=s.pathB??pathB;priorRuns=s.priorRuns||[];signals=Object.assign(Object.create(null),s.signals);title=s.title;rule=s.rule;rev=s.rev;run=s.run;steps=s.steps;standard=s.standard;spec=d.paths[standard].seq
 if(typeof migrateTerminalRules==='function')migrateTerminalRules()
 holds=Object.assign(Object.create(null),s.holds);owners=s.owners;docs=Object.assign(Object.create(null),s.docs);training=s.training
 budget=s.budget;mins=s.mins;sla=s.sla;limit=s.limit;positions=s.positions;zoom=s.zoom;floor=s.floor;agentLog=s.agentLog
 currentBatch=s.currentBatch||null;settings={...defaults(),...s.settings};rsTab=s.rsTab||0;onPublic=!!s.onPublic
 Ship.restore(s.shipping);Industries.restore(s.industries);RiskDesk.restore(s.tracking);ModelDesk.restore(s.learning);TrialDesk.restore(s.trialSelection);FieldDesk.restore(s.fieldStudies);DecisionDesk.restore(s.decisions);ImpactDesk.restore(s.impact)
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
// Revision checks happen inside the same readwrite transaction as the write.
// A separate generation fences off all pages opened before a local reset.
let vaultBase='',vaultGeneration='',vaultDraft='',vaultWarning='',vaultDirty=false,vaultChannel
let vaultSignature='',vaultPending=Promise.resolve(),vaultCopies=[]
const vaultID=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
const vaultVersion=v=>v?.vaultRevision||(v?'legacy-'+(v.time||0):'')
const vaultEpoch=v=>v?.vaultGeneration||''
const vaultText=(zh,en)=>typeof english!=='undefined'&&english?en:zh
// Page navigation alone is not an edit. Comparing the local picture also
// filters out renders triggered by team notifications and uncommitted forms.
const vaultKey=state=>JSON.stringify({...state,page:null})
function vaultWatch(state){
 vaultBase=vaultVersion(state);vaultGeneration=vaultEpoch(state)
 lastSaved=state?.time||0
}
function vaultSignal(){
 try{vaultChannel?.postMessage('refresh')}catch{}
}
function vaultState(reason=''){
 vaultWarning=reason
 const messages={
  stale:['其他页面有更新','另一个页面已保存新进度。重新载入后再编辑，当前页面的修改将单独保留。'],
  draft:['已另存冲突副本','另一个页面已保存新进度。此页修改已单独保存在本机存档中，不会覆盖最新进度。'],
  reset:['工作区已在别处清空','另一个页面已清空本机数据。此页已停止保存，重新载入前请导出所需内容。'],
  failed:['保存失败 · 请导出','本机保存失败，请检查可用空间。关闭或重新载入前请导出所需内容。']
 }
 const node=$('#sync')
 if(node?.style)node.style.color=reason?'#a14a10':''
 statusDB(reason?messages[reason][0]:'已保存到本机')
 let bar=$('#vaultWarning')
 if(!reason){bar?.remove?.();return}
 if(!bar&&document.createElement){
  bar=document.createElement('div')
  bar.id='vaultWarning';bar.className='block';bar.setAttribute('role','alert')
  bar.style.cssText='margin:12px 3%;background:#fff4de;color:#764408'
  $('header').after(bar)
 }
 if(bar)bar.innerHTML=head('<span>'+messages[reason][1]+'</span>','<span class="row">'+
  (reason==='draft'?btn('查看副本','vault()','tiny'):'')+
  (reason==='failed'?btn('重试保存','persist()','tiny'):btn('重新载入','vaultReload()','tiny'))+'</span>')
}
async function vaultCheck(){
 if(!ready||!db)return
 try{
  const remote=await tx('readonly',s=>s.get('latest'))
  if(!ready||vaultVersion(remote)===vaultBase)return
  if(vaultEpoch(remote)!==vaultGeneration)vaultState('reset')
  else if(!vaultWarning)vaultState('stale')
 }catch{} // Notifications are advisory. The commit itself always checks.
}
function vaultMutate(fn){
 return new Promise((resolve,reject)=>{
  const t=db.transaction('spaces','readwrite'),s=t.objectStore('spaces'),read=s.get('latest')
  let result,failed
  read.onsuccess=()=>{
   try{result=fn(s,read.result)}
   catch(e){failed=e;t.abort()}
  }
  t.oncomplete=()=>resolve(result)
  t.onabort=()=>reject(failed||t.error)
 })
}
async function vaultCommit(image,prior=null,switchKey=''){
 const signature=vaultKey(image)
 if(!prior&&signature===vaultSignature)return 'same'
 // Freeze nested task and review records before IndexedDB yields control.
 image=structuredClone(image)
 const record={...image,time:Date.now(),vaultRevision:vaultID(),vaultGeneration}
 const state=await vaultMutate((s,current)=>{
  if(vaultEpoch(current)!==vaultGeneration)return 'reset'
  if(vaultVersion(current)!==vaultBase){
   // Keep one recovery copy per editing page, outside the manual snapshot
   // quota. Never save a partially switched workspace as the original.
   if(prior&&vaultKey(prior)===vaultSignature)return vaultDraft?'draft':'stale'
   if(!vaultDraft)vaultDraft='draft:'+vaultID()
   s.put({...(prior||image),time:record.time,copyVersion:record.vaultRevision},vaultDraft)
   return 'draft'
  }
  if(prior){
   s.add(prior,'space:'+prior.spaceName)
   if(switchKey)s.delete(switchKey)
   else{
    // A recovery copy may have reserved this name after the dialog opened.
    const name='space:'+image.spaceName
    s.add({},name);s.delete(name)
   }
  }
  s.put(record,'latest')
  return 'saved'
 })
 if(state==='saved'){
  vaultWatch(record);vaultSignature=signature;vaultSignal()
 }else{
  if(state==='draft')vaultSignature=prior?vaultKey(prior):signature
  vaultState(state)
 }
 return state
}
function persist(){
 if(!db||!ready)return
 clearTimeout(saveTick)
 const stamp=++saveVersion
 if(!vaultWarning)statusDB('正在保存')
 // Serialize this page's writes, including retries. Coalescing never skips
 // the revision update of an already-committed earlier write.
 const task=()=>saveRetry(async()=>{
  if(stamp!==saveVersion||!ready)return
  const result=await vaultCommit(picture())
  if(stamp!==saveVersion)return
  vaultDirty=false
  if(result==='saved'||result==='same'&&(!vaultWarning||vaultWarning==='failed'))vaultState()
 },ms=>new Promise(resolve=>setTimeout(resolve,ms)))
 vaultPending=vaultPending.then(task).catch(()=>{if(stamp===saveVersion){vaultDirty=true;vaultState('failed')}})
 return vaultPending
}
function dirty(){
 if(!ready||!db)return
 clearTimeout(saveTick);vaultDirty=true
 if(!vaultWarning)statusDB('正在保存')
 saveTick=setTimeout(persist,150)
}
function vaultFlush(){if(vaultDirty)return persist()}
async function vaultReload(){
 if(!ready||!confirmUI(vaultText('重新载入最新工作区？未提交的表单和定时任务将被取消。','Reload the latest workspace? This discards unsubmitted forms and timers.')))return
 await persist()
 if(vaultWarning!=='failed'&&!vaultDirty)location.reload()
}
function vaultListen(){
 // No user data or workspace keys are sent over this optional channel.
 if(typeof BroadcastChannel!=='undefined'){
  try{vaultChannel=new BroadcastChannel('processlens-local');vaultChannel.onmessage=vaultCheck}catch{}
 }
 window.addEventListener('focus',vaultCheck)
 window.addEventListener('pageshow',vaultCheck)
 window.addEventListener('pagehide',vaultFlush)
 document.addEventListener('visibilitychange',()=>document.hidden?vaultFlush():vaultCheck())
 document.addEventListener('change',dirty)
}
async function boot(){
 if(typeof words!=='undefined')Object.assign(words,{
  '其他页面有更新':'Changes in another tab',
  '另一个页面已保存新进度。重新载入后再编辑，当前页面的修改将单独保留。':'Another tab saved changes. Reload to edit the latest version. Any edits here will be saved separately.',
  '已另存冲突副本':'Copy saved locally',
  '另一个页面已保存新进度。此页修改已单独保存在本机存档中，不会覆盖最新进度。':'Another tab saved changes. This tab’s edits are in a separate recovery copy under Snapshots.',
  '工作区已在别处清空':'Cleared in another tab',
  '另一个页面已清空本机数据。此页已停止保存，重新载入前请导出所需内容。':'Another tab cleared local data. Saving is paused. Export anything you need before reloading.',
  '保存失败 · 请导出':'Save failed · Export your work',
  '本机保存失败，请检查可用空间。关闭或重新载入前请导出所需内容。':'Could not save. Check local storage and export your work before closing or reloading.',
  '冲突副本':'Recovery copies','另存为工作区':'Save as workspace','重新载入':'Reload latest','查看副本':'View copies','重试保存':'Retry save',
  '保存在此浏览器中。另存为工作区后可切换查看，原工作区不会被替换。':'Save a copy as a separate local workspace to inspect it without replacing the original.'
 })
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
 vaultWatch(state)
 if(state?.vaultCleared)state=null
 }catch{db=null}
 try{if(state){spaceName=state.spaceName||spaceName;applyPicture(state)}else restoreDemo()}catch{db=null;restoreDemo()}
 if(typeof location!=='undefined'){
  if(location.hash==='#learning')go(22)
  if(location.hash==='#learning-demo')ModelDesk.example('boston311')
  const fieldRoute=()=>{
   if(/^#impact(?:-|$)/.test(location.hash||''))return ImpactDesk.route(location.hash)
   if(location.hash==='#execution')return TrialDesk.practice()
   if(location.hash==='#benefits')return TrialDesk.returnsDemo()
   if(location.hash==='#trials')return go(23)
   if(location.hash==='#trial-demo')return TrialDesk.example()
   if(/^#field(?:-|$)/.test(location.hash||''))FieldDesk.route(location.hash);else if(/^#team(?:-|$)/.test(location.hash||''))TeamDesk.route(location.hash);else DecisionDesk.route(location.hash)}
  fieldRoute()
  window.addEventListener('hashchange',fieldRoute)
  if(location.hash==='#industry')go(20)
  if(location.hash==='#reviews')go(21)
  if(location.hash==='#review-demo')RiskDesk.example()
 }
 ready=true
 if(!db)return statusDB('仅本次会话')
 // Opening a second tab never overwrites the active project.
 vaultSignature=vaultKey(picture());vaultState();vaultListen()
}
let marks=[]
function vaultCopyList(){
 if(!vaultCopies.length)return ''
 return head('冲突副本',tag(vaultCopies.length,'warm'))+'<p>保存在此浏览器中。另存为工作区后可切换查看，原工作区不会被替换。</p>'+
 vaultCopies.map(([key,v],i)=>'<div class="mark">'+head('<span data-original>'+esc(v.spaceName)+' · '+esc(v.title)+'</span>',
 btn('另存为工作区','vaultCopy('+i+')','tiny')+btn('删除','vaultCopy('+i+',true)','tiny'))+
 '<p>'+new Date(v.time).toLocaleString()+' · '+v.rows.length+' 条事件</p></div>').join('')
}
async function vaultCopy(i,remove=false){
 const [key,copy]=vaultCopies[i]
 const name=remove?'':prompt(vaultText('新工作区名称','New workspace name'))?.trim()
 if(remove&&!confirmUI(vaultText('删除此冲突副本？','Delete this recovery copy?')))return
 if(!remove&&!name)return
 if(!remove&&name.length>32)return toast(vaultText('名称最多 32 个字符','Use up to 32 characters'))
 try{
  const ok=await vaultMutate((s,latest)=>{
   if(vaultEpoch(latest)!==vaultGeneration||!remove&&name===latest?.spaceName)throw Error()
   const draft=s.get(key),result={done:false}
   draft.onsuccess=()=>{
    if(draft.result?.copyVersion!==copy.copyVersion)return
    if(remove)s.delete(key)
    else{
     const {copyVersion,time,...data}=draft.result
     s.add({...data,spaceName:name},'space:'+name)
    }
    result.done=true
   }
   return result
  })
  if(remove&&ok.done&&key===vaultDraft){vaultDraft='';vaultState('stale')}
  await vault()
  if(!ok.done)return toast(vaultText('副本已更新，请重新核对','Copy changed. Check the refreshed version.'))
  if(!remove)toast(vaultText('已另存为工作区','Saved as a workspace'))
 }catch{toast(vaultText('操作失败，请检查工作区重名或存储空间','Check for a duplicate name or insufficient local storage'))}
}
async function vault(){
 if(!db)return popup('本机存档','<p>当前环境未提供 IndexedDB，刷新后会丢失进度。建议用普通浏览器窗口打开在线版。</p>')
 try{
 const keys=(await tx('readonly',s=>s.getAllKeys())).filter(k=>k.startsWith('m-')||k.startsWith('draft:'))
 const listed=(await Promise.all(keys.map(async k=>[k,await tx('readonly',s=>s.get(k))]))).filter(([,v])=>v).sort((a,b)=>b[1].time-a[1].time)
 marks=listed.filter(([k])=>k.startsWith('m-'))
 vaultCopies=listed.filter(([k])=>k.startsWith('draft:'))
 popup('本机存档',vaultCopyList()+'<p>自动保存当前日志、规则、已确认的分派、训练样本、复核进度、预警批次、模型版本和干预实验。定时器、未提交文本和预览不保存。只在当前浏览器及站点生效。</p><div class="block">'+head('当前工作区',tag(dbState))+'<p>'+esc(title)+' · '+d.list.length+' 笔</p><label>快照名称<input id="markName" maxlength="36" placeholder="例如 调整前的规则"></label>'+btn('新建快照','checkpoint()','primary')+'</div>'+head('历史快照',tag(marks.length+' / 6','blue'))+
 (marks.map(([k,v],i)=>'<div class="mark">'+head(esc(v.label),btn('恢复','recall('+i+')')+btn('删除','forget('+i+')','tiny'))+'<p>'+new Date(v.time).toLocaleString()+' · '+v.rows.length+' 条事件</p></div>').join('')||'<p>还没有手动快照</p>')+'<br>'+btn('清空所有本机工作区和快照','clearDesk()','tiny'))
 }catch{toast('读取存档失败')}
}
async function checkpoint(){
 if(marks.length>=6)return toast('请先删除一个旧快照')
 const time=Date.now(),label=$('#markName').value.trim()||title+' · '+new Date().toLocaleTimeString()
 try{
  const state=await vaultMutate((s,latest)=>{
   if(vaultEpoch(latest)!==vaultGeneration)return 'reset'
   const req=s.getAllKeys()
   req.onsuccess=()=>{
    if(req.result.filter(k=>k.startsWith('m-')).length>=6){s.transaction.abort();return}
    s.add({...picture(),time,label},'m-'+vaultID())
   }
   return 'ok'
  })
  if(state==='reset'){dlg.close();return vaultState(state)}
  await vault()
 }catch{toast('快照保存失败，请检查存储空间')}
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
 if(!ready||!confirmUI('永久清除本机的 ProcessLens 工作区和全部快照，恢复示例？'))return
 clearTimeout(saveTick);ready=false;saveVersion++
 try{
  await vaultPending
  const marker={vaultCleared:true,vaultGeneration:vaultID(),vaultRevision:vaultID()}
  const state=await vaultMutate((s,latest)=>{
   if(vaultEpoch(latest)!==vaultGeneration)return 'reset'
   if(vaultVersion(latest)!==vaultBase)return vaultDraft?'draft':'stale'
   s.clear();s.add(marker,'latest');return 'ok'
  })
  dlg.close()
  if(state!=='ok')return vaultState(state)
  vaultWatch(marker);vaultSignal();vaultDraft='';vaultCopies=[];marks=[];spaceKeys=[];spaceName='默认工作区'
  RiskDesk.restore();ModelDesk.restore();TrialDesk.restore();FieldDesk.restore();DecisionDesk.restore();ImpactDesk.restore();restoreDemo()
  vaultSignature=vaultKey(picture());vaultDirty=false;vaultState()
 }catch{toast(vaultText('清空失败，请稍后重试','Could not clear local data. Try again.'))}
 finally{ready=true;if(vaultDirty)persist()}
}
