// A preview compares the local file with a consistent read of this team.
// There is intentionally no write-back or restore command on this screen.
const TeamDatabase=(()=>{
 const {tr,number,stamp,original,stats,note}=StudyUI
 const when=ms=>stamp(new Date(ms).toISOString())
 const size=bytes=>!Number.isFinite(bytes)?'—':bytes<1048576?number(bytes/1024,1)+' KiB':number(bytes/1048576,2)+' MiB'
 const state=k=>({
  added:tr('将新增','Would add'),removed:tr('仅当前有','Only in current team'),
  changed:tr('有差异','Changed'),unchanged:tr('一致','Unchanged')
 })[k]
 const revision=v=>v?'v'+v:'—'
 function comparison(p){
  const counts=Object.keys(labels()).map(k=>[labels()[k],number(p.liveCounts[k]),number(p.counts[k])])
  return '<section><div class="row"><h2>'+tr('恢复预览','Restore preview')+'</h2>'+
   tag(tr('仅比较 · 未写入','Comparison only · no writes'),'blue')+'</div><p>'+
   tr('文件时间 ','File time ')+when(p.at)+' · '+tr('以下变化假设用文件中的实验替换当前内容。只在当前团队存在的实验请另行保留。','Changes assume replacement with the file. Keep separate copies of current-only studies.')+'</p>'+
   stats(['added','removed','changed','unchanged'].map(k=>[state(k),number(p[k])]))+
   table(tr('记录类型|当前团队|备份文件','Record type|Current team|Backup'),counts)+
   (p.rows.length?table(tr('实验|当前版本|文件版本|比较结果','Experiment|Current revision|File revision|Comparison'),
    p.rows.map(r=>[original(r.title),revision(r.before),revision(r.after),tag(state(r.status),r.status==='removed'?'warm':'blue')])):'')+
   '<p>'+tr('本页不会覆盖数据库，也不会恢复账号权限。检查文件来源后再使用数据。','No database changes or access recovery. Verify the file source before using its contents.')+'</p></section>'
 }
 function labels(){return {studies:tr('实验','Studies'),revisions:tr('版本','Versions'),events:tr('评论与复核','Comments and reviews'),audit:tr('审计记录','Audit entries')}}
 function view(info,preview,message,example){
  const last=info.lastBackup
  const metrics=stats(Object.entries(labels()).map(([k,v])=>[v,number(info.counts[k])]))
  return '<section><div class="row"><h2>'+tr('团队数据库','Team database')+'</h2>'+
   (example?tag(tr('模拟记录','Sample records'),'blue'):tag(info.healthy?tr('关联检查通过','Links checked'):tr('发现关联异常','Check references'),info.healthy?'':'warm'))+
   '</div><p>'+(example?tr('以下统计来自示例中的两次提交和两次复核。真实数据库仅管理员可见。','Counts reflect two sample revisions and two reviews. Live database access is restricted to owners.'):
    'SQLite · '+tr('占用空间 ','Storage ')+size(info.bytes)+'　·　'+tr('统计于 ','Checked ')+when(info.at))+'</p>'+
    metrics+'<p>'+tr('检查实验与版本、复核记录的关联。统计仅限当前团队。','Checks links between studies, revisions and reviews in this team.')+'</p></section>'+
   (message?note(message):'')+
   (example?'':'<div class="tdDbActions"><section><h2>'+tr('手动备份','Manual backup')+'</h2><p>'+
    tr('导出实验汇总、版本、评论、复核和审计记录。文件包含署名与意见，请妥善保管。登录凭据、邀请码和权限不导出。','Download studies, versions, comments, reviews and activity. Protect the file, including names and remarks. Credentials, invites and permissions are excluded.')+'</p>'+
    btn(tr('下载团队备份','Download backup'),'TeamDesk.backup()','primary')+
    '<p><small>'+tr('上次备份请求　','Last export request　')+(last?when(last):tr('暂无记录','None'))+'</small></p></section>'+
    '<section><h2>'+tr('恢复预览','Preview a backup')+'</h2><p>'+
    tr('选择本团队的备份 JSON，在浏览器校验文件并比较差异。文件留在本机，预览不会写入数据库。','Select a backup from this team. Validation and comparison run in your browser. No file upload or database writes.')+'</p>'+
    '<label>'+tr('选择备份文件','Select backup file')+'<input type="file" accept=".json,application/json" onchange="TeamDesk.inspect(this.files[0]);this.value=\'\'"></label></section></div>')+
    (preview?comparison(preview):'')
 }
 function demo(record,events){
  const counts={studies:1,revisions:record.versions.length,events:record.comments.length,audit:events.length}
  return {info:{counts},preview:{at:record.comments.at(-1).at,liveCounts:counts,counts:{studies:1,revisions:1,events:1,audit:2},
   added:0,removed:0,changed:1,unchanged:0,rows:[{title:record.title,before:2,after:1,status:'changed'}]}}
 }
 return {view,demo}
})()
