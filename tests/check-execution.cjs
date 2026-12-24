// Execute the shipped controllers in browser script order. This test exercises
// a locally tracked CSV, the synthetic rehearsal and an opt-in legacy ledger.
// No requests, credentials, persisted profiles or external actions are needed.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const source=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const nodes=new Map()
const document={querySelector(key){
 if(!nodes.has(key))nodes.set(key,{value:'',textContent:'',innerHTML:'',open:false,
  close(){this.open=false},showModal(){this.open=true},click(){this.clicked=true}})
 return nodes.get(key)
}}
const body=String.raw`
;(async()=>{
 const T=TrialDesk,X=ActionDesk,R=RiskDesk
 let output,approve=true,confirmations=0
 save=(name,value)=>{output={name,value}}
 confirmUI=()=>{confirmations++;return approve}
 const file=text=>({files:[{size:text.length,text:async()=>text}]})
 const html=()=>$('article').innerHTML
 const dump=()=>{
  output=null;report()
  assert.match(output.name,/-report\.json$/)
  assert.doesNotMatch(output.value,/PRIVATE-|LOCAL-ID-|TEAM-BOARD|REASON-TEXT/)
  return JSON.parse(output.value)
 }
 const bilingual=(zh,en)=>{
  for(english of [false,true]){
   render()
   assert.ok(html().includes(english?en:zh),english?en:zh)
   assert.doesNotMatch(html(),/undefined|NaN|Infinity|\[object Object\]|<unsafe>/)
   if(english)assert.doesNotMatch(html(),/[一-鿿]/)
  }
 }
 // Open the actual deep link. Count routine work independently of the
 // 500 extra tasks. Use separate, deterministic exposure and outcome checks.
 await boot()
 assert.equal(page,23)
 assert.ok(T.selected().practice&&T.selected().demo&&!T.editable())
 bilingual('干预执行台','Intervention queue')
 assert.equal(dump().execution.open,500)
 assert.equal(dump().execution.regular,50)
 assert.equal(dump().trialFinances.estimate,null)
 assert.ok(!JSON.stringify(picture()).includes('SIM-OPS'))
 approve=false;X.simulate();assert.equal(dump().execution.open,500)
 approve=true;X.simulate()
 const sim=dump()
 assert.ok(sim.simulated&&sim.trialFinances.simulated&&sim.trialFinances.reconciled)
 assert.deepEqual([sim.execution.delivered,sim.execution.failed,sim.execution.skipped,sim.execution.crossovers],[452,27,21,22])
 assert.deepEqual([sim.evaluation.a.late,sim.evaluation.b.late],[118,56])
 const budget=sim.trialFinances
 assert.equal(budget.actual.processing,6848)
 assert.equal(budget.actual.loss,33845)
 assert.equal(budget.actual.spend,7348)
 assert.equal(budget.estimate.volume,500)
 assert.equal(budget.estimate.totalNet,8363)
 assert.equal(budget.estimate.totalNet,budget.estimate.avoidedLoss-budget.estimate.incrementalSpend)
 bilingual('本次干预收支','Trial ledger')
 assert.match(html(),/8,363/)
 assert.ok(!JSON.stringify(picture()).includes('SIM-OPS'))
 T.practice();assert.equal(dump().execution.open,500)
 X.simulate();assert.deepEqual(dump().trialFinances,budget)
 T.choose(-1)
 assert.equal(T.selected(),undefined)

 // Start from the industry CSV template so scoring, tracking and enrollment
 // all use the same pipeline as an uploaded file.
 R.batchPage();Industries.select(0);IndustryBatch.template()
 const [header,first,second]=output.value.split('\r\n')
 const cases=Array.from({length:80},(_,i)=>(i%2?first:second).replace(/CASE-\d+/,'LOCAL-ID-'+i))
 await IndustryBatch.load(file([header,...cases].join('\n')))
 R.request();await R.accept();T.openCurrent()
 const b=T.selected()
 assert.equal(b.rows.length,80)
 const original=JSON.stringify(b)
 const val=v=>({value:String(v),valueAsNumber:v===''?NaN:Number(v)})
 const x={cap:val(39),hours:val(8),minutes:val(10),lead:val('PRIVATE-LEAD'),actualFixed:val(''),
  fresh:{checked:true},action:val('Contact before the deadline'),baseline:val(20),mde:val(8),loss:val(200),fixed:val(500),seed:val(23)}
 const f={elements:x}
 bilingual('额外干预产能','Capacity for additional work')
 const count=confirmations
 T.estimate(f);assert.match($('#ixPlan').innerHTML,/over capacity/)
 T.lock(f)
 assert.match($('#trialError').textContent,/capacity|slots/)
 assert.equal(confirmations,count)
 assert.equal(JSON.stringify(b),original)
 x.cap=val(60);x.hours=val(6)
 T.lock(f);assert.equal(JSON.stringify(b),original)
 x.hours=val(8);T.estimate(f)
 assert.match($('#ixPlan').innerHTML,/All days covered/)
 approve=false;T.lock(f);assert.equal(JSON.stringify(b),original)
 approve=true;T.lock(f)
 assert.ok(T.editable()&&b.trial.execution)
 const regular=JSON.parse(original).rows.filter(r=>r.task).length
 const assigned=b.rows.map(r=>r.arm).join('')
 const baseline=dump()
 assert.equal(baseline.execution.regular,regular)
 assert.equal(baseline.execution.assigned,40)
 assert.equal(baseline.execution.open,40)
 assert.equal(baseline.trialFinances.actual.fixed,null)
 bilingual('干预执行台','Intervention queue')
 X.move(12);assert.match(html(),/13–24/)
 X.search('no-such-case');assert.match(html(),/No matching cases/)
 X.search('');X.select('A')
 assert.match(html(),/Control A/)
 const a=b.rows.find(r=>r.arm==='A'),[r,r2]=b.rows.filter(r=>r.arm==='B')
 const at=new Date(Date.now()-2000).toISOString().slice(0,19)
 const submit=(row,op,fields,success=true)=>{
  X.open(b.rows.indexOf(row));assert.ok(dlg.open)
  const form={elements:Object.fromEntries(Object.entries(fields).map(([key,v])=>[key,val(v)]))}
  X.saveEdit(form,op)
  assert.equal(dlg.open,!success,op+' '+$('#ixError').textContent)
  if(!success)dlg.close()
 }
 submit(a,'receipt',{received:1,cost:3,at})
 assert.equal(a.arm,'A');assert.equal(a.received,1)
 assert.equal(dump().execution.crossovers,1)
 X.select('B')
 submit(r,'claim',{owner:'PRIVATE-ONE'})
 submit(r,'transfer',{owner:'PRIVATE-TWO'})
 assert.equal(r.intervention.owner,'PRIVATE-TWO')
 submit(r,'failed',{owner:'PRIVATE-TWO',cost:1,at,reason:''},false)
 assert.equal(r.intervention.state,'active')
 submit(r,'failed',{owner:'PRIVATE-TWO',cost:1,at,reason:'REASON-TEXT'})
 assert.equal(r.received,0);assert.equal(r.outcome,null)
 approve=false;submit(r,'reopen',{reason:'correction'},false)
 assert.equal(r.intervention.state,'failed')
 approve=true;submit(r,'reopen',{reason:'correction'})
 submit(r,'done',{owner:'PRIVATE-TWO',cost:7.25,at})
 assert.equal(r.received,1);assert.equal(r.outcome,null)
 submit(r,'outcome',{outcome:'late',damage:55,visibleAt:at})
 assert.equal(r.damage,55)
 submit(r,'outcome',{outcome:'ontime',damage:55,visibleAt:at},false)
 assert.equal(r.damage,55)
 submit(r,'outcome',{outcome:'ontime',damage:0,visibleAt:at})
 assert.equal(r.damage,0)
 assert.equal(r.visibleAt,Date.parse(at+'Z'))
 assert.equal(r.outcomeHistory.at(-1).from,'late')
 assert.equal(dump().trialFinances.estimate,null)
 X.fixed({elements:{amount:val(75),reason:val('REASON-TEXT')}})
 assert.equal(dump().trialFinances.actual.fixed,75)
 assert.equal(dump().evaluation.economics.fixed,500)
 X.exportRows()
 const tasks=csv(output.value,['case_id','arm','state','received','cost','damage','simulated'])
 assert.equal(tasks.length,80)
 assert.deepEqual(tasks.find(row=>row[0]===r.id),[r.id,'B','done','1','7.25','0','0'])
 assert.deepEqual(tasks.find(row=>row[0]===a.id),[a.id,'A','','1','3','','0'])
 X.audit()
 const history=csv(output.value,['id','operation','owner','reason','cost'])
 assert.ok(history.some(row=>row.join(',')===[r.id,'failed','PRIVATE-TWO','REASON-TEXT',1].join(',')))
 assert.ok(history.some(row=>row[0]===r.id&&row[1]==='reopen'))
 assert.equal(b.rows.map(row=>row.arm).join(''),assigned)

 // An edit after preview invalidates the whole import, even if only the
 // task owner changed. An explicit new preview can reconcile the same file.
 const rows=TrialLog.template(b)
 const imported=[rows[0].join(','),[b.trial.id,r2.id,'B','late',0,2,100].join(',')].join('\n')
 T.show(0);await T.load(file(imported))
 assert.match(html(),/Confirm trial updates/)
 submit(r2,'claim',{owner:'PRIVATE-THREE'})
 T.apply();assert.match(html(),/Preview expired/)
 assert.equal(r2.outcome,null);assert.equal(r2.cost,null)
 await T.load(file(imported));T.apply()
 assert.equal(r2.intervention.state,'skipped')
 assert.equal(r2.intervention.at,null)
 assert.equal(r2.damage,100)
 const link={id:'TEAM-BOARD'}
 b.trial.execution.link=link
 T.show(0);await T.load(file(imported.replace('late,0,2','late,1,5')))
 assert.match(html(),/from Team/)
 assert.equal(r2.received,0)
 dump()
 delete b.trial.execution.link
 for(const [tab,zh,en] of [[0,'分组与回填','Allocation and outcomes'],[1,'效果评估','Effect'],[2,'本次干预收支','Trial ledger'],[3,'干预执行台','Intervention queue']]){
  T.show(tab);bilingual(zh,en)
 }
 const stored=structuredClone(picture()),summary=dump()
 X.audit();const audit=output.value
 go(21);T.restore()
 applyPicture(stored)
 assert.equal(page,23)
 assert.match(html(),/Intervention queue/)
 assert.deepEqual(dump(),summary)
 X.audit();assert.equal(output.value,audit)

 // A pre-2.8 trial has no action ledger. Adding one must not randomize again,
 // change financial data, or assign fictitious execution times.
 const legacy=structuredClone(T.selected())
 delete legacy.trial.execution
 for(const row of legacy.rows){
  for(const k of ['executionHistory','executionVersion','intervention','receiptAt','visibleAt'])delete row[k]
 }
 R.restore({batches:[legacy]});T.choose(0);T.show(3)
 bilingual('为已分组批次补建任务','Set up tasks for an existing trial')
 const previous=JSON.stringify(TrialLog.template(T.selected()))
 X.attach(f)
 const restored=T.selected()
 assert.equal(JSON.stringify(TrialLog.template(restored)),previous)
 assert.equal(restored.rows.find(x=>x.id===r.id).intervention.state,'done')
 assert.equal(restored.rows.find(x=>x.id===r.id).intervention.at,null)
 assert.equal(restored.rows.find(x=>x.id===r2.id).intervention.state,'skipped')
 assert.equal(dump().execution.assigned,40)
 assert.equal(dump().execution.regular,regular)
 console.log('PASS · trial controller, assignment guard, bilingual execution, corrections, crossover, CSV conflicts, audit, privacy, rehearsal and legacy attach')
})()
`
vm.runInNewContext(source+body,{document,window:{scrollTo(){},addEventListener(){}},location:{hash:'#execution',protocol:'file:'},
 assert,atob,structuredClone,console,clearTimeout,setTimeout,performance,crypto:require('node:crypto').webcrypto})
 .catch(e=>{console.error(e.message.slice(0,300),e.stack.split('\n').filter(s=>s.includes('evalmachine')).slice(0,4));process.exitCode=1})
