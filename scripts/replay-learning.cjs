// Offline historical replay of the exact learner used by the web workbench.
// Run with --check to compare the aggregate artifact without rewriting it.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.resolve(__dirname,'..')
const load=name=>fs.readFileSync(path.join(root,'web',name+'.js'),'utf8')
const names=['industry-boston311','industry-scms','industry-olist','learning-data','learning-core']
const {data,learner}=vm.runInNewContext(names.map(load).join('\n;')+'\n;({data:LearningData,learner:LearningCore})',
 {atob,english:true,structuredClone,Math,Date,Number,Array,Set,Float64Array})
const history=JSON.parse(fs.readFileSync(path.join(root,'results','feedback.json'),'utf8'))
const day=r=>r.start.slice(0,10)
const isLate=r=>r.outcome==='late'
const countWhere=(rows,predicate)=>rows.reduce((n,r)=>n+Number(predicate(r)),0)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' differs from '+y)
assert.throws(()=>data.policy('__proto__'))
assert.throws(()=>data.batches('not-a-model'))

function validateHistory(id,batches,rows){
 const ref=history.industries[id]
 assert.equal(batches.length,ref.batches)
 assert.equal(rows.length,ref.records)
 assert.equal(countWhere(rows,isLate),ref.late)
 assert.equal(countWhere(rows,r=>r.status==='review'),ref.complete.assigned.total)
 assert.equal(countWhere(rows,r=>r.status==='review'&&isLate(r)),ref.complete.assigned.hits)
 assert.equal(countWhere(rows,r=>r.status==='overflow'),ref.complete.overflow)
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
 assert.equal(new Set(rows.map(day)).size,ref.days)
 let prior=''
 for(const b of batches){
  assert.ok(b.demo&&b.model===id&&b.rows.length&&b.rows.length<=5000)
  assert.ok(day(b.rows[0])>prior,'Batches must not split an observed day')
  for(const row of b.rows){
   assert.ok(day(row)>=prior)
   assert.equal(day(row),row.due.slice(0,10))
   assert.equal(row.start.slice(10),id==='scms'?'':'T00:00:00')
   assert.equal(row.due.slice(10),id==='boston311'?'T23:59:59':'')
   assert.equal(row.risk,row.raw)
   prior=day(row)
  }
 }
}

// Re-score using only fields known at admission. Check policy metrics against
// direct daily allocations and count how often the two policies pick different IDs.
function compare(rows,options,model,report){
 const {threshold,cap}=options
 const switches=Object.fromEntries(['both','added','removed','neither'].map(k=>[k,{n:0,late:0}]))
 let date='',used=0,squared=0,overflow=0
 for(const r of rows){
  if(day(r)!==date){date=day(r);used=0}
  const score=learner.predict(model,{raw:r.raw,start:r.start,due:r.due})
  assert.ok(Number.isFinite(score)&&score>=0&&score<=1)
  const raw=r.status==='review'
  const candidate=score>=threshold/100&&used<cap
  if(candidate)used++
  else if(score>=threshold/100)overflow++
  const cell=raw?(candidate?'both':'removed'):(candidate?'added':'neither')
  switches[cell].n++
  switches[cell].late+=Number(isLate(r))
  squared+=(score-Number(isLate(r)))**2
 }
 const {both,removed,added}=switches
 assert.equal(both.n+removed.n,report.raw.assigned)
 assert.equal(both.late+removed.late,report.raw.hits)
 assert.equal(both.n+added.n,report.candidate.assigned)
 assert.equal(both.late+added.late,report.candidate.hits)
 assert.equal(overflow,report.candidate.overflow)
 near(squared/rows.length,report.candidate.brier)
 near(report.candidate.brier-report.raw.brier,report.delta.brier)
 return switches
}

function replay(id){
 const batches=data.batches(id),rows=batches.flatMap(b=>b.rows)
 validateHistory(id,batches,rows)
 const options={...data.policy(id),scoreOnly:true}
 const {model,report}=learner.train(batches,options)
 const boundary=report.test.from
 const heldOut=rows.filter(r=>day(r)>=boundary)
 assert.equal(heldOut.length,report.test.n)
 assert.equal(countWhere(heldOut,isLate),report.test.late)
 assert.equal(report.train.n+heldOut.length,rows.length)
 assert.equal(report.purged,0)
 assert.ok(report.train.to<boundary)
 const switches=compare(heldOut,options,model,report)
 // A negative control: inverting every held-out label must not change any
 // fitted score. The observed outcomes should affect the evaluation only.
 const flipped=batches.map(b=>({...b,rows:b.rows.map(r=>day(r)<boundary?r:
  {...r,outcome:isLate(r)?'ontime':'late'})}))
 const negative=learner.train(flipped,options)
 assert.deepEqual(negative.model,model)
 assert.equal(negative.report.test.late,heldOut.length-report.test.late)

 const period=({n,days,late})=>({n,days,late})
 return {batches:batches.length,records:rows.length,thresholdPct:options.threshold,dailyCap:options.cap,
  train:period(report.train),test:period(report.test),raw:report.raw,candidate:report.candidate,
  delta:report.delta,decision:report.decision,switches,holdoutLabelInversion:'all fitted probabilities unchanged'}
}
const industries=Object.fromEntries(['boston311','scms','olist'].map(id=>[id,replay(id)]))
const result={
 scope:'Retrospective score-only logistic refit within previously analysed test cohorts. Packed scores are floored to whole percentages. IDs, calendar dates and deadlines are synthetic. Original observed-day groups and row order are preserved. Outcomes are assumed available at the split. No interventions or savings observed.',
 records:Object.values(industries).reduce((n,x)=>n+x.records,0),industries
}
assert.equal(result.records,89800)
const output=path.join(root,'results','learning.json')
const body=JSON.stringify(result,(key,x)=>{
 if(typeof x!=='number')return x
 assert.ok(Number.isFinite(x))
 return Number(x.toFixed(8))
},2)+'\n'
if(process.argv.includes('--check')){
 assert.equal(fs.readFileSync(output,'utf8'),body,'Historical replay changed. Inspect the differences before updating.')
}else fs.writeFileSync(output,body)
console.log('PASS · historical refits across three industries, paired slot changes and held-out label inversion')
