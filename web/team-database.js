// A local JSON file is comparison-only. Only an authenticated owner's
// selected server snapshot can display an actionable recovery form.
const TeamDatabase=(()=>{
 const {tr,number,stamp,original,stats,note}=StudyUI
 const when=ms=>Number.isFinite(ms)&&ms>0&&ms<=8640000000000000?stamp(new Date(ms).toISOString()):'—'
 const size=bytes=>!Number.isFinite(bytes)?'—':bytes<1024?number(bytes)+' B':bytes<1048576?number(bytes/1024,1)+' KiB':number(bytes/1048576,2)+' MiB'
 const state=k=>({
  added:tr('将新增','Would add'),removed:tr('仅当前有','Only in current team'),
  changed:tr('有差异','Changed'),unchanged:tr('一致','Unchanged')
 })[k]
 const revision=v=>Number.isSafeInteger(v)?'v'+v:'—'
 const kind=k=>k==='daily'?tr('每日快照','Daily'):k==='safety'?tr('恢复前快照','Pre-restore'):tr('手动快照','Manual')
 const action=(name,id,text,cl='tiny')=>btn(text,"TeamDesk.archive('"+name+"','"+id+"')",cl)
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(id)
 function labels(){return {studies:tr('实验','Studies'),revisions:tr('版本','Versions'),events:tr('评论与复核','Comments and reviews'),audit:tr('审计记录','Audit entries')}}
 function changeLabel(kind,key){
  const names={
   coverage:tr('覆盖比例','Reach'),margin:tr('毛利率','Margin'),offer:tr('邮件方案','Offer'),
   source:tr('来源','Source'),study:tr('公开实验编号','Study ID'),model:tr('模型','Model'),
   baseline:tr('基准逾期率','Baseline late rate'),mde:tr('最小检测降幅','Absolute MDE'),
   planned:tr('计划样本量','Planned sample'),allocation:tr('分配异常','Allocation alert'),
   imbalance:tr('风险失衡','Risk imbalance'),control:tr('对照组','Control'),
   currency:tr('币种','Currency'),direction:tr('指标方向','Direction'),randomized:tr('声明随机','Reported randomization'),
   n:tr('入组','Enrolled'),events:tr('事件','Events'),weight:tr('计划权重','Planned weight'),
   missing:tr('缺失','Missing'),late:tr('逾期','Late'),received:tr('接受干预','Received'),
   receivedN:tr('执行记录','Exposure logs'),costN:tr('成本记录','Cost records'),damageN:tr('损失记录','Loss records'),
   damage:tr('逾期损失 ¥','Late loss ¥'),revenue:tr('收入','Revenue'),cogs:tr('营业成本','COGS'),
   loss:kind==='trial'?tr('假设损失 ¥','Assumed loss ¥'):tr('损失','Loss'),
   cost:kind==='targeting'?tr('单封费用 USD','USD per email'):kind==='trial'?tr('处理成本 ¥','Cost ¥'):tr('干预费用','Expense'),
   fixed:tr('固定投入','Fixed cost')+(kind==='targeting'?' USD':kind==='trial'?' ¥':'')
  }
  const [arm,field]=key.includes('.')?key.split('.'):['',key]
  return esc((arm?arm+tr(' 组 · ',' · '):'')+(names[field]||field))
 }
 function changeValue(key,v){
  if(v===null||v===undefined||v==='')return '—'
  if(typeof v==='boolean')return v?tr('是','Yes'):tr('否','No')
  if(typeof v==='number'){
   if(['baseline','mde'].includes(key))return number(v*100,12)+'%'
   if(['coverage','margin'].includes(key))return number(v,1)+'%'
   return Number.isSafeInteger(v)?number(v):esc(v)
  }
  const values={
   offer:{learned:tr('训练集选择','Learned'),B:tr('男装','Menswear'),C:tr('女装','Womenswear')},
   direction:{higher:tr('越高越好','Higher is better'),lower:tr('越低越好','Lower is better'),money:tr('仅金额','Amounts only')},
   source:{published:tr('公开实验','Published study'),synthetic:tr('模拟数据','Synthetic'),self:tr('自报汇总','Self-reported')}
  }
  return esc(values[key]?.[v]||v)
 }
 const review=s=>({approved:tr('已通过','Approved'),changes:tr('需修改','Changes requested'),pending:tr('待复核','Pending')})[s]||'—'
 function detail(r,d,expand,archived){
  if(!d)return ''
  const delta=[d.removed?tr('移除 ','Remove ')+number(d.removed):'',d.added?tr('新增 ','Add ')+number(d.added):''].filter(Boolean).join(' · ')
  const discussion=tr('评论','Comments')+' '+d.comments.map(x=>number(x)).join(' → ')+(delta?' ('+delta+')':'')
  const result=tr('最新版本复核','Latest review')+' '+d.stages.map(review).join(' → ')
  const fields=d.changes.map(([k,x,y])=>[changeLabel(d.kind,k),changeValue(k,x),changeValue(k,y)])
  const changed=d.replaced.length?tr('相同版本号下内容或提交信息不同','Different content or submission details for the same version')+' · '+d.replaced.map(revision).join(', '):''
  const reviews=d.reviewChanges.map(([v,x,y])=>revision(v)+' '+(x===y?tr('复核记录已变更','Review record changed'):review(x)+' → '+review(y)))
  const more=d.total-fields.length
  return '<details class="tdDiff"'+(expand?' open':'')+'><summary>'+original(r.title)+' · '+revision(r.before)+' → '+revision(r.after)+'</summary>'+
   '<p>'+discussion+'　·　'+result+'</p>'+
   (reviews.length?'<p>'+tr('复核变化','Review changes')+' · '+reviews.join(' / ')+'</p>':'')+
   (changed?'<p>'+changed+'</p>':'')+
   (fields.length?table(tr('最新版本参数|当前团队|','Latest parameter|Current team|')+(archived?tr('历史快照','Snapshot'):tr('备份文件','Backup file')),fields):'')+
   (more>0?note(tr('另有 '+number(more)+' 项参数变化，完整内容请核对两份备份。',number(more)+' more parameter changes. Check both backup files for the full list.'),true):'')+
   '</details>'
 }
 function comparison(p,item,example=false){
  const archived=!!item||example
  const counts=Object.entries(labels()).map(([k,title])=>[title,number(p.liveCounts[k]),number(p.counts[k])])
  const source=archived?tr('快照时间 ','Snapshot time '):tr('文件时间 ','File time ')
  const hint=archived?tr('恢复实验、版本和讨论。当前成员、登录权限及完整审计历史会保留。','Restore studies, revisions and discussions. Current members, access and audit history are retained.'):
   tr('文件仅供核对。执行恢复需从归档中选择快照。','Local files are for comparison only. Select an archived snapshot to restore data.')
  return '<section class="tdComparison"><div class="row"><h2>'+tr('恢复预览','Restore preview')+'</h2>'+
   tag(tr('仅比较 · 未写入','Comparison only · no writes'),'blue')+'</div><p>'+source+when(item?.at??p.at)+' · '+hint+'</p>'+
   stats(['added','removed','changed','unchanged'].map(k=>[state(k),number(p[k])]))+
   table(archived?tr('记录类型|当前团队|历史快照','Record type|Current team|Snapshot'):tr('记录类型|当前团队|备份文件','Record type|Current team|Backup'),counts)+
   (p.rows.length?table(archived?tr('实验|当前版本|快照版本|比较结果','Experiment|Current revision|Snapshot revision|Comparison'):
    tr('实验|当前版本|文件版本|比较结果','Experiment|Current revision|File revision|Comparison'),
    p.rows.map(r=>[original(r.title),revision(r.before),revision(r.after),tag(state(r.status),r.status==='removed'?'warm':'blue')])):'')+
   (p.details||[]).map((d,i)=>detail(p.rows[i],d,p.changed+p.added+p.removed<=3,archived)).join('')+
   (!item?'':p.changed||p.added||p.removed?confirmRestore(item):
    '<div class="row">'+note(tr('实验内容和讨论一致，无需恢复。','Studies and discussions match. No recovery is needed.'))+
     action('cancel',item.id,tr('关闭预览','Close preview'))+'</div>')+'</section>'
 }
 function confirmRestore(item){
  return '<form class="tdRecover" autocomplete="off" onsubmit="event.preventDefault();TeamDesk.recover(this)">'+
   '<h3>'+tr('确认恢复团队实验','Confirm team recovery')+'</h3><p>'+
   tr('将用所选快照替换团队的全部实验。快照之后新增的实验、版本、评论与复核结果将从当前工作区移除。系统会先备份当前数据，备份失败将停止恢复。','The selected snapshot replaces all team studies. Later studies, versions, comments and reviews will leave this workspace. A safety snapshot is required before any change.')+
   '</p><label>'+tr('输入 RESTORE 确认已核对差异','Type RESTORE after checking the differences')+
   '<input name="confirmation" required pattern="RESTORE" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="characters"></label>'+
   '<div class="tdArchiveButtons"><button type="button" onclick="TeamDesk.archive(\'cancel\',\''+item.id+'\')">'+tr('取消','Cancel')+'</button>'+
   '<button type="submit" class="tdRestoreButton">'+tr('备份当前数据并恢复','Back up and restore')+'</button></div></form>'
 }
 function sampleStatus(p){
  // Two fictional snapshots match the demo's two different review states.
  const nextDay=Math.floor(p.at/86400000)*86400000+18*3600000
  return {enabled:true,used:6144,limit:768000000,lastSuccess:nextDay,next:nextDay+86400000,items:[
   {id:'sample2',at:nextDay,kind:'daily',bytes:3840,counts:p.liveCounts},
   {id:'sample1',at:p.at,kind:'manual',bytes:2304,counts:p.counts}]}
 }
 function failure(code){
  let reason
  switch(code){
   case 'SIZE':reason=tr('已超过单份快照限制，请核对大小和审计记录数。','Snapshot limit exceeded. Check size and audit count.');break
   case 'ARCHIVE_FULL':reason=tr('归档容量不足。请先下载本机副本。','Archive capacity reached. Download a local copy.');break
   case 'CORRUPT':case 'INVALID':reason=tr('校验未通过，请检查实验记录。','Validation failed. Check the study records.');break
   case 'CONFLICT':reason=tr('备份过程中数据有变动。','Records changed during the backup.');break
   default:reason=tr('请确认归档服务可用，稍后刷新。','Check archive availability and refresh shortly.')
  }
  return tr('备份失败。','Backup failed. ')+reason
 }
 function history(status,selection,example,blocked){
  if(!status.items.length)return '<p class="tdEmpty">'+(blocked?tr('尚无快照。','No snapshots yet.'):
   tr('尚无快照。可点击「创建快照」保存当前数据。','No snapshots yet. Select Create snapshot to save the current records.'))+'</p>'
  const rows=status.items.map(item=>{
   const c=item.counts
   const summary=tr(number(c.studies)+' 个实验 · '+number(c.revisions)+' 个版本','Studies '+number(c.studies)+' · Revisions '+number(c.revisions))
   const detail=tr('评论与复核 ','Discussion and reviews ')+number(c.events)+' · '+tr('审计记录 ','Audit entries ')+number(c.audit)
   const active=selection===item.id
   const buttons=example||!validId(item.id)?'':action('download',item.id,tr('下载','Download'))+
    (blocked?'':active?tag(tr('预览中','Previewing')):action('preview',item.id,tr('预览恢复','Preview restore')))
   const fingerprint=!example&&/^[0-9a-f]{64}$/.test(item.sha256)?'<code>SHA-256 '+item.sha256+'</code>':''
   return '<div class="tdSnapRow'+(active?' tdActiveSnapshot':'')+'"><details><summary>'+
    '<time>'+when(item.at)+'</time>'+tag(kind(item.kind),item.kind==='safety'?'warm':'blue')+
    '<span class="tdSnapDetail">'+summary+' · '+size(item.bytes)+'</span></summary>'+
    '<small>'+detail+' · '+tr('到期 ','Expires ')+when(item.at+90*86400000)+'</small>'+fingerprint+'</details>'+
    (buttons?'<div class="tdArchiveButtons">'+buttons+'</div>':'')+'</div>'
  }).join('')
  return '<div class="tdHistory" role="region" aria-label="'+tr('历史快照','Snapshot history')+'" tabindex="0">'+rows+'</div>'
 }
 function snapshotSize({snapshot,counts}){
  if(!snapshot)return ''
  const {bytes,limit,warning,blocked,auditLimit}=snapshot
  const label=tr('单份快照预计大小（压缩前）','Estimated snapshot size before compression')
  const ratio=Number.isFinite(bytes)&&limit>0?Math.min(1,Math.max(0,bytes/limit)):0
  const highAudit=counts.audit>=auditLimit*.8
  const alert=blocked?tr('已超出单份快照限制，无法保存当前快照。恢复也需要先备份当前数据，现已暂停。已有快照仍可下载。',
   'This team exceeds a snapshot limit. Backups are paused. Restore requires a safety copy and is also paused. Existing snapshots can still be downloaded.'):
   warning&&counts.audit>=auditLimit?tr('审计条数已达上限。请下载历史快照，完整导出需要新增一条审计记录。',
    'The audit limit is reached. Download an existing snapshot. A full export requires another audit entry.'):
   warning?tr('单份快照接近大小或审计条数上限。请及时下载副本，超限会暂停备份和恢复。',
    'A snapshot is near the size or audit limit. Download a copy before backups and recovery are paused.'):''
  return '<div class="tdSnapshotSize"><div class="row"><span>'+label+'</span><b>'+size(bytes)+' / '+size(limit)+'</b></div>'+
   '<progress aria-label="'+label+'" max="1" value="'+ratio+'"></progress>'+
   (highAudit?'<small>'+tr('审计条数 ','Audit entries ')+number(counts.audit)+' / '+number(auditLimit)+'</small>':'')+
   (alert?note(alert,true):'')+'</div>'
 }
 function archivePanel({status,selection,impact},example,info){
  const heading=tr('快照归档','Snapshot archive')
  const refresh=action('refresh','',tr('刷新归档','Refresh archive'))
  const blocked=info.snapshot?.blocked
  if(!status)return '<section><div class="row"><h2>'+heading+'</h2>'+refresh+'</div>'+snapshotSize(info)+'<p>'+
   tr('暂时无法获取归档状态，请稍后刷新。','Archive status unavailable. Refresh shortly.')+'</p></section>'
  const {used,limit,next,lastSuccess,lastFailure,warning,enabled,retries}=status
  const ratio=Number.isFinite(used)&&Number.isFinite(limit)&&limit>0?Math.min(1,Math.max(0,used/limit)):0
  const failed=status.error||lastFailure&&lastFailure>lastSuccess
  const schedule=example?tag(tr('模拟归档','Simulated archive'),'blue'):
   failed?tag(tr('归档异常','Archive alert'),'warm'):enabled?tag(tr('每日自动备份','Daily backups')):tag(tr('自动备份未启用','Schedule off'),'blue')
  const capacity=tr('归档空间','Archive storage')
  const selectionItem=selection&&validId(selection)&&status.items.find(x=>x.id===selection)
  const warnings=(warning?note(tr('归档空间即将用尽。请下载重要快照，空间不足时无法创建新快照或执行恢复。','Storage is running low. Download critical snapshots. New snapshots and restores require free space.'),true):'')+
   (failed?note(failure(status.error)+
    (lastFailure?' '+when(lastFailure):'')+(retries?' · '+tr('重试次数 ','Retries ')+number(retries):''),true):'')
  const controls=example?'':'<div class="tdArchiveButtons">'+refresh+(blocked?'':action('create','',tr('创建快照','Create snapshot'),'primary'))+'</div>'
  const upcoming=failed?tr('下次尝试','Next attempt'):tr('下次自动备份','Next scheduled backup')
  return '<section class="tdArchive"><div class="row"><div class="tdArchiveCaption"><h2>'+heading+'</h2>'+schedule+'</div>'+controls+'</div>'+
   '<div class="tdSchedule"><div><small>'+tr('最近自动备份成功时间','Last successful scheduled run')+'</small><b>'+when(lastSuccess)+'</b></div>'+
   '<div><small>'+upcoming+'</small><b>'+when(next)+'</b></div>'+
   '<div><small>'+capacity+'</small><b>'+size(used)+' / '+size(limit)+'</b>'+
   '<progress aria-label="'+capacity+'" value="'+ratio+'" max="1"></progress></div></div>'+
   warnings+snapshotSize(info)+'<div class="row"><h3>'+tr('历史快照','Snapshot history')+' · '+number(status.items.length)+'</h3><small>'+
   tr('保留 90 天，展开查看详情','90-day retention · Expand for details')+'</small></div>'+
   history(status,selection,example,blocked)+
   (example?'<p><small>'+tr('下方演示用较早的手动快照比较当前实验。所有数据均为模拟，无法写入或下载。','The comparison below uses the earlier manual snapshot. All entries are simulated. Downloads and changes are disabled.')+'</small></p>':
   '<p><small>'+(status.local?tr('本机模式支持手动快照，未启用每日任务。','Local mode supports manual snapshots only. '):'')+tr('建议定期下载离线副本。','Keep a separate offline copy.')+'</small></p>')+'</section>'+
   (!example&&!blocked&&selectionItem&&impact?comparison(impact,selectionItem):'')
 }
 function localFiles({lastBackup:last,snapshot,counts}){
  return '<div class="tdDbActions"><section><h2>'+tr('本机副本','Local copy')+'</h2><p>'+
   tr('下载实验、版本、评论、复核和审计记录。文件含署名与意见，请妥善保管。登录凭据、邀请码和权限不导出。','Download studies, versions, comments, reviews and activity. Protect the file, including names and remarks. Credentials, invites and permissions are excluded.')+'</p>'+
   (counts.audit>=snapshot?.auditLimit?note(tr('审计记录已满，暂时无法完整导出。','Full export is unavailable at the audit limit.'),true):
    btn(tr('下载团队备份','Download backup'),'TeamDesk.backup()','secondary'))+
   '<p><small>'+tr('上次备份请求　','Last export request　')+(last?when(last):tr('暂无记录','None'))+'</small></p></section>'+
   '<section><h2>'+tr('核对本机文件','Check a local file')+'</h2><p>'+
   tr('选择本团队的备份 JSON，在浏览器校验文件并比较差异。文件留在本机，仅供预览。','Select a team JSON backup to validate and compare in this browser. The file stays local and cannot overwrite the team.')+'</p>'+
   '<label>'+tr('选择备份文件','Select backup file')+'<input type="file" accept=".json,application/json" onchange="TeamDesk.inspect(this.files[0]);this.value=\'\'"></label></section></div>'
 }
 function view(info,preview,message,example,archiveView={}){
  const metrics=stats(Object.entries(labels()).map(([k,v])=>[v,number(info.counts[k])]))
  const archive=example?{status:sampleStatus(preview),selection:'sample1'}:
   preview?{status:archiveView?.status}:archiveView||{}
  return '<section><div class="row"><h2>'+tr('团队数据库','Team database')+'</h2>'+
   (example?tag(tr('模拟记录','Sample records'),'blue'):tag(info.healthy?tr('关联检查通过','Links checked'):tr('发现关联异常','Check references'),info.healthy?'':'warm'))+
   '</div><p>'+(example?tr('统计来自示例中的两次提交和两次复核。真实数据库仅管理员可见。','Counts reflect two sample revisions and two reviews. Only owners can inspect a live database.'):
    'SQLite · '+tr('占用空间 ','Storage ')+size(info.bytes)+'　·　'+tr('统计于 ','Checked ')+when(info.at))+'</p>'+metrics+'</section>'+
   (message?note(esc(message)):'')+archivePanel(archive,example,info)+
   (example?'':localFiles(info))+(preview?comparison(preview,null,example):'')
 }
 function demo(record,events){
  const counts={studies:1,revisions:record.versions.length,events:record.comments.length,audit:events.length}
  const [current,prior]=record.versions
  const details=current?.payload?.settings&&prior?.payload?.settings?[{
   kind:'targeting',comments:[0,0],removed:0,added:0,stages:[current.stage,prior.stage],
   reviewChanges:[[2,current.stage,null]],replaced:[],total:1,
   changes:[['coverage',current.payload.settings.coverage,prior.payload.settings.coverage]]
  }]:[]
  const snapshot={bytes:3840,limit:32*1024*1024,auditLimit:100000}
  return {info:{counts,snapshot},preview:{at:record.comments.at(-1).at,liveCounts:counts,counts:{studies:1,revisions:1,events:1,audit:2},details,
   added:0,removed:0,changed:1,unchanged:0,rows:[{title:record.title,before:2,after:1,status:'changed'}]}}
 }
 return {view,demo}
})()
