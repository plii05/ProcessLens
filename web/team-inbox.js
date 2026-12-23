// Message state belongs to the signed-in member. No local workspace writes.
const TeamInbox=(()=>{
 const {tr,original,stamp}=StudyUI
 function demo(record){
  const items=record.versions.map(({v,by,at},i)=>({
   seq:v,id:record.id,v,type:'publish',at,by,title:record.title,read:i>0,pending:false
  }))
  return {items,before:null,next:null,through:items[0]?.seq??null}
 }
 function view(inbox,unread,example){
  const {items=[],before,next,through}=inbox||{}
  const labels={
   publish:tr('提交了新版本','New revision'),
   restore:tr('从历史版本恢复','Restored as new revision'),
   comment:tr('添加了评论','New comment'),
   approved:tr('复核通过','Approved'),
   changes:tr('要求修改','Changes requested')
  }
  const action=(text,key,n,cl='tiny')=>btn(text,"TeamDesk.mail('"+key+"',"+n+")",cl)
  const controls=before?action(tr('返回最新','Most recent'),'inbox',null):
   !example&&through&&unread?action(tr('全部标为已读','Mark all as read'),'readAll',through):''
  const list=items.map((item,i)=>{
   const title=action(original(item.title)+' · v'+item.v,'open',i,'link')
   const read=item.read?tag(tr('已读','Read'),'blue'):tag(tr('未读','Unread'))
   const pending=item.pending?tag(tr('待复核','Needs review'),'warm'):''
   const mark=!example&&!item.read?action(tr('标为已读','Mark as read'),'read',item.seq):''
   return `<div class="tdNote"><div class="row"><div>${read}　${title}　${pending}</div>${mark}</div>
    <p>${original(item.by)} · ${labels[item.type]}　<small>${stamp(new Date(item.at).toISOString())}</small></p></div>`
  }).join('')
  return `<section><div class="row"><h2>${tr('消息中心','Inbox')} · ${unread} ${tr('条未读','unread')}</h2>${controls}</div>
   <p>${tr('显示加入团队后其他成员的提交、评论和复核结果。点击实验名称查看对应版本。','Updates from other members since you joined. Select an experiment to open that revision.')}</p>
   ${list||'<p>'+tr('暂无消息。','No updates yet.')+'</p>'}
   ${next?action(tr('更早的消息','Older messages'),'inbox',next):''}</section>`
 }
 return {view,demo}
})()
