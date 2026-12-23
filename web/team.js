// Nothing in this controller is part of a local workspace snapshot. Credentials
// are returned once and the browser keeps only an HttpOnly session cookie.
const TeamDesk=(()=>{
 const {tr,title,stamp,original,note}=StudyUI
 const when=ms=>stamp(new Date(ms).toISOString())
 const lang=pair=>pair[english?1:0]
 const names={
  owner:['管理员','Owner'],editor:['编辑','Editor'],reviewer:['复核人','Reviewer'],viewer:['只读','Viewer'],
  field:['已有实验','Existing trial'],trial:['干预实验','Intervention'],targeting:['投放回测','Targeting'],
  pending:['待复核','Pending'],approved:['已通过','Approved'],changes:['需修改','Changes requested'],
  create:['创建团队','Create team'],join:['接受邀请','Join team'],login:['成员登录','Sign in'],logout:['退出团队','Sign out'],
  publish:['提交版本','Publish'],restore:['恢复版本','Restore'],review:['复核','Review'],comment:['评论','Comment'],
  invite:['生成邀请','Create invite'],cancel:['撤销邀请','Cancel invite'],rotate:['更换个人密钥','Rotate key'],
  role:['调整权限','Change role'],revoke:['停用成员','Deactivate'],list:['实验库','Experiments'],members:['成员管理','Members'],
  audit:['操作审计','Activity log'],detail:['版本记录','History'],preview:['共享预览','Share preview']
 }
 const errors={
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
 const tabs=(keys,active,method)=>'<div class="tdTabs">'+keys.map(k=>`<button aria-pressed="${active===k}" onclick="TeamDesk.${method}('${k}')">${label(k)}</button>`).join('')+'</div>'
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
 function leave(){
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
  current=null;events=[];choices=[];cursor=null;viewId='list'
 }
 async function request(input){
  if(busy||offline()||example||!up())return
  const ticket=++generation
  const prev=state,action=input.action
  if(state?.actor){input.room=state.team.id;input.actor=state.actor.id}
  busy=true;error=''
  const wrap=$('#tdArea')
  if(wrap)wrap.setAttribute?.('inert','')
  const timer=new AbortController(),time=setTimeout(()=>timer.abort(),18000)
  try{
   const res=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json','X-ProcessLens':'1'},
    credentials:'same-origin',redirect:'error',signal:timer.signal,body:JSON.stringify(input)})
   const data=await res.json()
   if(ticket!==generation||!up())return
   if(!res.ok){
    if(data.code==='SIGN_IN'||data.code==='CONTEXT'){
     resetPrivate();state={ready:true,local:data.local??prev?.local,canCreate:data.canCreate??prev?.canCreate};auth='login'
    }else if(action==='status'){resetPrivate();state={ready:false}}
    if(data.code==='FORBIDDEN'){resetPrivate();state=null}
    error=data.code||'UNAVAILABLE'
    return
   }
   const {personal,invitation,experiment,events:log,before,...fresh}=data
   state=fresh
   if(fresh.actor?.id!==prev?.actor?.id||action==='status'){resetPrivate();auth='login'}
   if(experiment){setDetail(experiment);choices=[]}
   if(log){
    events=log;cursor=before;viewId='audit'
   }
   if(personal||invitation)oneTime={key:personal||invitation,invite:!!invitation}
  }catch{
   if(ticket!==generation||!up())return
   if(action==='status'){resetPrivate();state={ready:false}}
   error='UNAVAILABLE'
  }finally{
   clearTimeout(time)
   if(ticket===generation){
    busy=false
    wrap?.removeAttribute?.('inert')
    redraw()
   }
  }
 }
 function access(form){
  const x=form.elements,body={action:auth}
  if(auth!=='login')body.name=x.nickname.value
  if(auth==='create'){body.team=x.team.value;if(x.password)body.password=x.password.value}
  else body.key=x.key.value
  form.reset();return request(body)
 }
 function refresh(){
  if(example){leave();go(26);return}
  if(viewId==='detail'&&current)return request({action:'detail',id:current.id})
  return request({action:'status'})
 }
 function changeView(k){
  if(busy||oneTime)return
  error=''
  if(k==='audit'&&!example)return request({action:'audit'})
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
  if(confirmUI(tr('生成一次性邀请码？接收人加入后可查看团队内所有实验。','Create a single-use invitation? The recipient can see all team experiments after joining.')))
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
 function dismiss(){oneTime=null;redraw()}
 function toggleKey(){const el=$('#tdKey');el.type=el.type==='password'?'text':'password'}
 function choose(v){other=+v;redraw()}
 function exportData(){
  if(busy||oneTime||!state?.actor)return
  const data=viewId==='audit'?{events,more:!!cursor}:viewId==='detail'?{experiment:current}:{experiments:state.experiments}
  save(example?'team-example.json':'team-'+viewId+'.json',JSON.stringify({version:'2.6.0',example,team:state.team.name,...data},null,2))
 }
 function help(){
  popup(tr('团队协作说明','Team collaboration'),'<div class="tdWrap"><p>'+tr('创建团队需要部署者设置的创建密码，默认沿用工作台密码。接受邀请只需一次性邀请码。每位成员用各自的个人密钥登录，密钥只显示一次。密钥丢失且没有已登录会话时无法找回，成员可由管理员停用后重新邀请。','Creation requires the deployment setup password, defaulting to the workbench password. Joining requires a one-use code. Save your personal key when it appears. A lost key cannot be recovered without a session. Owners can deactivate and re-invite a member.')+'</p><p>'+
  tr('管理员管理成员、提交和复核。编辑提交、恢复和评论。复核人独立复核、评论并查看审计。只读成员查看实验。每团队最多 100 个成员记录、50 个实验，每实验 30 个版本、200 条普通评论。','Owners manage members, publish and review. Editors publish, restore and comment. Reviewers assess, comment and read audits. Viewers inspect experiments. Limits per team are 100 member records and 50 experiments, with 30 versions and 200 comments per experiment.')+'</p><p>'+
  tr('同一成员再次登录会结束先前会话。会话有效期 12 小时。页面按需刷新。导出仅含当前列表、实验历史或当前审计页。','Signing in ends the previous session. Sessions last 12 hours. Refresh to see colleagues’ changes. Export covers the current list, experiment history or audit page.')+'</p></div>')
 }
 function demo(renderNow=true){
  if(busy)return
  const ts=Date.UTC(2026,11,1,9),who=tr('示例编辑','Sample editor'),reviewer=tr('示例复核人','Sample reviewer')
  example=true;error='';oneTime=null
  const make=(v,coverage,stage,note)=>({v,by:who,author:'edit',stage,note,at:ts+600000*(v-1),from:null,payload:{kind:'targeting',settings:{...TargetingCore.defaults,coverage}}})
  const entry={id:'example',title:tr('零售邮件 · 覆盖范围调整','Retail campaign · audience size'),head:2,kind:'targeting',by:who,updated:ts+900000,stage:'approved'}
  state={actor:{name:reviewer,role:'reviewer',id:'review'},team:{name:tr('协作示例','Team demo')},experiments:[entry]}
  const feedback=(v,type,note)=>({v,type,by:reviewer,author:'review',note,at:ts+300000+(v-1)*600000})
  setDetail({...entry,versions:[make(2,25,'approved',tr('按本期 8,000 个名额重新估计。','Recalculated for the 8,000 available slots.')),make(1,50,'changes',tr('首版按覆盖一半客户测算。','Initial estimate at 50% reach.'))],
   comments:[feedback(2,'approved',tr('按 8,000 个名额试点，另行核实实际成本。','Pilot with 8,000 slots. Verify actual costs separately.')),feedback(1,'changes',tr('可用名额为 8,000，请调整覆盖率。','Reduce reach to the 8,000 available slots.'))]})
  events=[4,3,2,1].map(seq=>({seq,at:ts+300000*(seq-1),name:seq%2?who:reviewer,role:seq%2?'editor':'reviewer',action:seq%2?'publish':'review',subject:'example',detail:seq>2?'v2':'v1'}))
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
   return [original(m.name),m.active?badge(m.role):tag(tr('已停用','Inactive'),'warm'),
    edit?`<select id="tdRole${i}" aria-label="${tr('目标角色','New role')} ${i+1}">${roles(m.role)}</select>`:'—',
    edit?button(tr('保存','Save'),'member('+i+')','tiny')+' '+button(tr('停用','Disable'),'member('+i+',true)','tiny'):'—']
  }))
  return `<section><h2>${tr('邀请成员','Invite a member')}</h2>
   <p>${tr('只读可查看所有实验。编辑可评论、提交与恢复。复核人可评论、复核和查看操作审计。','Viewers can read all experiments. Editors comment, publish and restore. Reviewers comment, review and inspect activity.')}</p>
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
   tr('只共享已确认的实验汇总，保留每次提交和复核记录。','Share confirmed summaries and keep a history of changes and decisions.'),tools)
  let body=''
  if(!session)body=accessPanel()
  else if(oneTime)body=issued()
  else{
   const nav=['list',...(current?['detail']:[]),...(session.role==='owner'?['members']:[]),...(canReview()?['audit']:[])]
   body=`<div class="tdIdentity"><div><b>${original(state.team.name)}</b>　${original(session.name)}　${badge(session.role)}</div>
   ${example?tag(tr('只读示例','Read only'),'blue'):'<div>'+button(label('rotate'),'rotate()','tiny')+' '+button(label('logout'),'logout()','tiny')+'</div>'}</div>`+
   tabs(nav,viewId,'changeView')+({list:library,preview,detail,members,audit}[viewId])()
  }
  return top+'<div class="tdWrap" id="tdArea" '+(busy?'inert':'')+'>'+note(error?lang(errors[error]||errors.UNAVAILABLE):'',true)+body+'</div>'
 }
 function canExport(){return !!state?.actor&&!oneTime&&!busy&&viewId!=='preview'}
 return {view,route,leave,enter,access,changeView,loginTab,refresh,selectRevision,selectExperiment,prepare,publish,post,
  invite,member,cancel,logout,rotate,source,restore,exportData,canExport,choose,dismiss,toggleKey,next,help,demo}
})()
