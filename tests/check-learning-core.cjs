const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const context={english:true}
const L=vm.runInNewContext(fs.readFileSync('web/learning-core.js','utf8')+';LearningCore',context)
const day=d=>new Date(Date.UTC(2025,0,d+1)).toISOString().slice(0,10)
const close=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<=tol,x+' differs from '+y)
const flatten=o=>JSON.parse(JSON.stringify(o))
function data(model='boston311',days=60,count=10){
 const rows=[]
 for(let d=0;d<days;d++)for(let j=0;j<count;j++){
  const start=model==='scms'?day(d):day(d)+'T'+String(j).padStart(2,'0')+':00:00'
  const due=model==='boston311'?day(d)+'T20:00:00':day(d)
  const raw=j<5?.95:.15,risk=j<5?.05:.85
  rows.push({id:'DO-NOT-EXPORT-'+d+'-'+j,start,due,raw,risk,
   outcome:(j<5)===(d%11===1)?'late':'ontime',task:{action:'SECRET'}})
 }
 return {model,rows}
}

const batch=data()
const snapshot=structuredClone(batch)
const settings={threshold:20,cap:2}
const result=L.train([batch],settings)
const {model,report}=result
assert.deepEqual(batch,snapshot)
assert.deepEqual(flatten(L.train([batch],settings)),flatten(result))
assert.doesNotMatch(JSON.stringify(result),/DO-NOT-EXPORT|SECRET|2025-01-01T00/)
assert.equal(report.train.n,420)
assert.equal(report.train.days,42)
assert.equal(report.test.days,18)
assert.equal(report.test.n,180)
assert.equal(report.test.from,day(42))
assert.equal(report.test.to,day(59))
assert.equal(report.purged,0)
assert.equal(report.raw.assigned,36)
assert.equal(report.raw.overflow,54)
assert.equal(report.saved.assigned,36)
assert.equal(report.delta.reference,'raw')
assert.equal(report.active,null)
assert.equal(report.decision,'improve')
assert.ok(report.delta.hi<0&&report.delta.lo<=report.delta.hi)
assert.equal(model.features.length,6)
assert.equal(model.weights.length,7)
assert.ok(model.weights.every(Number.isFinite))
assert.equal(report.delta.brier,report.candidate.brier-report.raw.brier)
assert.equal(report.delta.auc,report.candidate.auc-report.raw.auc)

// Predictions on held-out rows must match reports, including ties in ranking and
// day-wise first-come admission (not a top-N oracle using the rest of each day).
const test=batch.rows.slice(420)
function compare(k,score){
 let pairs=0,wins=0,brier=0,hits=0,assigned=0
 const slots=new Map(),values=new Map(test.map(r=>[r,score(r)]))
 for(const a of test){
  const p=values.get(a),day=a.start.slice(0,10),used=slots.get(day)||0
  brier+=(p-(a.outcome==='late'))**2
  if(p>=.2&&used<2){slots.set(day,used+1);assigned++;hits+=a.outcome==='late'}
  if(a.outcome!=='late')continue
  for(const b of test)if(b.outcome==='ontime'){
   pairs++
   const q=values.get(b)
   wins+=p>q?1:p===q?.5:0
  }
 }
 close(k.brier,brier/test.length)
 close(k.auc,wins/pairs)
 assert.equal(k.assigned,assigned)
 assert.equal(k.hits,hits)
 close(k.recall,hits/90)
 close(k.fpr,(assigned-hits)/90)
}
const roundTrip=flatten(model)
compare(report.raw,r=>r.raw)
compare(report.saved,r=>r.risk)
compare(report.candidate,r=>L.predict(roundTrip,r))
const e=L.explain(roundTrip,test[0])
close(e.risk,1/(1+Math.exp(-e.contributions.reduce((a,b)=>a+b,e.intercept))))
assert.equal(e.risk,L.predict(model,{...test[0],id:'changed',risk:0,outcome:'late'}))
assert.notEqual(e.risk,L.predict(model,{...test[0],raw:.01}))

// Holdout mutations cannot change fitted parameters. Historical risk choices and
// recorded actions are comparison data, never features.
const changed=structuredClone(batch)
for(const [i,row] of changed.rows.entries()){
 row.id='X'+i
 row.risk=0
 row.task={state:'done',action:row.outcome}
 if(i>=420){row.raw=1;row.outcome=row.outcome==='late'?'ontime':'late'}
}
const changedResult=L.train([changed],{cap:0})
assert.deepEqual(flatten(changedResult.model),flatten(model))
assert.equal(changedResult.report.raw.assigned,0)
assert.equal(changedResult.report.candidate.precision,null)
assert.equal(changedResult.report.candidate.recall,0)
assert.notEqual(changedResult.report.candidate.brier,report.candidate.brier)
const overlap=structuredClone(batch)
overlap.rows[0].due=day(42)+'T00:00:00'
overlap.rows[400].due=day(43)+'T01:00:00'
const purged=L.train([overlap])
assert.equal(purged.report.train.n,418)
assert.equal(purged.report.purged,2)
assert.equal(purged.report.test.n,180)
overlap.rows[0].outcome='late'
overlap.rows[400].raw=.33
assert.deepEqual(flatten(L.train([overlap])),flatten(purged))
const split=[{...batch,rows:batch.rows.slice(205)},{...batch,rows:batch.rows.slice(0,205)}]
assert.deepEqual(flatten(L.train(split,settings)),flatten(result))

// A previous challenger and its former test labels must not reenter the new test.
assert.throws(()=>L.train([batch],{active:model}),/previous version/)
const next=data('boston311',72)
const v2=L.train([next],{...settings,active:model})
assert.equal(v2.report.test.from,day(60))
assert.equal(v2.report.train.n,600)
assert.equal(v2.report.test.n,120)
assert.equal(v2.report.delta.reference,'active')
assert.equal(v2.report.delta.brier,v2.report.candidate.brier-v2.report.active.brier)
close(v2.report.active.brier,next.rows.slice(600).reduce((a,r)=>a+(L.predict(model,r)-(r.outcome==='late'))**2,0)/120)
assert.throws(()=>L.train([data('olist',80)],{active:model}),/mismatch/)
assert.throws(()=>L.train([next],{active:model,scoreOnly:true}),/mismatch/)
for(const patch of [{weights:[0]},{scales:model.scales.map(()=>0)},{means:model.means.map(()=>NaN)},
 {schema:2},{features:model.features.slice().reverse()},{lastTestDay:day(0)}])
 assert.throws(()=>L.predict({...model,...patch},batch.rows[0]))

// Check first-order optimum independently, including a zero-variance regressor,
// the unpenalized intercept and saturated original scores at both endpoints.
const scored=L.train([batch],{scoreOnly:true})
assert.equal(scored.model.features.length,1)
let g0=0,g1=scored.model.lambda*scored.model.weights[1]
for(const r of batch.rows.slice(0,420)){
 const err=L.predict(scored.model,r)-(r.outcome==='late')
 g0+=err;g1+=err*(Math.log(r.raw/(1-r.raw))-scored.model.means[0])/scored.model.scales[0]
}
close(g0,0,1e-5);close(g1,0,1e-5)
const constant=data()
constant.rows.forEach(r=>{r.raw=1;r.risk=0})
let flat=L.train([constant],{scoreOnly:true})
close(flat.report.raw.auc,.5)
close(flat.report.candidate.mean,.5)
close(flat.report.candidate.ece,0)
close(flat.report.candidate.brier,.25)
close(flat.report.delta.lo,-.25)
close(flat.report.delta.hi,-.25)
close(L.predict(flat.model,{...constant.rows[0],raw:0}),.5)
constant.rows.forEach(r=>{r.raw=.5})
assert.equal(L.train([constant],{scoreOnly:true}).report.decision,'uncertain')
const flipped=data()
flipped.rows.slice(420).forEach(r=>{r.outcome=r.outcome==='late'?'ontime':'late'})
assert.equal(L.train([flipped],{scoreOnly:true}).report.decision,'worse')
assert.equal(L.train([data('scms',10)]).report.decision,'limited')
assert.equal(L.train([data('scms')]).model.features.length,4)
assert.equal(L.train([data('olist')]).model.features.length,6)
assert.equal(L.train([data('scms',90)]).report.train.days,63)
assert.equal(L.train([data('olist')],{scoreOnly:true}).report.candidate.brier,scored.report.candidate.brier)

// Ties must stay in input order. Reversing a tied cohort changes its first slot.
const tied=data('scms',60,10)
for(let d=0;d<60;d++)for(let j=0;j<10;j++){
 const row=tied.rows[d*10+j]
 row.raw=.5;row.outcome=j===0?'late':'ontime'
}
const first=L.train([tied],{cap:1}).report.raw
const last=L.train([{...tied,rows:tied.rows.slice().reverse()}],{cap:1}).report.raw
assert.equal(first.hits,18)
assert.equal(last.hits,0)
assert.equal(first.auc,last.auc)
assert.throws(()=>L.train([{...batch,demo:true}]),/score-only/)
assert.throws(()=>L.train([{...batch,demo:true},batch],{scoreOnly:true}),/combine/)
assert.throws(()=>L.train([{...batch,trial:{}}]),/intervention/)

// Incomplete or invalid cohorts must fail rather than silently filter records.
for(const bad of [[],[batch,batch],[batch,data('scms')],[{model:'other',rows:test}],
 [data('scms',9)],[data('scms',10,5)]])assert.throws(()=>L.train(bad))
for(const patch of [{start:'2025-02-29T01:00:00'},{due:'2024-12-29T01:00:00'},{outcome:null},
 {id:''},{id:null},{outcome:'false'},{raw:NaN},{risk:2},{risk:null},{raw:'0.1'}]){
 const b=structuredClone(batch)
 Object.assign(b.rows[0],patch)
 assert.throws(()=>L.train([b]))
}
for(const bad of [{cap:-1},{cap:10001},{cap:1.1},{threshold:1.1},{threshold:101},{scoreOnly:1}])
 assert.throws(()=>L.train([batch],bad))
const mono=data()
mono.rows.slice(420).forEach(r=>{r.outcome='late'})
assert.throws(()=>L.train([mono]),/both outcomes/)
mono.rows.forEach(r=>{r.outcome='ontime'})
assert.throws(()=>L.train([mono]),/3 of each/)
context.english=false
assert.throws(()=>L.train([]),/已回填/)
console.log('PASS · L2 refit, temporal purge, future-only challenges, paired intervals, capped replay and artifact privacy')
