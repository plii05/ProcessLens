// Real workspace controller and script order, synthetic anonymous cases, no network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const nodes=new Map()
const document={querySelector(key){
 if(!nodes.has(key))nodes.set(key,{value:'',open:false,focus(){},click(){this.clicked=true},close(){this.open=false},showModal(){this.open=true}})
 return nodes.get(key)
}}
const context={document,window:{scrollTo(){}},assert,console,Math,atob,clearTimeout,setTimeout,structuredClone,performance}
const test=vm.runInNewContext(code+String.raw`
;(async()=>{
 const R=RiskDesk,M=ModelDesk,C=OutcomeCore,id='boston311'
 let output,approved=false
 save=(file,text)=>{output={file,text}}
 confirmUI=()=>approved
 const exportVersion=()=>{
  output=null
  report()
  assert.ok(output.file.endsWith('.json'))
  assert.doesNotMatch(output.text,/NO-EXPORT|PERSONAL-NOTE/)
  return JSON.parse(output.text)
 }
 const checkView=()=>{
  for(const lang of [false,true]){
   english=lang;render()
   const view=$('article').innerHTML
   assert.doesNotMatch(view,/undefined|NaN|Infinity/)
   assert.match(view,lang?/Model training/:/模型迭代/)
   if(lang)assert.doesNotMatch(view,/[一-鿿]/)
  }
 }
 const day=d=>new Date(Date.UTC(2025,0,d+1)).toISOString().slice(0,10)
 function batch(name,from,to){
  const q=[],policy={method:'raw',threshold:25,cap:2,minutes:10,wage:60,loss:200,success:20}
  for(let d=from;d<to;d++)for(let j=0;j<10;j++){
   const raw=j<4?.7:.15
   const row={id:'NO-EXPORT-'+d+'-'+j,start:day(d)+'T0'+j+':00:00',due:day(d)+'T19:00:00'}
   q.push({row,raw,risk:raw,status:j<2?'review':j<4?'overflow':'routine'})
  }
  return C.create(name,id,policy,q)
 }
 function label(b,skip=-1){
  for(let i=0;i<b.rows.length;i++)if(i!==skip){
   C.single(b,b.rows[i].id,(i%4===0||i%7===0)?'late':'ontime')
  }
 }
 restoreDemo();english=true
 M.restore();R.restore()
 const old=structuredClone(picture())
 delete old.learning // pre-2.2 snapshot
 M.select(id)
 assert.equal(page,22)
 checkView()
 M.train()
 assert.equal(M.snapshot().versions.length,0)
 // Trial cases and unconfirmed demo data never enter a real training batch.
 const b=batch('SOURCE',0,44),trial=batch('TRIAL',70,75)
 trial.trial={id:'TRIAL-001'}
 label(b,425)
 C.transition(b,b.rows[0].id,'done','PERSONAL-NOTE','PERSONAL-NOTE')
 R.restore({batches:[trial,b]})
 M.train()
 const v=M.selected()
 assert.equal(v.id,'L001')
 assert.equal(v.sources.length,1)
 assert.equal(v.report.total,420)
 assert.equal(v.model.lastTestDay,day(41))
 assert.equal(v.report.active,null)
 assert.equal(exportVersion().sourceChanged,false)
 assert.equal(exportVersion().parallel,false)
 checkView()
 M.switchTo(v.id)
 assert.equal(M.active(id),null) // declined by user
 approved=true
 M.switchTo(v.id)
 assert.equal(M.active(id).id,v.id)
 assert.equal(M.active('olist'),null)
 assert.equal(exportVersion().parallel,true)
 M.train()
 assert.equal(M.snapshot().versions.length,1) // identical source revisions
 const base=R.tracked().find(r=>r.id===b.id)
 C.single(base,base.rows[425].id,'ontime')
 assert.equal(M.active(id).id,v.id) // completion after cutoff cannot stale the earlier prefix
 const overlap=batch('OVERLAP',41,47)
 M.attach(overlap)
 assert.ok(!overlap.parallel)
 assert.equal(M.compare(overlap),null)
 const follow=batch('FOLLOW',44,60)
 const frozen=structuredClone(follow.rows.map(r=>[r.raw,r.risk,r.status,r.task?.state]))
 M.attach(follow)
 assert.equal(follow.parallel.id,v.id)
 assert.ok(follow.rows.every(r=>r.parallel===LearningCore.predict(v.model,r)))
 assert.deepEqual(frozen,structuredClone(follow.rows.map(r=>[r.raw,r.risk,r.status,r.task?.state])))
 assert.equal(M.compare(follow).known,0)
 C.single(follow,follow.rows[0].id,'late')
 assert.equal(M.compare(follow).known,1)
 assert.equal(M.compare(follow).parallel.auc,null)
 label(follow)
 assert.equal(M.compare(follow).known,160)
 assert.ok(M.evidence(follow).includes(v.id))
 R.restore({batches:[follow,...R.tracked()]})
 // Both models are rescored from scratch on exactly the same later dates.
 M.train()
 const v2=M.selected()
 assert.equal(v2.id,'L002')
 assert.equal(v2.reference,v.id)
 assert.ok(v2.report.active)
 assert.equal(v2.report.test.from,day(42))
 assert.ok(v2.report.test.from>v.model.lastTestDay)
 assert.equal(M.active(id).id,v.id)
 M.switchTo(v2.id)
 assert.equal(M.active(id).id,v2.id)
 M.choose(1)
 assert.equal(exportVersion().id,v.id)
 M.switchTo(v.id)
 assert.equal(M.active(id).id,v.id)
 M.switchTo(null)
 assert.equal(M.active(id),null)
 assert.equal(M.snapshot().events.length,4)
 assert.equal(R.tracked()[0].parallel.id,v.id)
 M.switchTo(v2.id)
 const restored=structuredClone(picture())
 M.select('scms')
 assert.equal(M.snapshot().industry,'scms')
 assert.equal(M.selected(),undefined)
 M.select(id)
 M.example('scms')
 checkView()
 const demo=exportVersion()
 assert.equal(demo.demo,true)
 assert.equal(demo.model.scoreOnly,true)
 assert.equal(demo.report.decision,'limited')
 assert.equal(demo.report.total,704)
 assert.equal(M.snapshot().versions.length,2)
 assert.ok(!JSON.stringify(M.snapshot()).includes('HISTORY'))
 M.switchTo(demo.id)
 assert.equal(M.active(id).id,v2.id)
 applyPicture(restored)
 assert.equal(M.active(id).id,v2.id)
 assert.equal(M.selected().id,v.id) // inspected version is independent of enabled one
 M.choose(0)
 assert.equal(M.selected().id,v2.id)
 assert.equal(M.snapshot().industry,id)
 checkView()
 // A confirmed, newer CSV must pick up the active model automatically while
 // preserving the original raw scores and review decisions.
 M.startBatch()
 assert.equal(page,20)
 IndustryBatch.template()
 const text=output.text.replaceAll('2019-09-','2026-09-')
 await IndustryBatch.load({files:[{size:text.length,text:async()=>text}]})
 const queue=IndustryBatch.queue()
 assert.equal(queue.length,2)
 R.request()
 await R.accept()
 assert.equal(page,21)
 const newest=R.active()
 assert.equal(newest.parallel.id,v2.id)
 newest.rows.forEach((r,i)=>{
  assert.equal(r.raw,queue[i].raw)
  assert.equal(r.risk,queue[i].risk)
  assert.equal(r.status,queue[i].status)
  assert.equal(r.parallel,LearningCore.predict(v2.model,r))
 })
 R.show(2)
 assert.equal(exportVersion().parallel.known,0)
 R.download()
 const entries=csv(output.text,['parallel_model','parallel_risk'])
 assert.equal(entries[0][0],v2.id)
 assert.equal(Number(entries[0][1]),newest.rows[0].parallel)
 label(newest)
 R.show(2)
 assert.equal(exportVersion().parallel.known,2)
 assert.ok($('article').innerHTML.includes(v2.id))
 go(22)
 const source=R.tracked().find(r=>r.id===b.id)
 C.single(source,source.rows[0].id,'ontime')
 assert.equal(M.active(id),null)
 assert.equal(exportVersion().sourceChanged,true)
 M.switchTo(v.id)
 assert.equal(M.active(id),null)
 checkView()
 applyPicture(structuredClone(restored))
 assert.equal(M.active(id).id,v2.id)
 R.restore({batches:R.tracked().filter(x=>x.id!==b.id)})
 assert.equal(M.active(id),null)
 assert.equal(exportVersion().sourceChanged,true)
 applyPicture(old)
 assert.equal(M.snapshot().versions.length,0)
 assert.equal(M.active(id),null)
 console.log('PASS · tracked cohorts, chronological prefix, model switching, parallel scores, corrections, snapshots and demo isolation')
})()
`,context)
test.catch(err=>{console.error(err);process.exitCode=1})
