// Run the complete UI controllers in shipped script order. No real trial, API,
// external dispatch or browser storage is used.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const elements=new Map()
const document={querySelector(key){
 if(!elements.has(key))elements.set(key,{value:'',open:false,close(){this.open=false},showModal(){this.open=true},click(){this.clicked=true}})
 return elements.get(key)
}}
const body=String.raw`
;(async()=>{
 const T=TrialDesk,R=RiskDesk
 restoreDemo();english=false
 let output,approve=false
 save=(file,value)=>{output={file,value}}
 confirmUI=()=>approve
 const file=text=>({files:[{size:text.length,text:async()=>text}]})
 const dump=()=>{output=null;report();return JSON.parse(output.value)}
 const check=()=>{
  for(english of [false,true]){
   render()
   const s=$('article').innerHTML
   assert.doesNotMatch(s,/undefined|NaN|Infinity|\[object Object\]/)
   if(english)assert.doesNotMatch(s,/[一-鿿]/)
  }
 }
 go(23);check()
 assert.equal($('#exp').disabled,true)
 T.example()
 assert.equal(page,23)
 const example=dump()
 assert.equal(example.simulated,true)
 assert.equal(example.evaluation.n,1000)
 assert.equal(example.evaluation.a.late,112)
 assert.equal(example.evaluation.b.late,57)
 assert.ok(Math.abs(example.evaluation.delta-.11)<1e-8)
 assert.equal(Math.round(example.evaluation.economics.observed.totalNet),14394)
 for(let tab=0;tab<3;tab++){T.show(tab);check()}
 T.template();assert.equal(output.value.split('\r\n').length,1001)
 assert.ok(!JSON.stringify(picture()).includes('SIM-TRIAL'))
 assert.ok(!T.editable())
 T.missing()
 const missing=dump()
 assert.equal(missing.maskedOutcomes,100)
 assert.equal(missing.evaluation.delta,null)
 assert.ok(missing.evaluation.bounds[0]<0&&missing.evaluation.bounds[1]>0)
 assert.equal(missing.evaluation.economics.totalNet,null)
 assert.equal(missing.evaluation.economics.observed,null)
 T.show(2);check()
 T.missing()
 assert.deepEqual(dump(),example)
 // A real template passes through industry scoring, explicit tracking, trial
 // creation and outcome logging. The demo remains outside the saved workspace.
 T.restore();R.batchPage();Industries.select(0);IndustryBatch.template()
 const [header,first,second]=output.value.split('\r\n')
 const cases=Array.from({length:80},(_,i)=>(i%2?first:second).replace(/CASE-\d+/,'ANON-'+i))
 await IndustryBatch.load(file([header,...cases].join('\n')))
 R.request();await R.accept()
 assert.equal(R.active().rows.length,80)
 T.openCurrent();check()
 const f={elements:{cap:{valueAsNumber:50},minutes:{valueAsNumber:8},hours:{valueAsNumber:8},lead:{value:'Private lead'},actualFixed:{value:'',valueAsNumber:NaN},fresh:{checked:true},action:{value:'<new review>'},baseline:{value:'20'},mde:{value:'8'},loss:{valueAsNumber:200},fixed:{valueAsNumber:100},seed:{valueAsNumber:23}}}
 T.estimate(f);assert.match($('#trialEstimate').textContent,/658/)
 T.lock(f);assert.equal(T.editable(),false)
 approve=true;T.lock(f);assert.ok(T.editable())
 const trial=T.selected().trial
 assert.equal(trial.action,'<new review>')
 assert.doesNotMatch(T.view(),/<new review>/)
 T.lock(f);assert.strictEqual(trial,T.selected().trial)
 const empty=dump()
 assert.equal(empty.evaluation.complete,false)
 assert.equal(empty.evaluation.delta,null)
 assert.ok(empty.evaluation.flags.includes('underpowered'))
 T.template()
 const columns=TrialLog.template(T.selected())[0]
 const exported=csv(output.value,columns)
 assert.equal(exported.length,80)
 const data=[columns.join(','),...exported.map(([id,key,arm],i)=>[id,key,arm,i%5?'ontime':'late',Number(arm==='B'),arm==='B'?5:2,i%5?0:200].join(','))].join('\n')
 // Stale file reads cannot replace a later preview or follow a user out of the page.
 let resolve
 const delayed=T.load({files:[{size:50,text:()=>new Promise(r=>resolve=r)}]})
 go(21);resolve(data);await delayed
 T.openCurrent();T.apply();assert.equal(dump().evaluation.complete,false)
 await T.load(file(data));assert.match(T.view(),/Confirm trial updates/)
 assert.equal(R.active().rows.filter(r=>r.outcome).length,0)
 T.apply();check()
 assert.ok(R.active().rows.every(r=>r.outcome))
 const full=dump()
 assert.equal(full.simulated,false);assert.equal(full.evaluation.complete,true)
 assert.equal(full.evaluation.a.n,40)
 assert.equal(full.evaluation.economics.incrementalCost,3)
 assert.ok(!output.value.includes('ANON-'))
 T.show(2);check()
 assert.match(T.view(),/ROI/)
 assert.equal(full.roiAssumed,full.roiRecorded)
 T.audit();assert.equal(output.value.split('\r\n').length,321)
 const snapshot=structuredClone(picture())
 T.example();assert.ok(dump().simulated)
 applyPicture(snapshot);assert.equal(page,23)
 assert.deepEqual(dump(),full)
 go(21);R.open(0);assert.ok(dlg.innerHTML.includes('Trial arm'))
 dlg.close()
 R.show(1);R.open(0);$('#actualLabel').value='ontime';R.record()
 assert.equal(R.active().rows[0].damage,null)
 T.openCurrent();const changed=dump()
 assert.equal(changed.evaluation.economics.observed,null)
 assert.ok(changed.evaluation.flags.includes('damage'))
 T.show(0)
 await T.load(file(data));assert.ok(T.view().includes('Corrections'))
 T.apply();assert.deepEqual(dump(),full)
 ModelDesk.select('boston311');ModelDesk.train()
 assert.equal(ModelDesk.snapshot().versions.length,0)
 // Switching between studies must return to the correct live batch, even
 // when the independent review demo is open.
 const live=R.tracked()[0]
 const other=structuredClone(live);other.id='OTHER';other.trial.id='T-OTHER'
 R.restore({batches:[live,other]})
 R.example()
 T.choose(1);T.show(2)
 applyPicture(structuredClone(picture()))
 assert.equal(T.selected().id,'OTHER')
 assert.match(T.view(),/ROI/)
 T.review()
 assert.equal(page,21)
 assert.equal(R.active().id,'OTHER')
 console.log('PASS · trial UI, demo isolation, tracked CSV, assignment, ITT, ROI, async read, audit & snapshot parity')
})()
`
vm.runInNewContext(source+body,{document,assert,window:{scrollTo(){}},console,atob,structuredClone,clearTimeout,setTimeout,performance})
 .catch(e=>{console.error(e);process.exitCode=1})
