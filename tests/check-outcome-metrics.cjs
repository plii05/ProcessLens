const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const ctx={english:true,head:(title,badge)=>title+badge,tag:String,table:(title,rows)=>title+JSON.stringify(rows)}
const M=vm.runInNewContext(fs.readFileSync('web/outcome-metrics.js','utf8')+'\nOutcomeMetrics',ctx)
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-10,a+' vs '+b)
const model={id:'boston311',drift:{reference:[0,1,0,0,1,1,0,1,2,1]}}
const batch=rows=>({id:'private-batch',model:model.id,policy:{threshold:50,cap:3},rows})
const row=(status,raw,risk,outcome=null,state='pending')=>({
 status,raw,risk,outcome,task:status==='review'?{state,owner:'private-owner',action:'private-note'}:null
})
const rows=[
 row('review',.85,.9,'late','done'),
 row('review',.55,.6,'ontime','active'),
 row('overflow',.7,.6,'late'),
 row('routine',.4,.3,'late'),
 row('routine',.1,.1,'ontime'),
 row('review',.92,.86,null,'done'),
 row('overflow',.8,.5)
].map((r,i)=>({...r,id:'private-'+i}))
const b=batch(rows),snapshot=JSON.stringify(b)
const result=M.evaluate(b,model),m=JSON.parse(JSON.stringify(result))
assert.equal(JSON.stringify(b),snapshot)
assert.doesNotMatch(JSON.stringify(m),/private-/)
assert.deepEqual([m.total,m.known,m.missing,m.late,m.ontime],[7,5,2,3,2])
near(m.lateRate,.6);near(m.coverage,5/7)
assert.deepEqual(m.groups.review,{total:3,known:2,late:1,coverage:2/3,lateRate:.5})
assert.deepEqual(m.groups.overflow,{total:2,known:1,late:1,coverage:.5,lateRate:1})
assert.deepEqual(m.groups.routine,{total:2,known:2,late:1,coverage:1,lateRate:.5})
assert.deepEqual(m.alert,{total:5,known:3,hits:2,falseAlarms:1,misses:1,trueNegatives:1,precision:2/3,recall:2/3,fpr:.5})
assert.deepEqual(m.assigned,{total:3,known:2,hits:1,falseAlarms:1,misses:2,trueNegatives:1,precision:.5,recall:1/3,fpr:.5})
assert.deepEqual(m.completed,{total:2,known:1,hits:1,falseAlarms:0,misses:2,trueNegatives:2,precision:1,recall:1/3,fpr:0})
near(m.psi,0);near(m.selected.auc,.75);near(m.raw.auc,5/6)
near(m.selected.brier,.206);near(m.selected.mean,.5);near(m.selected.ece,.22)
assert.deepEqual(m.selected.bins.find(x=>x.index===6),{index:6,n:2,mean:.6,observed:.5})
// Unknown outcomes affect workload and PSI only. They must not count as on time.
const labelled=M.evaluate(batch(rows.slice(0,5)),model)
assert.ok(labelled.psi>0)
for(const key of ['selected','raw'])assert.deepEqual(labelled[key],result[key])
assert.equal(M.evaluate(b,{...model,id:'olist'}).psi,null)
assert.equal(M.evaluate(b).psi,null)
const empty=M.evaluate(batch([]),model)
for(const field of [empty.coverage,empty.lateRate,empty.selected.mean,empty.selected.ece,empty.selected.brier,
 empty.selected.auc,empty.psi,empty.alert.fpr,empty.assigned.precision,empty.assigned.recall])assert.equal(field,null)
const none=batch([rows[5]])
const pending=M.evaluate(none,model)
assert.equal(pending.known,0);assert.equal(pending.completed.total,1)
assert.equal(pending.coverage,0);assert.equal(pending.lateRate,null)
assert.equal(pending.completed.precision,null)
assert.match(M.view(none,model),/Record actual outcomes/)
const positive=batch([row('overflow',1,1,'late')])
const one=M.evaluate(positive,model)
assert.equal(one.alert.precision,1)
assert.equal(one.assigned.precision,null)
assert.equal(one.assigned.recall,0)
assert.equal(one.assigned.fpr,null)
assert.equal(one.selected.auc,null)
assert.equal(one.selected.brier,0)
assert.equal(one.selected.bins[0].index,9)
assert.equal(one.assigned.misses,1)
const negative=M.evaluate(batch([row('routine',0,0,'ontime')]),model)
assert.equal(negative.selected.auc,null)
assert.equal(negative.assigned.recall,null)
assert.equal(negative.assigned.fpr,0)
assert.equal(negative.selected.bins[0].index,0)
assert.throws(()=>M.evaluate(batch([row('review',NaN,.1)]),model),/Invalid saved/)
assert.throws(()=>M.evaluate(batch([row('invalid',0,0)]),model),/Invalid saved/)
for(const data of [b,batch([]),positive,none]){
 ctx.english=true
 const html=M.view(data,model)
 assert.doesNotMatch(html,/NaN|Infinity|undefined|private-|[一-鿿]/)
 ctx.english=false
 assert.match(M.view(data,model),/实际结果评估/)
}
ctx.english=true
assert.match(M.view(b,model),/2 outcomes are missing/)
assert.match(M.view(positive,model),/Only one outcome class/)
// Independent pairwise count, with boundary probabilities and many exact ties.
for(let n=2;n<=77;n++){
 const sample=Array.from({length:n},(_,i)=>row('routine',0,((i*i+5*n)%7)/6,i%3?'ontime':'late'))
 const pos=sample.filter(x=>x.outcome==='late'),neg=sample.filter(x=>x.outcome==='ontime')
 let wins=0
 for(const p of pos)for(const q of neg)wins+=p.risk>q.risk?1:p.risk===q.risk?.5:0
 const metrics=M.evaluate(batch(sample),model)
 near(metrics.selected.auc,wins/(pos.length*neg.length))
 near(metrics.raw.auc,.5)
}
console.log('PASS · outcome coverage, review stages, ties, score calibration, drift and aggregate privacy')
