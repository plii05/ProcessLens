// Exercise the shipped bilingual view, including negative paths that must
// never expose a restore control. Only synthetic records are passed in.
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync('web/'+name+'.js','utf8')
const helpers=read('app').split('\n').filter(x=>/^const \$=|^function table\(|^const tag=/.test(x)).join('\n')
const shared=[helpers,read('study-ui'),read('team-database'),'TeamDatabase'].join('\n;\n')
const at=Date.UTC(2026,11,1,9,5)
const title='Study <svg> and "revisions"'
const counts={studies:1,revisions:2,events:2,audit:4}
const info={at,healthy:true,counts,bytes:123456}
const specimen={title,versions:[{},{}],comments:[{at:at+600000},{at}]}
const ID='acc479b5-dd84-48b5-8252-768a8adf0fec'
const item={id:ID,kind:'daily',at,bytes:1024,counts,sha256:'6'.repeat(64)}
const status={used:5120,limit:1048576,enabled:true,items:[item],lastSuccess:at,next:at+86400000}
for(const english of [false,true]){
 const db=runInNewContext(shared,{english})
 const demo=db.demo(specimen,[{},{},{},{}])
 const impact=demo.preview
 function render(data,file=null,example=false){
  const text=db.view(info,file,'',example,data)
  assert.doesNotMatch(text,/undefined|NaN|Infinity|<svg>|Invalid Date/)
  if(english)assert.doesNotMatch(text,/[一-鿿]/)
  return text
 }
 const sample=render({status,impact,selection:ID},impact,true)
 assert.match(sample,english?/Simulated archive/:/模拟归档/)
 assert.match(sample,/&lt;svg&gt;/)
 assert.match(sample,/<details>/)
 assert.doesNotMatch(sample,/TeamDesk\.|<form|<input|<button/)
 const ordinary=render({status})
 assert.match(ordinary,/TeamDesk\.archive\('create'/)
 assert.match(ordinary,new RegExp("TeamDesk.archive\\('preview','"+ID+"'\\)"))
 assert.match(ordinary,/TeamDesk\.archive\('download'/)
 assert.match(ordinary,/2026-12-02 09:05:00 UTC/)
 assert.match(ordinary,english?/90-day/:/90 天/)
 assert.match(ordinary,/SHA-256/)
 assert.doesNotMatch(ordinary,/TeamDesk\.recover/)
 assert.doesNotMatch(render({status},impact),/TeamDesk\.recover/)
 assert.doesNotMatch(render({status,selection:ID,impact},impact),/TeamDesk\.recover/)
 assert.doesNotMatch(render({status,selection:'missing',impact}),/TeamDesk\.recover/)
 const unavailable=render({status:null,selection:ID,impact})
 assert.match(unavailable,/TeamDesk\.backup/)
 assert.doesNotMatch(unavailable,/TeamDesk\.recover|TeamDesk\.archive\('create'/)
 const active=render({status,selection:ID,impact})
 assert.match(active,/TeamDesk\.recover\(this\)/)
 assert.match(active,/name="confirmation" required pattern="RESTORE"/)
 assert.match(active,/type="button" onclick="TeamDesk\.archive\('cancel'/)
 assert.match(active,english?/safety snapshot/:/先备份当前数据/)
 assert.match(active,/&lt;svg&gt;/)
 const warning=render({status:{...status,items:[],lastFailure:at+5000,error:'ARCHIVE_FULL',warning:true,retries:1}})
 assert.match(warning,english?/Backup failed/:/备份失败/)
 assert.match(warning,english?/No snapshots/:/尚无快照/)
 assert.match(warning,english?/Storage is running low/:/归档空间即将用尽/)
 const bad="x');throw new Error();//"
 const invalid=render({status:{...status,items:[{...item,id:bad}]},selection:bad,impact})
 assert.doesNotMatch(invalid,/throw new Error|TeamDesk\.recover|TeamDesk\.archive\('preview'/)
}
console.log('PASS · bilingual archive status, alerts, demo isolation, file comparison, escaped text and confirmation controls')
