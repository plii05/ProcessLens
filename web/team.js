// Nothing in this controller is part of a local workspace snapshot. Credentials
// are returned once and the browser keeps only an HttpOnly session cookie.
const TeamDesk=(()=>{
 const {tr,title,stamp,original,note}=StudyUI
 const when=ms=>stamp(new Date(ms).toISOString())
 const lang=pair=>pair[english?1:0]
 const names={
  dispatch:['干预任务','Intervention tasks'],owner:['管理员','Owner'],editor:['编辑','Editor'],reviewer:['复核人','Reviewer'],viewer:['只读','Viewer'],
  field:['已有实验','Existing trial'],trial:['干预实验','Intervention'],targeting:['投放回测','Targeting'],
  pending:['待复核','Pending'],approved:['已通过','Approved'],changes:['需修改','Changes requested'],
  create:['创建团队','Create team'],join:['接受邀请','Join team'],login:['成员登录','Sign in'],logout:['退出团队','Sign out'],
  publish:['提交版本','Publish'],restore:['恢复版本','Restore'],review:['复核','Review'],comment:['评论','Comment'],
  invite:['生成邀请','Create invite'],cancel:['撤销邀请','Cancel invite'],rotate:['更换个人密钥','Rotate key'],
  role:['调整权限','Change role'],revoke:['停用成员','Deactivate'],list:['实验库','Experiments'],members:['成员管理','Members'],
  recover:['恢复团队实验','Recover team studies'],inbox:['消息中心','Inbox'],database:['数据管理','Data management'],backup:['请求备份','Backup requested'],
  audit:['操作审计','Activity log'],detail:['版本记录','History'],preview:['共享预览','Share preview']
 }
 const errors={
  CONFIRM:['请先核对差异并输入 RESTORE。','Review differences and type RESTORE.'],
  UNCHANGED:['实验内容一致，无需恢复。','Studies match. No recovery needed.'],
  ARCHIVE_FULL:['归档空间不足，未覆盖当前实验。请下载本机副本。','Archive full. Studies unchanged. Download a local copy.'],
  CORRUPT:['快照校验失败，未执行恢复。','Snapshot verification failed. Recovery stopped.'],
  ARCHIVE_OFFLINE:['归档服务暂时不可用，请稍后刷新。','Archive unavailable. Refresh and try again.'],
  PREVIEW_EXPIRED:['预览已过期或数据已更新。请重新预览快照。','Preview expired or records changed. Preview the snapshot again.'],
  SNAP_SIZE:['单份快照最多 32 MiB、10 万条审计记录，请核对数据管理中的用量。','Snapshots are limited to 32 MiB and 100,000 audit entries. Check Data management.'],
  DB_SIZE:['超出备份限制。文件上限为 64 MiB，审计记录上限为 10 万条。','Backup limits are 64 MiB and 100,000 activity entries.'],
  DB_ROOM:['请使用当前团队的备份文件。','Choose a backup from this team.'],
  DB_CHANGED:['备份期间实验已更新，请重新获取完整快照。','Data changed during export. Retry to take a consistent snapshot.'],
  DB_INVALID:['校验未通过。请检查文件格式、内容及实验记录，再重新下载。','Check the file format and study records, then try a fresh export.'],
  DENIED:['密钥或邀请码无效、已失效或已使用。','Key or invitation is invalid, expired or used.'],
  SETUP_DENIED:['创建密码不正确。','Incorrect setup password.'],
  SETUP:['尚未设置团队创建密码。','Setup password is unavailable.'],
  ORIGIN:['请从工作台的原始地址重新打开。','Reopen the workbench on its original host.'],
  SIGN_IN:['会话已结束，请用个人密钥重新登录。','Session ended. Sign in again with your personal key.'],
  UNAVAILABLE:['暂时无法连接数据库，请刷新核对后再操作。','Storage unavailable. Refresh to verify before retrying.'],
  UNBOUND:['此环境未绑定团队数据库。','No team database is bound here.'],
  FORBIDDEN:['当前角色无此权限，请刷新确认权限。','Your role does not allow this. Refresh to check permissions.'],
  INVALID:['请检查名称、说明、分组和金额字段。','Check names, notes, assignments and amounts.'],
  SELF_REVIEW:['请其他管理员或复核人独立复核。','Another owner or reviewer must review this version.'],
  CONFLICT:['其他成员已更新记录。请刷新查看差异，重新确认后再提交。','The record changed. Refresh and check the differences before submitting.'],
  CONTEXT:['当前浏览器已切换成员。请刷新后重新操作。','The signed-in member changed. Refresh this page.'],
  NOT_FOUND:['记录已不存在，请刷新列表。','Record missing. Refresh the list.'],
  DUPLICATE:['该团队内已有同名成员或实验，请更换名称。','Member or experiment name already taken.'],
  REVIEWED:['这一版已有复核结论，请刷新。','This revision was already reviewed. Refresh.'],
  QUOTA:['已达到团队容量上限，请参阅使用说明。','Team capacity reached. Open Help for limits.'],
  SLOW:['尝试次数过多，请一分钟后重试。','Too many attempts. Try again in a minute.'],
  SIZE:['请求过大，请缩短说明。','Request too large. Shorten the note.']
 }
 const label=k=>names[k]?lang(names[k]):esc(k)
 const badge=s=>tag(label(s),s==='changes'?'warm':s==='approved'?'':'blue')
 const button=(text,act,cl='secondary')=>btn(text,'TeamDesk.'+act,cl)
 const tabs=(keys,active,method)=>'<div class="tdTabs">'+keys.map(k=>`<button aria-pressed="${active===k}" onclick="TeamDesk.${method}('${k}')">${label(k)}${k==='inbox'?'<span id="tdUnread" class="tdUnread">'+(state.unread||'')+'</span>':''}</button>`).join('')+'</div>'
 const opt=(s,name,sel)=>`<option value="${esc(s)}" ${sel?'selected':''}>${esc(name)}</option>`
 const roles=r=>['viewer','editor','reviewer'].map(k=>opt(k,label(k),r===k)).join('')
 const submit=t=>'<button type="submit" class="primary">'+t+'</button>'
 const memo=(required=false)=>`<textarea name="note" maxlength="500" ${required?'required':''} aria-label="${tr('填写说明','Write a note')}" placeholder="${tr('填写说明，勿写个人信息或机密内容','Add a note without private or confidential details')}"></textarea>`
 const offline=()=>typeof location==='undefined'||location.protocol==='file:'
 let state=null,current=null,viewId='list',auth='login',busy=false,error='',generation=0,example=false,oneTime=null
 let choices=[],selected=0,base=0,rev=1,other=0,events=[],cursor=null
 const canEdit=()=>!example&&['owner','editor'].includes(state?.actor?.role)
 const canReview=()=>['owner','reviewer'].includes(state?.actor?.role)
 const up=()=>page===26
 const dispatchState=()=>up()&&viewId==='dispatch'&&!example&&!oneTime&&state?.actor&&state.dispatch?state:null
 const dispatchRequest=input=>{
  if(!up()||!state?.actor||example||oneTime||busy||!input.action.startsWith('dispatch'))return
  return request(input)
 }
 const dispatchError=()=>error
 function leave(){
  DispatchDesk.clear();stopLive();resetPrivate()
  generation++;state=current=oneTime=null;error='';busy=example=false;auth='login';viewId='list'
  choices=[];events=[];cursor=null
 }
 function enter(){if(!offline()&&!state&&!busy&&!example)request({action:'status'})}
 function route(hash){
  if(hash==='#team-demo'){leave();demo();return}
  if(hash==='#team'){leave();go(26)}
 }
 function redraw(){if(up())render()}
 function loginTab(tab){if(!busy){auth=tab;error='';redraw()}}
 function selectRevision(v){
  rev=Number(v)
  other=rev>1?rev-1:current.head>1?current.head:0
  redraw()
 }
 function setDetail(record){
  current=record;viewId='detail';rev=record.head;other=rev-1
 }
 function resetPrivate(){
  plan=null;dbPreview=null;dbMessage='';savedDraft=null;auditBefore=null;pending=false;notice=''
  current=null;events=[];choices=[];cursor=null;viewId='list'
 }
 // Separate read-only synchronization from foreground submissions. A changing
 // epoch invalidates every outstanding read, including downloads on team exit.
 let dispose=null,scheduled=null,running=false,rescan=false,serial=0
 let pulse='',online=0,onlineIds=[],pending=false,notice='',auditBefore=null
 let dbPreview=null,dbMessage='',savedDraft=null,syncFailed=false
 function stopLive(){
  syncFailed=false;dispose?.();dispose=null;clearTimeout(scheduled);scheduled=null;serial++
  running=rescan=false;pulse='';online=0;onlineIds=[];notice='';pending=false
 }
 function setPulse(mode,count=0,ids=[]){
  pulse=mode;online=count;onlineIds=ids
  const el=$('#tdPulse')
  if(el){el.textContent=connection();el.setAttribute?.('data-state',mode)}
  if(viewId==='members')state?.members?.forEach((m,i)=>{
   const line=$('#tdOnline'+i)
   if(line)line.textContent=presence(m)
  })
 }
 function presence(m){
  return pulse==='live'&&m.active?onlineIds.includes(m.id)?tr('在线','Online'):tr('离线','Offline'):''
 }
 function connection(){
  if(pulse==='live')return tr('实时同步 · '+online+' 人在线','Live · '+online+' online')
  if(pulse==='offline')return tr('离线，等待重连','Offline · reconnecting')
  if(pulse==='poll')return state?.local?tr('本机定时同步','Local polling'):tr('定时同步 · 正在重连','Polling · reconnecting')
  return tr('正在连接','Connecting')
 }
 function watch(){
  if(!state?.actor||oneTime||example||!up()){stopLive();return}
  if(dispose)return
  dispose=TeamLive.connect({room:state.team.id,actor:state.actor.id,local:state.local,
   status:setPulse,signal:reason=>{
    if(reason==='context'){endSession('CONTEXT');return}
    if(reason==='expired'&&!busy){endSession('SIGN_IN');return}
    schedule()
   }})
 }
 function endSession(code){
  DispatchDesk.clear()
  generation++;stopLive();resetPrivate();oneTime=null;busy=false
  state={ready:true,local:state?.local,canCreate:state?.canCreate};auth='login';error=code
  redraw()
 }
 function schedule(){
  if(!dispose)return
  if(busy||running){rescan=true;return}
  if(scheduled!==null)return
  scheduled=setTimeout(()=>{scheduled=null;reconcile()},120)
 }
 async function query(input){
  const timer=new AbortController(),time=setTimeout(()=>timer.abort(),['snapshot','snapshotDownload','recoveryPreview','recover'].includes(input.action)?90000:18000)
  try{
   const res=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json','X-ProcessLens':'1'},
    credentials:'same-origin',redirect:'error',signal:timer.signal,body:JSON.stringify(input)})
   const data=await res.json()
   if(!res.ok)throw Object.assign(new Error(data.code||'UNAVAILABLE'),{info:data})
   return data
  }finally{clearTimeout(time)}
 }
 function currentRequest(){
  if(viewId==='detail'&&current)return {action:'detail',id:current.id}
  if(viewId==='audit')return {action:'audit',...(auditBefore?{before:auditBefore}:{})}
  if(viewId==='inbox')return {action:'inbox',before:state.inbox?.before??null}
  if(viewId==='database')return {action:'database'}
  if(viewId==='dispatch'){
   const id=state.dispatch?.board?.id
   return id?{action:'dispatchList',id}:{action:'dispatchList'}
  }
  return {action:'status'}
 }
 function editing(){
  if(viewId==='preview'||plan||viewId==='dispatch'&&dlg.open)return true
  if(viewId==='members'&&state.members?.some((m,i)=>{
   const sel=$('#tdRole'+i)
   return m.active&&m.role!=='owner'&&sel?.value&&sel.value!==m.role
  }))return true
  if(viewId==='members'&&$('#tdArea [name=permission]')?.value&&$('#tdArea [name=permission]').value!=='viewer')return true
  return !!($('#tdArea textarea')?.value||document.activeElement?.closest?.('#tdArea input,#tdArea textarea,#tdArea select'))
 }
 function updateBanner(){
  const el=$('#tdUpdates'),badge=$('#tdUnread')
  if(el)el.textContent=message()
  if(badge)badge.textContent=state?.unread||''
 }
 function message(){
  if(syncFailed)return tr('同步暂时中断，将自动重试。','Sync interrupted. Retrying automatically.')
  if(state?.actor?.role==='owner'&&state?.archiveAlarm)return tr('归档任务异常，请打开「数据管理」查看备份状态。','Backup alert. Check Data management.')
  if(pending)return tr('团队内容有更新。已保留当前输入，请先核对最新记录再提交。','Updates available. Your draft is unchanged. Check the latest record before submitting.')
  const due=state?.dispatchDue
  if(due?.mine)return tr('我的干预任务 '+due.mine+' 项，已逾期 '+due.overdue+' 项。','My intervention tasks · '+due.mine+' open, '+due.overdue+' overdue. ')+notice
  return notice
 }
 function oldDraft(){
  const value=$('#tdArea textarea')?.value
  return value?{value,v:current?.head,title:current?.title}:null
 }
 function savedText(){
  if(!savedDraft)return ''
  return '<div class="tdNote"><b>'+tr('未提交的草稿','Unsubmitted draft')+
   (savedDraft.v?' · v'+savedDraft.v:'')+'</b><p>'+original(savedDraft.value)+'</p>'+
   button(tr('清除草稿','Clear draft'),'clearDraft()','tiny')+'</div>'
 }
 function clearDraft(){savedDraft=null;redraw()}
 async function reconcile(){
  if(!dispose||!state?.actor)return
  if(busy||running){rescan=true;return}
  const id=serial,ticket=generation,room=state.team.id,actor=state.actor.id,view=viewId,record=current?.id
  const stale=()=>id!==serial||ticket!==generation||!up()||view!==viewId||record!==current?.id
  running=true;rescan=false
  try{
   const check=await query({action:'sync',room,actor})
   if(stale()){if(id===serial)rescan=true;return}
   if(check.actor.id!==actor||check.team.id!==room)return endSession('CONTEXT')
   if(check.epoch!==state.epoch){
    const held=oldDraft()
    stopLive();resetPrivate();state=null;redraw()
    await request({action:'status'})
    if(state?.actor?.id===actor&&up()){
     savedDraft=held;notice=tr('管理员已恢复实验，请重新核对最新版本。','An owner restored team studies. Check the latest versions.')
     redraw()
    }
    return
   }
   if(check.actor.role!==state.actor.role){
    stopLive();resetPrivate();state=null;redraw();return request({action:'status'})
   }
   if(state.archiveAlarm!==check.archiveAlarm){
    state.archiveAlarm=check.archiveAlarm
    updateBanner()
   }
   const oldDue=state.dispatchDue,nowDue=check.dispatchDue
   if(nowDue&&(oldDue?.mine!==nowDue.mine||oldDue?.overdue!==nowDue.overdue)){
    state.dispatchDue=nowDue;updateBanner()
   }
   if(syncFailed){syncFailed=false;updateBanner()}
   if(check.stamp===state.stamp&&check.unread===state.unread&&!pending)return
   const newMail=check.unread>state.unread
   if(newMail)notice=tr('收到新的团队消息，请到消息中心查看。','New team activity. Open the inbox to review.')
   const defer=()=>{pending=true;state.unread=check.unread;updateBanner()}
   if(editing()||error)return defer()
   const data=await query({...currentRequest(),room,actor})
   if(stale()){if(id===serial)rescan=true;return}
   if(data.actor?.id!==actor||data.team?.id!==room)return endSession('CONTEXT')
   if(data.actor.role!==state.actor.role){rescan=true;return}
   if(editing())return defer()
   if(data.experiment){
    const old=current.head
    current=data.experiment
    if(rev===old&&old!==current.head){rev=current.head;other=rev-1}
   }
   if(data.events){events=data.events;cursor=data.before}
   if(view==='database'&&data.stamp!==state.stamp&&dbPreview){dbPreview=null;dbMessage=tr('团队记录有更新，请重新选择文件以比较当前数据。','Records changed. Select the file again to refresh this comparison.')}
   state=data;pending=false
   redraw()
  }catch(e){
   if(stale())return
   if(['SIGN_IN','CONTEXT'].includes(e.message))return endSession(e.message)
   if(e.message==='FORBIDDEN'){stopLive();resetPrivate();state=null;redraw();return request({action:'status'})}
   syncFailed=true
   updateBanner()
   if(!scheduled)scheduled=setTimeout(()=>{scheduled=null;schedule()},6000)
  }finally{
   if(id===serial){running=false;if(rescan)schedule()}
  }
 }
 async function request(input,openVersion=0,keepView=false){
  if(busy||offline()||example||!up())return
  const ticket=++generation
  const prev=state,action=input.action
  if(state?.actor){input.room=state.team.id;input.actor=state.actor.id;input.epoch=state.epoch||0}
  const before=oldDraft()
  busy=true;error='';notice=''
  const wrap=$('#tdArea')
  wrap?.setAttribute?.('inert','')
  try{
   const data=await query(input)
   if(ticket!==generation||!up())return
   const {personal,invitation,experiment,events:log,...fresh}=data
   state=fresh
   if(fresh.actor?.id!==prev?.actor?.id||fresh.team?.id!==prev?.team?.id||fresh.actor?.role!==prev?.actor?.role||fresh.epoch!==prev?.epoch){
    stopLive();resetPrivate();auth='login'
   }else if(!keepView&&action==='status'){resetPrivate();auth='login'}
   if(experiment){
    setDetail(experiment);choices=[]
    if(openVersion&&experiment.versions.some(x=>x.v===openVersion)){
     rev=openVersion;other=rev>1?rev-1:current.head>1?current.head:0
    }
   }
   if(log){events=log;cursor=data.before;auditBefore=input.before??null;viewId='audit'}
   if(fresh.inbox)viewId='inbox'
   if(fresh.dispatch){
    viewId='dispatch'
    if(fresh.dispatch.history)DispatchDesk.showHistory(fresh)
   }
   if(fresh.database){viewId='database';plan=null;dbPreview=null;dbMessage=''}
   if(action==='logout')DispatchDesk.clear()
   if(personal)resetPrivate()
   if(personal||invitation)oneTime={key:personal||invitation,invite:!!invitation}
   if(['comment','review','publish'].includes(action))savedDraft=null
   pending=false
  }catch(e){
   if(ticket!==generation||!up())return
   const code=e.info?.code||'UNAVAILABLE'
   if(['SIGN_IN','CONTEXT'].includes(code))return endSession(code)
   if(action==='status'&&!state?.actor){resetPrivate();state={ready:false}}
   if(code==='FORBIDDEN'&&action!=='status'){stopLive();resetPrivate();state=null;busy=false;redraw();return request({action:'status'})}
   if(before&&state?.actor)savedDraft=before
   error=code
  }finally{
   if(ticket===generation){
    busy=false
    wrap?.removeAttribute?.('inert')
    redraw();watch()
    if(['login','status'].includes(action)&&state?.actor)DispatchDesk.auto(state)
    if(rescan)schedule()
   }
  }
 }
 function mail(action,value){
  if(busy||!state?.inbox||viewId!=='inbox')return
  if(action==='open'){
   const item=state.inbox.items[value]
   if(!item)return
   if(example){viewId='detail';selectRevision(item.v);return}
   return request({action:'detail',id:item.id},item.v)
  }
  if(example)return
  const before=state.inbox.before
  if(action==='read')return request({action,seq:value,before})
  if(action==='readAll')return request({action,through:value,before})
  if(action==='inbox')return request({action,before:value})
 }
 function database(){
  if(example){
   const sample=TeamDatabase.demo(current,events)
   return TeamDatabase.view(sample.info,sample.preview,'',true)
  }
  return TeamDatabase.view(state.database,dbPreview,dbMessage,false,{status:state.archive,...plan})
 }
 // Only a server-held, team-scoped snapshot can be restored. A local file is
 // never posted. A ticket is bound to the owner session and the exact stamp.
 let plan=null
 function recover(form){
  const confirmation=form.elements.confirmation.value
  if(!plan||confirmation!=='RESTORE'||dbPreview)return
  return archive('recover',plan.selection,confirmation)
 }
 async function archive(op,id='',confirmation=''){
  if(busy||example||oneTime||viewId!=='database'||state?.actor?.role!=='owner'||!up())return
  if(op==='cancel'){plan=null;dbMessage='';error='';redraw();return}
  if(op==='refresh')return request({action:'database'})
  const action={create:'snapshot',download:'snapshotDownload',preview:'recoveryPreview',recover:'recover'}[op]
  if(!action)return
  if(op==='recover'&&(!plan||plan.selection!==id||confirmation!=='RESTORE'||dbPreview))return
  const ticket=++generation,room=state.team.id,actor=state.actor.id
  const input={action,room,actor,id}
  if(op==='recover')Object.assign(input,{token:plan.token,confirmation})
  plan=null;dbPreview=null;error='';pending=false;notice='';busy=true
  dbMessage=op==='recover'?tr('正在备份当前实验并复核快照，请勿重复提交。','Saving a safety copy and checking the selected snapshot…'):
   tr('正在核对归档记录…','Checking the archive…')
  redraw()
  let committed=false
  try{
   const data=await query(input)
   if(ticket!==generation||!up())return
   if(op==='download'){
    const {sha256,...image}=data.file
    TeamBackup.validate(image,room)
    if(sha256!==await TeamBackup.digest(image))throw Error('CORRUPT')
    if(ticket!==generation||!up())return
    save('ProcessLens-archive-'+id+'.json',JSON.stringify(data.file))
    dbMessage=tr('已校验快照并请求下载。请妥善保管文件。','Snapshot verified. Keep the downloaded file private.')
   }else if(op==='preview'){
    plan={...data,selection:id}
    dbMessage=tr('预览 5 分钟内有效。团队记录变化后须重新核对。','Preview valid for five minutes. Any new team activity requires a fresh check.')
   }else{
    committed=!!data.recovered
    if(committed){resetPrivate();viewId='database'}
    const fresh=await query({action:'database',room,actor})
    if(ticket!==generation||!up())return
    state=fresh
    dbMessage=committed?tr('恢复完成。可在「历史快照」中找到恢复前快照，核对后可再次恢复。','Recovery complete. The pre-restore snapshot is available in history.'):
     tr('已保存团队快照。','Team snapshot saved.')
   }
  }catch(e){
   if(ticket!==generation)return
   if(['SIGN_IN','CONTEXT','FORBIDDEN'].includes(e.message))return endSession(e.message)
   plan=null;dbMessage=''
   if(committed){resetPrivate();state=null;busy=false;redraw();return request({action:'status'})}
   error=e.message==='SIZE'?'SNAP_SIZE':e.message==='CONFLICT'?'PREVIEW_EXPIRED':
    (e.info?.code||e.message==='CORRUPT')?e.message:'UNAVAILABLE'
  }finally{
   if(ticket===generation){
    busy=false;redraw()
    if(op==='preview'&&plan)document.querySelector('.tdComparison')?.scrollIntoView?.({block:'start'})
    if(rescan)schedule()
   }
  }
 }
 async function databaseJob(file){
  if(busy||example||oneTime||viewId!=='database'||state?.actor?.role!=='owner'||!up())return
  const ticket=++generation,room=state.team.id,actor=state.actor.id
  const check=()=>{if(ticket!==generation||!up()||state?.team?.id!==room||state?.actor?.id!==actor)throw Error('STALE')}
  const page=async input=>{check();const result=await query({...input,room,actor});check();return result.database}
  busy=true;plan=null;dbPreview=null;error='';dbMessage=file?tr('正在核对文件与当前团队记录…','Comparing the file with the current team…'):tr('正在整理并校验团队记录…','Collecting and checking team records…')
  redraw()
  try{
   if(file){
    const result=await TeamBackup.preview(file,page,room)
    check();dbPreview=result;dbMessage=''
   }else{
    const snapshot=await TeamBackup.collect(page,room,true)
    check()
    save('ProcessLens-team-'+new Date(snapshot.at).toISOString().replace(/[:.]/g,'-')+'.json',JSON.stringify(snapshot))
    dbMessage=tr('已请求下载。请将文件妥善保存，再选择该文件验证备份。','Download requested. Keep the file private and select it below to verify it.')
    const result=await query({action:'database',room,actor})
    check();state=result
   }
  }catch(e){
   if(ticket!==generation)return
   if(e.info&&['SIGN_IN','CONTEXT','FORBIDDEN'].includes(e.message))return endSession(e.message)
   dbMessage=''
   error=e.message==='SIZE'?'DB_SIZE':e.message==='CONTEXT'?'DB_ROOM':e.message==='CONFLICT'?'DB_CHANGED':
    (e.info?.code||e.name==='AbortError'||e.name==='TypeError'&&!file)?'UNAVAILABLE':'DB_INVALID'
  }finally{
   if(ticket===generation){busy=false;redraw();if(rescan)schedule()}
  }
 }
 function backup(){return databaseJob(null)}
 function inspect(file){if(file)return databaseJob(file)}
 function access(form){
  const x=form.elements,body={action:auth}
  if(auth!=='login')body.name=x.nickname.value
  if(auth==='create'){body.team=x.team.value;if(x.password)body.password=x.password.value}
  else body.key=x.key.value
  form.reset();return request(body)
 }
 function refresh(){
  if(example){leave();go(26);return}
  if(viewId==='preview'&&!confirmUI(tr('返回实验列表核对最新数据？未提交的参数选择将重置。','Check the latest experiments? Unsubmitted selections will reset.')))return
  const draft=oldDraft()||savedDraft
  if(viewId==='detail')savedDraft=draft
  return request(currentRequest(),0,viewId!=='preview')
 }
 function changeView(k){
  if(busy||oneTime)return
  plan=null
  const refreshList=pending||viewId==='preview'
  error='';notice='';pending=false
  if(!example){
   if(k==='dispatch')return DispatchDesk.board(-1)
   if(k==='list'&&refreshList)return request({action:'status'})
   if(k==='audit'||k==='inbox'||k==='database')return request({action:k})
   if(k==='detail'&&current)return request({action:'detail',id:current.id},rev)
  }
  viewId=k;redraw()
 }
 function next(){if(cursor)return request({action:'audit',before:cursor})}
 function selectExperiment(i){
  if(example){changeView('detail');return}
  return request({action:'detail',id:state.experiments[i].id})
 }
 function prepare(edit){
  if(!canEdit())return
  try{
   choices=TeamAssets.candidates().filter(g=>!edit||g.payload.kind===current.kind)
   base=edit?current.head:0;selected=0;viewId='preview';error=''
  }catch{error='INVALID'}
  redraw()
 }
 function source(v){
  selected=+v
  const el=$('#tdPreview')
  if(el&&choices[selected])el.innerHTML=previewData(choices[selected].payload)
 }
 function publish(form){
  if(!canEdit()||!choices[selected]||viewId!=='preview')return
  const x=form.elements
  if(!x.confirmed.checked)return
  const body={action:'publish',base,note:x.note.value,payload:choices[selected].payload}
  if(base)body.id=current.id
  else body.title=x.studyTitle.value
  return request(body)
 }
 function post(form){
  const x=form.elements,stage=x.stage.value
  return request({action:stage==='comment'?'comment':'review',id:current.id,base:current.head,stage,note:x.note.value})
 }
 function restore(v){
  if(canEdit()&&confirmUI(tr('将这版汇总复制为新的待复核版本？所有旧版本都会保留。','Copy this revision to a new pending version? All previous versions remain.')))
   return request({action:'restore',id:current.id,base:current.head,from:v})
 }
 function invite(form){
  const role=form.elements.permission.value
  if(confirmUI(tr('生成一次性邀请码？接收人加入后可查看全部实验、匿名任务和费用。','Create a single-use invitation? New members can see all studies, anonymous tasks and costs.')))
   return request({action:'invite',role})
 }
 function member(i,remove=false){
  const user=state.members[i],role=remove?null:$('#tdRole'+i).value
  if(!remove&&role===user.role)return
  const q=remove?tr('停用此成员并注销其个人密钥？记录与署名将保留。','Deactivate this member and invalidate their key? Prior work stays credited.'):
   tr('将此成员的角色更改为','Change this member’s role to ')+label(role)+'?'
  if(confirmUI(user.name+' · '+q))return request({action:remove?'revoke':'role',id:user.id,previous:user.role,role})
 }
 function cancel(i){
  if(confirmUI(tr('撤销这个尚未使用的邀请码？','Revoke this unused invitation?')))return request({action:'cancel',id:state.invites[i].id})
 }
 function rotate(){
  if(confirmUI(tr('旧个人密钥将立即失效。请保存随后显示的新密钥。','Your current key will stop working. Save the new key when it appears.')))return request({action:'rotate'})
 }
 function logout(){
  if(confirmUI(tr('确认已保存个人密钥并退出团队？','Have you saved your personal key? Sign out?')))return request({action:'logout'})
 }
 function dismiss(){oneTime=null;redraw();watch();DispatchDesk.auto(state)}
 function toggleKey(){const el=$('#tdKey');el.type=el.type==='password'?'text':'password'}
 function choose(v){other=+v;redraw()}
 function exportData(){
  if(!canExport())return
  const data=viewId==='dispatch'?{boards:state.dispatch.boards,board:state.dispatch.board}:viewId==='inbox'?{inbox:state.inbox,unread:state.unread}:viewId==='audit'?{events,more:!!cursor}:viewId==='detail'?{experiment:current}:{experiments:state.experiments}
  save(example?'team-example.json':'team-'+viewId+'.json',JSON.stringify({version:'2.8.0',example,team:state.team.name,...data},null,2))
 }
 function help(){
  popup(tr('团队协作说明','Team collaboration'),'<div class="tdWrap"><p>'+tr('创建团队需要部署者设置的创建密码，默认沿用工作台密码。接受邀请只需一次性邀请码。每位成员用各自的个人密钥登录，密钥只显示一次。密钥丢失且没有已登录会话时无法找回，成员可由管理员停用后重新邀请。','Creation requires the deployment setup password, defaulting to the workbench password. Joining requires a one-use code. Save your personal key when it appears. A lost key cannot be recovered without a session. Owners can deactivate and re-invite a member.')+'</p><p>'+
  tr('管理员管理成员、提交和复核。编辑提交、恢复和评论。复核人独立复核、评论并查看审计。所有成员可查看匿名任务和费用，管理员和编辑可执行。恢复实验快照不回滚已执行的任务。每团队最多 100 个成员记录、50 个实验，每实验 30 个版本、200 条普通评论。','Owners manage members, publish and review. Editors publish, restore and comment. Reviewers assess, comment and read audits. All members can see anonymous tasks and costs. Owners and editors can act. Restoring studies leaves the task ledger intact. Limits per team are 100 member records and 50 experiments, with 30 versions and 200 comments per experiment.')+'</p><p>'+
  tr('同一成员再次登录会结束先前会话。会话有效期 12 小时。线上优先实时同步，断线时定时检查。消息中心可查看提交、评论和复核结果。管理员可在数据管理查看 90 天快照，先预览再恢复实验。','Signing in ends the previous session. Sessions last 12 hours. Live updates fall back to polling. The inbox tracks submissions, comments and reviews. Owners can compare and recover business snapshots in Data management.')+'</p></div>')
 }
 function demo(renderNow=true){
  if(busy)return
  const ts=Date.UTC(2026,11,1,9),who=tr('示例编辑','Sample editor'),reviewer=tr('示例复核人','Sample reviewer')
  stopLive();resetPrivate();example=true;error='';oneTime=null
  const make=(v,coverage,stage,note)=>({v,by:who,author:'edit',stage,note,at:ts+600000*(v-1),from:null,payload:{kind:'targeting',settings:{...TargetingCore.defaults,coverage}}})
  const entry={id:'example',title:tr('零售邮件 · 覆盖范围调整','Retail campaign · audience size'),head:2,kind:'targeting',by:who,updated:ts+900000,stage:'approved'}
  state={actor:{name:reviewer,role:'reviewer',id:'review'},team:{name:tr('协作示例','Team demo')},experiments:[entry]}
  const feedback=(v,type,note)=>({v,type,by:reviewer,author:'review',note,at:ts+300000+(v-1)*600000})
  setDetail({...entry,versions:[make(2,25,'approved',tr('按本期 8,000 个名额重新估计。','Recalculated for the 8,000 available slots.')),make(1,50,'changes',tr('首版按覆盖一半客户测算。','Initial estimate at 50% reach.'))],
   comments:[feedback(2,'approved',tr('按 8,000 个名额试点，另行核实实际成本。','Pilot with 8,000 slots. Verify actual costs separately.')),feedback(1,'changes',tr('可用名额为 8,000，请调整覆盖率。','Reduce reach to the 8,000 available slots.'))]})
  events=[4,3,2,1].map(seq=>({seq,at:ts+300000*(seq-1),name:seq%2?who:reviewer,role:seq%2?'editor':'reviewer',action:seq%2?'publish':'review',subject:'example',detail:seq>2?'v2':'v1'}))
  state.inbox=TeamInbox.demo(current);state.unread=1
  cursor=null;if(renderNow)go(26)
 }
 function accessPanel(){
  const create=auth==='create',join=auth==='join'
  const online=state?.ready&&!offline()
  const preview=`<section class="tdIntro"><small>PROCESSLENS　/　${tr('版本记录','REVISION HISTORY')}</small>
   <h2>${tr('从提交到复核，保留每次修改','Follow every revision through review')}</h2>
   <p>${tr('比较两个版本的投放名额和成本，查看复核意见与操作记录。','Compare campaign sizes and costs, then inspect reviewer feedback and activity.')}</p>
   <div class="tdSteps"><div><b>v1</b><span>${tr('覆盖 50% · 16,000 人','50% reach · 16,000')}</span>${badge('changes')}</div>
   <div><b>v2</b><span>${tr('覆盖 25% · 8,000 人','25% reach · 8,000')}</span>${badge('approved')}</div></div>
   ${button(tr('查看只读示例 →','Open read-only example →'),'demo()','primary')}
   <p>${tr('示例使用虚构的团队记录，不需要账号。','Fictional team history. No account required.')}</p></section>`
  const form=`<section><div class="row"><h2>${tr('进入团队','Team access')}</h2>
    ${online?tag(state.local?tr('本机 SQLite','Local SQLite'):tr('云端 SQLite 已连接','Cloud SQLite connected')):''}</div>
    ${tabs(['login','join','create'],auth,'loginTab')}
    <form onsubmit="event.preventDefault();TeamDesk.access(this)" autocomplete="off">
    ${create?`<label>${tr('团队名称','Team name')}<input name="team" maxlength="60" required></label>`:''}
    ${auth!=='login'?`<label>${tr('团队内显示名','Display name')}<input name="nickname" maxlength="32" required></label>`:''}
    ${create&&state?.local?'':`<label>${create?tr('创建密码','Setup password'):join?tr('一次性邀请码','Single-use invitation'):tr('个人密钥','Personal key')}
     <input type="password" name="${create?'password':'key'}" required maxlength="160" autocomplete="off"></label>`}
    <p>${create?(state?.local?tr('仅本机开发环境。数据保存在该电脑。','Loopback development. Stored on this computer.'):tr('由部署者创建。未单独配置时使用工作台密码，勿输入 API Key。','For the operator. Defaults to the workbench password. Never enter an API key.')):
     join?tr('邀请码 24 小时内有效，仅可兑换一次。','Invitations expire in 24 hours and work once.'):
     tr('使用创建或加入团队后获得的密钥。登录有效期为 12 小时。','Use the key issued when you created or joined your team. Sessions last 12 hours.')}</p>
    ${create&&!state?.canCreate?note(lang(errors.SETUP),true):submit(label(auth))}</form></section>`
  const inactive=`<section><h2>${offline()?tr('离线演示','Offline demo'):tr('团队连接','Team connection')}</h2><p>${offline()?tr('单文件版可查看示例。共享、复核与审计需要连接团队数据库。','Preview the example offline. A server is required to collaborate.'):state?tr('暂时无法连接，请稍后重试。','Connection unavailable. Try again later.'):tr('正在检查团队数据库…','Checking team storage…')}</p>
    ${offline()?'<a href="https://processlens.lee00c-05.workers.dev/#team" target="_blank" rel="noopener noreferrer">'+tr('打开在线工作台 ↗','Open online workspace ↗')+'</a>':button(tr('重新连接','Reconnect'),'refresh()')}</section>`
  return '<div class="tdAccess">'+preview+(online?form:inactive)+'</div>'
 }
 function issued(){
  const invitation=oneTime.invite
  return `<section class="tdIssue"><h2>${invitation?tr('一次性邀请码已生成','Single-use invite created'):tr('保存个人密钥','Save your personal key')}</h2>
   <p>${invitation?tr('通过安全渠道单独交给受邀人。24 小时后失效，使用一次后作废。','Share privately with the intended member. Expires in 24 hours or on first use.'):
    tr('这是下次登录团队的唯一凭据。请保存在密码管理器中，切勿分享。','This is your only sign-in key. Store it in a password manager and keep it private.')}</p>
   ${note(tr('离开后无法再次查看。','You cannot display this key again after leaving.'),true)}
   <label>${invitation?tr('邀请码','Invitation'):tr('个人密钥','Personal key')}<input type="password" readonly id="tdKey" autocomplete="off" value="${esc(oneTime.key)}" onclick="this.select()"></label>
   <div class="row">${button(tr('显示或隐藏','Show or hide'),'toggleKey()')}${button(tr('已保存，继续','Saved, continue'),'dismiss()','primary')}</div></section>`
 }
 function library(){
  const all=state.experiments
  return `<section><div class="row"><h2>${label('list')} · ${all.length}</h2>
   ${canEdit()?button(tr('＋ 共享实验','＋ Share experiment'),'prepare(false)','primary'):''}</div>
   ${all.length?table(tr('实验名称|内容|最新版本|复核状态|提交人|最近操作','Experiment|Type|Head|Status|Author|Updated'),
    all.map((s,i)=>[button(original(s.title),'selectExperiment('+i+')','link'),label(s.kind),'v'+s.head,badge(s.stage),original(s.by),when(s.updated)])):
    '<p>'+tr('还没有共享实验。管理员或编辑可提交本机的实验汇总。','No shared experiments. An editor or owner can publish an aggregate from this browser.')+'</p>'}
   <p>${tr('共享内容仅对本团队成员可见。点击实验名称查看历史、评论和版本差异。','Only this team can access shared entries. Open an experiment for versions, comments and comparisons.')}</p></section>`
 }
 function previewData(p){
  return (base?'<h3>'+tr('相对于当前版的变化','Changes from current version')+'</h3>'+TeamAssets.diff(current.versions[0].payload,p):'')+
   '<details open><summary>'+tr('核对汇总','Review summary')+'</summary>'+TeamAssets.inspect(p)+'</details>'+
   '<details><summary>'+tr('将上传的全部实验字段','All experiment fields to be sent')+'</summary><pre>'+esc(JSON.stringify(p,null,2))+'</pre></details>'
 }
 function preview(){
  const back=button(tr('取消','Cancel'),"changeView('"+(base?'detail':'list')+"')")
  if(!choices.length)return '<section>'+back+note(tr('当前没有同类实验结果。请先在对应页面载入数据。','No matching results. Load a matching experiment first.'))+'</section>'
  return `<section><div class="row"><h2>${base?original(current.title)+' · v'+(base+1):label('preview')}</h2>${back}</div>
   <p>${tr('可选来源取自本机「真实实验」「零售投放回测」以及已有结果的「干预实验」。原始日志、个人编号和导入的组名不会随汇总上传。','Choose an existing trial, retail replay or intervention with outcomes. Raw logs, individual IDs and imported arm labels stay local.')}</p>
   <form onsubmit="event.preventDefault();TeamDesk.publish(this)">
   ${base?'':`<label>${tr('实验名称','Experiment name')}<input name="studyTitle" required maxlength="80"></label>`}
   <label>${tr('要共享的汇总','Summary to share')}<select onchange="TeamDesk.source(this.value);this.form.elements.confirmed.checked=false">${choices.map((c,i)=>opt(i,c.label,i===selected)).join('')}</select></label>
   <div id="tdPreview">${previewData(choices[selected].payload)}</div>
   ${memo()}<label class="tdCheck"><input name="confirmed" type="checkbox" required>
   ${tr('确认将标题、说明和上方汇总保存到团队数据库，所有成员均可查看，历史版本将保留。','Save the title, note and summary to the team database. All members can view them and revision history is retained.')}</label>
   ${submit(tr('确认提交待复核版本','Submit for review'))}</form></section>`
 }
 function detail(){
  const s=current,latest=rev===s.head,v=s.versions.find(g=>g.v===rev)
  const prior=s.versions.find(g=>g.v===other)
  const allowReview=canReview()&&v.author!==state.actor.id&&v.stage==='pending'
  const list=s.versions.map(g=>`<button aria-pressed="${rev===g.v}" onclick="TeamDesk.selectRevision(${g.v})"><b>v${g.v}</b> ${badge(g.stage)}<span>${original(g.by)}</span><small>${when(g.at)}</small></button>`).join('')
  const feedback=s.comments.filter(g=>g.v===rev)
  const discussion=feedback.map(g=>`<div class="tdNote"><div>${badge(g.type)}　${original(g.by)}　<small>${when(g.at)}</small></div><p>${original(g.note)}</p></div>`).join('')
  const compose=latest&&!example&&state.actor.role!=='viewer'?`<form onsubmit="event.preventDefault();TeamDesk.post(this)">
   <label>${tr('操作','Action')}<select name="stage">${['comment',...(allowReview?['approved','changes']:[])].map(k=>opt(k,label(k),k==='comment')).join('')}</select></label>
   ${memo(true)}${submit(tr('提交意见','Submit feedback'))}
   <small>${tr('复核结论按版本锁定，不能自行复核，也不会触发业务执行。','Decisions are fixed per version. No self-review or automatic execution.')}</small></form>`:''
  return `<section class="tdRecord"><div class="row"><h2>${original(s.title)}</h2>
   ${canEdit()?button(tr('提交新版本','New revision'),'prepare(true)','primary'):''}</div>
   <p>${label(s.kind)} · ${tr('当前最新版本','Current revision')} v${s.head}</p>
   <div class="tdColumns"><div class="tdRail">${list}</div>
   <div class="tdMain"><div class="row"><h3>v${rev}　${badge(v.stage)}　${original(v.by)}</h3>
   ${!latest&&canEdit()?button(tr('恢复为新版本','Copy as new revision'),'restore('+v.v+')'):''}</div>
   <p>${v.from?tr('恢复自','Restored from ')+'v'+v.from+' · ':''}${original(v.note)}</p>
   ${prior?`<label class="tdCompare">${tr('对比基准','Compare with')}<select onchange="TeamDesk.choose(this.value)">${s.versions.filter(g=>g.v!==rev).map(g=>opt(g.v,'v'+g.v,g.v===other)).join('')}</select><b>v${other} → v${rev}</b></label>
    ${TeamAssets.diff(prior.payload,v.payload)}`:''}
   <details ${prior?'':'open'}><summary>${tr('查看该版本实验汇总','View this revision')}</summary>${TeamAssets.inspect(v.payload)}</details>
   <h3>${tr('评论与复核','Discussion and review')} · ${feedback.length}</h3>${discussion}${compose}
   </div></div></section>`
 }
 function members(){
  const roster=table(tr('显示名|当前角色|改为|操作','Member|Role|Change to|Actions'),state.members.map((m,i)=>{
   const edit=m.active&&m.role!=='owner'
   return [original(m.name)+'<span class="tdRoster" id="tdOnline'+i+'">'+presence(m)+'</span>',m.active?badge(m.role):tag(tr('已停用','Inactive'),'warm'),
    edit?`<select id="tdRole${i}" aria-label="${tr('目标角色','New role')} ${i+1}">${roles(m.role)}</select>`:'—',
    edit?button(tr('保存','Save'),'member('+i+')','tiny')+' '+button(tr('停用','Disable'),'member('+i+',true)','tiny'):'—']
  }))
  return `<section><h2>${tr('邀请成员','Invite a member')}</h2>
   <p>${tr('成员均可查看实验、匿名任务和费用。编辑和管理员可派单与执行，编辑可评论、提交与恢复。复核人可评论、复核和查看操作审计。','All members can see studies, anonymous tasks and costs. Editors and owners can run tasks. Editors also comment, publish and restore. Reviewers comment, review and inspect activity.')}</p>
   <form class="tdInline" onsubmit="event.preventDefault();TeamDesk.invite(this)"><label>${tr('邀请角色','Invite as')}<select name="permission">${roles('viewer')}</select></label>${submit(label('invite'))}</form>
   ${state.invites.length?table(tr('待使用邀请|角色|失效时间|操作','Pending|Role|Expires|Action'),state.invites.map((r,i)=>[r.id.slice(0,8),label(r.role),when(r.expires),button(label('cancel'),'cancel('+i+')','tiny')])):''}
   </section><section><h2>${label('members')}</h2>${roster}<p>${tr('停用会同时撤销会话与登录密钥，历史署名、成员记录及名称仍保留。','Deactivation revokes sessions and keys. Attribution, member slots and names remain reserved.')}</p></section>`
 }
 function audit(){
  const subject=id=>state.experiments.find(g=>g.id===id)?.title||state.members?.find(g=>g.id===id)?.name||id.slice(0,8)
  return '<section><div class="row"><h2>'+label('audit')+'</h2>'+button(tr('返回最新','Most recent'),"changeView('audit')",'tiny')+'</div><p>'+
   tr('每页最多 50 条。审计记录保留操作、操作者和对象，不记录密钥、实验内容或评论原文。','Up to 50 entries per page. Activity contains actors, operations and targets. It excludes secrets, experiment content and comment text.')+'</p>'+
   table(tr('序号|时间|成员|角色|操作|对象|详情','No.|Time|Member|Role|Action|Subject|Details'),events.map(e=>[e.seq,when(e.at),original(e.name),label(e.role),label(e.action),original(subject(e.subject)),esc(e.detail)]))+
   (cursor?button(tr('更早记录','Older entries'),'next()'):'')+'</section>'
 }
 function view(){
  if(example&&state.team.name!==tr('协作示例','Team demo')){
   const saved={viewId,rev,other};demo(false);viewId=saved.viewId;rev=saved.rev;other=saved.other
  }
  const session=state?.actor
  const tools=button(tr('使用说明','Help'),'help()','tiny')+(example?button(tr('退出示例','Exit example'),'refresh()'):!offline()&&!oneTime?button(tr('刷新','Refresh'),'refresh()','tiny'):'')
  const top=title(tr('团队协作','Team workspace'),example?tr('只读演示 · 成员、复核和操作记录均为模拟数据。','Read-only example · members, reviews and activity are simulated.'):
   tr('共享实验汇总或匿名干预任务，跟踪执行与复核。','Share study summaries or anonymous tasks. Track delivery and review.'),tools)
  let body=''
  if(!session)body=accessPanel()
  else if(oneTime)body=issued()
  else{
   const nav=['list',...(current?['detail']:[]),...(example?[]:['dispatch']),'inbox',...(session.role==='owner'?['members']:[]),...(canReview()?['audit']:[]),
    ...(example||session.role==='owner'?['database']:[])]
   const indicator=example?'':'<span aria-live="polite" class="tdPulse" id="tdPulse" data-state="'+pulse+'">'+connection()+'</span>'
   body=`<div class="tdIdentity"><div><b>${original(state.team.name)}</b>　${original(session.name)}　${badge(session.role)}${indicator}</div>
   ${example?tag(tr('只读示例','Read only'),'blue'):'<div>'+button(label('rotate'),'rotate()','tiny')+' '+button(label('logout'),'logout()','tiny')+'</div>'}</div>`+
   tabs(nav,viewId,'changeView')+'<div class="tdUpdates" id="tdUpdates" role="status">'+message()+'</div>'+savedText()+
   ({list:library,preview,detail,members,audit,database,dispatch:()=>DispatchDesk.view(state),inbox:()=>TeamInbox.view(state.inbox,state.unread,example)}[viewId])()
  }
  return top+'<div class="tdWrap" id="tdArea" '+(busy?'inert':'')+'>'+note(error?lang(errors[error]||errors.UNAVAILABLE):'',true)+body+'</div>'
 }
 function canExport(){return !!state?.actor&&!oneTime&&!busy&&viewId!=='preview'&&viewId!=='database'}
 return {view,dispatchState,dispatchRequest,dispatchError,route,archive,recover,mail,backup,inspect,clearDraft,leave,enter,access,changeView,loginTab,refresh,selectRevision,selectExperiment,prepare,publish,post,
  invite,member,cancel,logout,rotate,source,restore,exportData,canExport,choose,dismiss,toggleKey,next,help,demo}
})()
