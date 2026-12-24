// Only anonymous B task numbers, deadlines and structured actions are sent.
// The mapping, outcomes, effect estimates and personal notes stay local.
const DispatchDesk=(()=>{
 const {tr,original,note,money,section}=StudyUI
 const {time,status,label,expired,when,fieldTime}=ActionDesk
 const kinds={contact:['主动联系','Contact'],check:['提前核查','Early check'],escalate:['升级处理','Escalation'],other:['其他措施','Other']}
 const kind=k=>tr(...kinds[k])
 const open=j=>j.state==='active'||j.state==='pending'
 const live=()=>TeamDesk.dispatchState()
 const tasks=b=>b.rows.filter(r=>r.arm==='B')
 const group=s=>s?.dispatch?.board
 const name=(s,id)=>s.dispatch.members.find(m=>m.id===id)?.name||id?.slice(0,8)||'—'
 const can=s=>['owner','editor'].includes(s.actor.role)
 const linked=(s,b)=>b?.trial?.execution?.link?.room===s.team.id
 const match=s=>RiskDesk.tracked().find(b=>linked(s,b)&&b.trial.execution.link.id===group(s)?.id)
 const fresh=b=>b?.trial?.execution&&!b.demo&&tasks(b).every(r=>r.intervention?.state==='pending'&&!r.intervention.version&&r.received==null&&r.cost==null)
 const send=o=>TeamDesk.dispatchRequest(o)
 let filter='all',offset=0,info='',formState=null,retry=null,preferred=null,opening=false,lock=false
 function clear(){filter='all';offset=0;info='';formState=retry=preferred=null;opening=lock=false}
 function enter(){
  preferred=TrialDesk.selected()
  opening=true
  go(26)
 }
 function auto(s){
  if(!opening||!s?.actor)return
  opening=false
  const id=linked(s,preferred)&&preferred.trial.execution.link.confirmed?preferred.trial.execution.link.id:null
  return send({action:'dispatchList',...(id?{id}:{})})
 }
 function board(i){
  const s=live(),id=s?.dispatch.boards[i]?.id
  filter='all';offset=0;info='';retry=formState=null
  return send({action:'dispatchList',...(id?{id}:{})})
 }
 const choose=(k,n=0)=>{filter=k;offset=n;render()}
 const notice=m=>{info=m;render()}
 function shareForm(){
  const f=$('#dpShare')
  if(f?.reportValidity())return share(+f.elements.batch.value,f.elements.kind.value)
 }
 async function share(i,k){
  const s=live(),b=RiskDesk.tracked()[i]
  if(!s||!can(s)||!fresh(b)||lock||!Object.hasOwn(kinds,k))return
  if(!globalThis.crypto?.randomUUID)return notice(tr('请在安全连接中使用团队功能。','Use a secure context for team actions.'))
  if(typeof ready!=='undefined'&&ready&&(!db||vaultWarning))return notice(tr('请先处理本机保存异常再共享。','Resolve local save issues before sharing.'))
  const x=b.trial.execution,dues=tasks(b).map(r=>r.intervention.due)
  if(x.link&&(!linked(s,b)||x.link.kind!==k))return notice(tr('请核对之前选择的团队和操作类别。','Check the original team and action type.'))
  if(!confirmUI(tr('确认已获授权，向「','Confirm authorization to share with “')+s.team.name+tr('」共享 ','” · ')+dues.length+tr(' 项 B 组任务？',' B tasks?')+'\n'+
   kind(k)+' · '+b.id+' · '+tr('仅共享随机队列编号、匿名序号、类别和截止时间。团队成员可查看，执行时会记录成员、状态、时间、原因码和费用。原编号、备注、结果和损失留在本机。共享后请在此团队执行，不能通过恢复快照撤回。','Share a random board ID, ordinal, category and deadline. Team members can see assignments, time, status, reason codes and costs. Case IDs, notes, outcomes and loss stay local. Manage shared tasks here. A snapshot restore will not undo sharing.')))return
  lock=true
  try{
   // Preserve an idempotency key across reloads before the first request.
   x.key??=crypto.randomUUID()
   x.link??={id:x.key,room:s.team.id,kind:k}
   await persist()
   if(s!==live()||!fresh(b)||!RiskDesk.tracked().includes(b)){
    if(x.link&&!x.link.requested){delete x.link;await persist()}
    return
   }
   if(typeof vaultWarning!=='undefined'&&vaultWarning||typeof ready!=='undefined'&&ready&&!db){
    if(x.link&&!x.link.requested){delete x.link;await persist()}
    return notice(tr('请先恢复本机保存并刷新团队。任务尚未发送。','Restore local storage and refresh Team. No tasks sent.'))
   }
   x.link.requested=true
   const payload={action:'dispatchCreate',id:x.key,kind:k,dues}
   await send(payload)
   if(group(live())?.id===x.key){x.link.confirmed=true;await persist()}
   else if(live()===s&&['INVALID','QUOTA','FORBIDDEN'].includes(TeamDesk.dispatchError())){delete x.link;await persist()}
  }finally{lock=false}
 }
 function pull(){
  const s=live(),b=s&&match(s)
  if(!b)return
  if(typeof ready!=='undefined'&&ready&&(!db||vaultWarning))return notice(tr('请先处理本机保存异常再取回。','Resolve local save issues before pulling changes.'))
  const p=group(s),rows=tasks(b)
  if(p.tasks.length!==rows.length||p.kind!==b.trial.execution.link.kind||rows.some((r,i)=>r.intervention.no!==p.tasks[i].no||r.intervention.due!==p.tasks[i].due))return notice(tr('本机队列与团队任务不匹配。','Local and team assignments differ.'))
  if(!confirmUI(tr('将当前已加载的执行状态、时间与费用同步到本机批次 ','Apply loaded statuses, times and costs to ')+b.id+tr('？两组结果和损失保持不变。','? Outcomes and losses stay local.')))return
  try{
   const edits=[]
   p.tasks.forEach((task,i)=>{
    const r=rows[i]
    if(task.version<=(r.intervention.cloudVersion??-1))return
    const next=structuredClone(r)
    if(Intervention.sync(next,{...task,owner:task.owner?name(s,task.owner):''}))edits.push([r,next])
   })
   for(const [r,next] of edits)Object.assign(r,next)
   b.trial.execution.link.confirmed=true
   b.trial.execution.link.syncedAt=Date.now()
   info=tr('本机已更新 '+edits.length+' 项，分组不变。','Updated '+edits.length+' local tasks. Assignments unchanged.')
   persist();render()
  }catch(e){notice(e.message)}
 }
 function back(){
  const b=match(live())
  if(!b)return
  TrialDesk.choose(RiskDesk.tracked().indexOf(b));TrialDesk.show(3)
 }
 async function update(no,op,data={},expected=null){
  const s=live(),p=group(s),j=p?.tasks[no-1]
  if(!j||!can(s)||expected&&(expected.id!==p.id||expected.version!==j.version))return
  const change={action:'dispatchUpdate',id:p.id,no,version:j.version,requestId:crypto.randomUUID(),op,...data}
  retry=change;info=''
  await send(change)
  if(TeamDesk.dispatchError()!=='UNAVAILABLE'&&retry===change)retry=null
 }
 function resend(){
  if(retry&&group(live())?.id===retry.id)return send({...retry})
 }
 function history(no){
  const s=live()
  return send({action:'dispatchHistory',id:group(s).id,no})
 }
 function showHistory(s){
  const h=s.dispatch.history
  popup(tr('任务记录','Task history'),h.length?
   table(tr('记录时间|操作人|动作|执行人|原因|执行时间|费用','Recorded|By|Action|Assignee|Reason|Action time|Cost'),h.map(e=>[
    time(e.recorded),original(name(s,e.actor)),label(e.op),original(name(s,e.owner)),label(e.reason),time(e.at),money(e.cost)])):
    note(tr('尚无任务操作。','No activity yet.')))
 }
 const button=(txt,act,css='tiny')=>btn(txt,'DispatchDesk.'+act,css)
 function openTask(no){
  const s=live(),p=group(s),j=p?.tasks[no-1]
  if(!j||!can(s))return
  const admin=s.actor.role==='owner',mine=j.owner===s.actor.id
  formState={no,id:p.id,version:j.version}
  const members=s.dispatch.members.filter(m=>m.id!==j.owner)
  const submit=(k,t)=>'<button type="submit" class="secondary" value="'+k+'">'+t+'</button>'
  const reasons=['capacity','unreachable','declined','ineligible','technical','other']
  popup(kind(p.kind)+' · #'+no,'<div class="ixDialog"><p>'+status(j)+' '+original(name(s,j.owner))+' · '+time(j.due)+'</p>'+
   '<form id="dpEdit" onsubmit="event.preventDefault();DispatchDesk.submit(this,event.submitter.value)">'+
   (open(j)?(j.state==='pending'?submit('claim',tr('认领此任务','Claim task')):'')+
    (mine&&j.state==='active'?'<div class="studyFields">'+fieldTime('at',tr('操作时间','Action time'))+
     '<label>'+tr('实际处理成本（元）','Processing cost (¥)')+'<input name="cost" type="number" min="0" max="1000000000" step="0.01"></label>'+
     '<label>'+tr('未执行或失败原因','Skip or failure reason')+'<select name="reason"><option value="">—</option>'+reasons.map(k=>'<option value="'+k+'">'+label(k)+'</option>').join('')+'</select></label></div><p>'+
      tr('记录整笔业务的变动成本，包括常规处理。','Include routine processing in total variable costs.')+'</p><div class="row">'+submit('done',tr('确认已执行','Delivered'))+submit('skipped',tr('未执行','Skipped'))+submit('failed',tr('失败','Failed'))+'</div>':'')+
    ((admin||mine)&&members.length?'<div class="ixFind"><select name="target" aria-label="'+tr('转派给','Reassign to')+'"><option value="">'+tr('选择成员','Select member')+'</option>'+members.map(m=>'<option value="'+m.id+'">'+esc(m.name)+'</option>').join('')+'</select>'+submit('transfer',tr('转派','Transfer'))+'</div>':''):
    submit('reopen',tr('更正记录并由我接手','Reopen for correction and assign to me'))) +
   '<p id="dpError" role="alert"></p></form></div>')
 }
 function submit(f,op){
  const e=formState,x=f.elements,invalid=()=>{$('#dpError').textContent=tr('请核对接收人、时间、费用或未执行原因。','Check assignee, time, cost or reason.')}
  if(!e||!live())return
  let payload={}
  if(op==='transfer'){
   if(!x.target.value)return invalid()
   payload.owner=x.target.value
  }else if(op==='reopen'){
   if(!confirmUI(tr('重新打开并保留原记录？','Reopen and retain previous records?')))return
   payload.reason='correction'
  }else if(['done','skipped','failed'].includes(op)){
   payload={at:when(x.at.value),cost:x.cost.valueAsNumber,reason:op==='done'?'':x.reason.value}
   if(!Number.isFinite(payload.cost)||!Number.isSafeInteger(payload.at)||payload.at>Date.now()||op!=='done'&&!payload.reason)return invalid()
  }
  dlg.close();formState=null
  return update(e.no,op,payload,e)
 }
 function queue(s,p){
  const b=match(s),me=s.actor.id,all=p.tasks
  const groups={all:['全部','All'],pending:['待认领','Unclaimed'],mine:['我的待办','My tasks'],late:['超时未结','Overdue'],closed:['已结束','Closed']}
  const inGroup=(j,k)=>k==='all'||k==='pending'&&j.state==='pending'||k==='mine'&&j.owner===me&&open(j)||k==='late'&&expired(j)||k==='closed'&&!open(j)
  const rows=all.filter(j=>inGroup(j,filter))
  if(offset>=rows.length)offset=0
  const data=rows.slice(offset,offset+12).map(j=>{
   const available=can(s)&&(j.state==='pending'||s.actor.role==='owner'||j.owner===me)
   return ['#'+j.no,time(j.due)+(expired(j)?tag(tr('逾期','Overdue'),'warm'):''),status(j)+(j.reason?'<br>'+label(j.reason):''),original(name(s,j.owner)),time(j.at),money(j.cost),
    (available?button(tr('处理','Manage'),'openTask('+j.no+')'):'')+button(tr('历史','History'),'history('+j.no+')')]
  })
  const link=b?'<p>'+tr('本机对应批次 ','Local batch ')+original(b.id)+' · '+tr('上次取回 ','Last pull ')+time(b.trial.execution.link.syncedAt)+'</p><div class="row">'+button(tr('取回执行进度与成本','Pull progress and costs'),'pull()','primary')+button(tr('回到本机实验','Local trial'),'back()')+'</div>':''
  return section(kind(p.kind)+' · '+p.id.slice(0,8),link+note(tr('当前为匿名序号。原编号对照表仅保留在发起人的本机执行明细中。请在已授权业务系统中核对并执行。','Task numbers are anonymous. The originator retains the map in the local task CSV. Verify and act in the authorized business system.'))+
   '<div class="riskTabs">'+Object.keys(groups).map(k=>button(tr(...groups[k])+' '+all.filter(j=>inGroup(j,k)).length,"choose('"+k+"')",filter===k?'chosen':'')).join('')+'</div>'+
   (data.length?table(tr('任务|截止 UTC|状态|执行人|执行 UTC|费用|操作','Task|Due UTC|Status|Assignee|Action UTC|Cost|Actions'),data):note(tr('此组没有任务。','No matching tasks.')))+
   '<div class="row"><span>'+(rows.length?offset+1:0)+'–'+Math.min(rows.length,offset+12)+' / '+rows.length+'</span><div class="row">'+
   (offset?button(tr('上一页','Prev'),"choose('"+filter+"',"+(offset-12)+")"):'')+
   (rows.length>offset+12?button(tr('下一页','Next'),"choose('"+filter+"',"+(offset+12)+")"):'')+'</div></div>',
   button(tr('全部队列','All queues'),'board(-1)'))
 }
 function view(s){
  const {boards,board:p}=s.dispatch
  const items=RiskDesk.tracked().map((b,i)=>({b,i})).filter(({b})=>fresh(b)&&(!b.trial.execution.link||linked(s,b)&&!boards.some(m=>m.id===b.trial.execution.link.id)))
  const share=items.length&&can(s)?section(tr('共享本机任务','Share local tasks'),
   '<p>'+tr('仅可共享尚未处理的 B 组队列。原编号、特征、结果和损失留在本机，团队会看到匿名序号、截止时间、任务类别、执行人、操作记录与费用。','Only untouched B tasks are eligible. Source IDs, features, outcomes and losses remain local. Your team sees ordinals, deadlines, category, assignees, actions and costs.')+'</p>'+
   '<form id="dpShare" class="tdInline" onsubmit="event.preventDefault();DispatchDesk.shareForm()"><label>'+tr('本机批次','Local batch')+'<select name="batch">'+items.map(({b,i})=>'<option value="'+i+'" '+(b===preferred?'selected':'')+'>'+esc(b.id)+' · '+tasks(b).length+'</option>').join('')+'</select></label>'+
   '<label>'+tr('操作类别','Action')+'<select name="kind" required><option value="">—</option>'+Object.keys(kinds).map(k=>'<option value="'+k+'">'+kind(k)+'</option>').join('')+'</select></label><button type="submit" class="primary">'+tr('核对并共享','Review and share')+'</button></form>'):
   note(tr('可从「干预实验」共享尚未执行的真实 B 组任务。需管理员或编辑权限。','Share untouched B tasks from a local trial as an owner or editor.'))
  const list=section(tr('团队执行队列','Team task queues'),
    (boards.length?table(tr('类别 / 队列|创建时间|总数|已执行|待处理|逾期|我的待办|操作','Action / queue|Created|Total|Delivered|Open|Overdue|Mine|Action'),boards.map((v,i)=>[
     kind(v.kind)+' · '+v.id.slice(0,8),time(v.created),v.count,v.done,v.open,v.overdue,v.mine,button(tr('进入队列','Open'),'board('+i+')')])):note(tr('暂无共享任务。','No shared queues.')))+
    '<p>'+tr('任务记录独立保存，恢复实验快照不会撤回或重复派单。','The task ledger stays independent. Restoring a study snapshot never reissues or retracts work.')+'</p>')
  return note(esc(info))+(retry&&TeamDesk.dispatchError()==='UNAVAILABLE'?button(tr('重试同一请求','Retry same request'),'resend()'):'')+(p?queue(s,p):list+share)
 }
 return {enter,auto,view,clear,board,shareForm,share,pull,back,update,resend,history,showHistory,openTask,submit,choose}
})()
