// Compare sanitized snapshot summaries in the Worker and the bilingual UI.
// Neither private notes nor full experiment payloads should travel in the diff.
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm'),{readFileSync}=require('node:fs')
const Backup=require('../web/backup-core.js')
const read=name=>readFileSync('web/'+name+'.js','utf8')
const helpers=read('app').split('\n').filter(x=>/^const \$=|^function table\(|^const tag=/.test(x)).join('\n')
const shared=[helpers,read('study-ui'),read('team-database'),'TeamDatabase'].join('\n;\n')
const at=Date.UTC(2026,11,1,9,5)
const [room,eid,author,actor,id]=Array.from({length:5},()=>crypto.randomUUID())
const title='Store <svg> "campaign"'
const campaign=coverage=>({kind:'targeting',settings:{coverage,margin:30,cost:.05,fixed:0,offer:'learned'}})
function image(payload,stage,notes=[]){
 const studies=[{id:eid,kind:payload.kind,title,head:2,updated:at}]
 const revisions=[1,2].map(v=>({eid,v,at,author,name:'Author',note:'Hidden version note',source:null,
  payload:v===1&&payload.kind==='targeting'?campaign(20):payload}))
 const events=notes.map((note,i)=>({seq:i+1,eid,v:2,at,author:actor,name:'Reviewer',note,type:'comment'}))
 if(stage)events.push({seq:events.length+1,eid,v:2,at,author:actor,name:'Reviewer',note:'Hidden review',type:stage})
 const audit=[{seq:1,at,actor:author,name:'Author',role:'owner',action:'create',subject:'',detail:''}]
 for(const e of [...revisions,...events]){
  const action=!e.type?'publish':e.type==='comment'?'comment':'review'
  audit.push({seq:audit.length+1,at,actor:e.author,name:e.name,role:e.type?'reviewer':'owner',action,
   subject:eid,detail:'v'+e.v+(action==='review'?' '+e.type:'')})
 }
 const counts={studies:1,revisions:2,events:events.length,audit:audit.length}
 return {format:'processlens.team.v1',room,at,counts,studies,revisions,events,audit}
}
const old=image(campaign(40),'changes',['Hidden note'])
const live=image(campaign(10),'approved',['Hidden note','Hidden note','Remove me'])
const impact=Backup.compare(old,live,room)
const unchanged=Backup.compare(live,structuredClone(live),room)
assert.equal(unchanged.unchanged,1)
assert.deepEqual(impact.rows,[{title,before:2,after:2,status:'changed'}])
const d=impact.details[0]
assert.deepEqual(d.changes,[['coverage',10,40]])
assert.deepEqual(d.comments,[3,1])
assert.deepEqual(d.replaced,[2])
assert.deepEqual(d.reviewChanges,[[2,'approved','changes']])
assert.equal(d.removed,2)
assert.equal(d.added,0)
assert.doesNotMatch(JSON.stringify(impact),/Hidden|Remove me|Author|Reviewer|"payload"/)
const swapped=Backup.compare(image(campaign(40),'changes',['Other']),old,room).details[0]
assert.equal(swapped.removed,1)
assert.equal(swapped.added,1)
const empty={...live,studies:[],revisions:[],events:[],audit:live.audit.slice(0,1),counts:{studies:0,revisions:0,events:0,audit:1}}
const removed=Backup.compare(empty,live,room)
assert.equal(removed.details[0].removed,3)
assert.deepEqual(removed.details[0].reviewChanges,[[2,'approved',null]])
assert.equal(Backup.compare(live,empty,room).details[0].added,3)

const field=n=>({kind:'field',source:'self',study:null,design:{
 control:'A',currency:'USD',direction:'higher',randomized:true,
 arms:Array.from({length:12},(_,i)=>({id:String.fromCharCode(65+i),n,events:n/2,weight:1,missing:0,
  revenue:n,cogs:0,cost:0,loss:0,fixed:0}))}})
const multi=Backup.compare(image(field(100)),image(field(80)),room)
assert.equal(multi.details[0].total,36)
assert.equal(multi.details[0].changes.length,32)
const trial=late=>({kind:'trial',source:'self',model:'boston311',baseline:.2,mde:.08,planned:658,
 fixed:500,loss:200,allocation:false,imbalance:false,arms:[1,2].map(i=>({
  n:500,missing:0,late:i===1?112:late,costN:500,cost:1605,damageN:500,damage:22960,receivedN:500,received:15
 }))})
const treatment=Backup.compare(image(trial(57)),image(trial(41)),room)
assert.deepEqual(treatment.details[0].changes,[['B.late',41,57]])

const item={id,kind:'manual',at,bytes:3840,counts:old.counts}
const status={used:4096,limit:768000000,enabled:true,items:[item],lastSuccess:at,next:at+86400000}
const snapshot={bytes:2**20,limit:32*2**20,warning:false,blocked:false,auditLimit:100000}
for(const english of [false,true]){
 const db=runInNewContext(shared,{english})
 const show=(diff,limits={},archive=status,counts=live.counts,local=false)=>{
  const info={at,healthy:true,counts,bytes:4567,snapshot:{...snapshot,...limits}}
  const text=db.view(info,local?diff:null,'',false,{status:archive,selection:id,impact:diff})
  if(english)assert.doesNotMatch(text,/[一-鿿]/)
  assert.doesNotMatch(text,/undefined|NaN|<svg>|Infinity|Hidden|Remove me|Invalid Date/)
  return text
 }
 const html=show(impact)
 assert.match(html,/1 MiB \/ 32 MiB/)
 assert.match(html,/10%<\/td><td>40%/)
 assert.match(html,/v2 → v2/)
 assert.match(html,/&lt;svg&gt;/)
 assert.match(html,english?/Approved → Changes requested/:/已通过 → 需修改/)
 assert.match(html,english?/Remove 2/:/移除 2/)
 assert.match(html,/TeamDesk.recover/)
 assert.match(show(treatment),english?/B · Late/:/B 组 · 逾期/)
 assert.match(show(multi),english?/4 more parameter changes/:/另有 4 项参数变化/)
 assert.doesNotMatch(show(unchanged),/TeamDesk.recover|RESTORE/)
 assert.match(show(unchanged),english?/No recovery is needed/:/无需恢复/)
 assert.doesNotMatch(show(impact,{},status,live.counts,true),/TeamDesk.recover|RESTORE/)
 const limitWarning=english?/near the size/:/单份快照接近/
 const totalWarning=english?/Storage is running low/:/归档空间即将用尽/
 const small=show(null,{warning:true,bytes:28*2**20})
 assert.match(small,limitWarning)
 assert.doesNotMatch(small,totalWarning)
 const full=show(null,{}, {...status,warning:true})
 assert.match(full,totalWarning)
 assert.doesNotMatch(full,limitWarning)
 const audit=show(null,{warning:true},status,{...live.counts,audit:80000})
 assert.match(audit,/80,000 \/ 100,000/)
 const auditFull=show(null,{warning:true},status,{...live.counts,audit:100000})
 assert.doesNotMatch(auditFull,/TeamDesk\.backup/)
 assert.match(auditFull,/TeamDesk.archive\('download'/)
 const blocked=show(impact,{warning:true,blocked:true,bytes:33*2**20})
 assert.match(blocked,english?/Restore requires a safety copy/:/恢复也需要先备份/)
 assert.match(blocked,/TeamDesk.archive\('download'/)
 assert.doesNotMatch(blocked,/TeamDesk.archive\('(preview|create)'|TeamDesk.recover|RESTORE/)
}
console.log('PASS · revision-level recovery detail, private comments, independent capacity warnings and unchanged/blocked restore guards')
