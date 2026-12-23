// Run from any directory with Node 24. No network, raw customer data or model calls.
// Start at the stored scores and check queue -> tasks -> outcome CSV -> evaluation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const root=path.resolve(__dirname,'..')
const source=['engine','olist-data','delivery','industry-engine','industry-boston311','industry-scms',
 'industry-olist','industry-batch','industries','outcome-core','outcome-metrics']
 .map(name=>fs.readFileSync(path.join(root,'web',name+'.js'),'utf8')).join('\n;')
const {I,B,E,C,M}=vm.runInNewContext(source+
 '\n;({I:Industries,B:IndustryBatch,E:IndustryEngine,C:OutcomeCore,M:OutcomeMetrics})',
 {Math,Date,Number,JSON,atob,english:true,structuredClone})
const now=i=>new Date(Date.UTC(2001,0,1,0,0,i)).toISOString()
const ratio=(x,n)=>n?x/n:null
const counts=['total','known','hits','falseAlarms','misses','trueNegatives']
function finish({total,known,hits,falseAlarms,misses,trueNegatives}){
 return {total,known,hits,falseAlarms,misses,trueNegatives,
  precision:ratio(hits,known),recall:ratio(hits,hits+misses),fpr:ratio(falseAlarms,falseAlarms+trueNegatives)}
}
function checkRates(decision){
 const expected=finish(decision)
 for(const key of ['precision','recall','fpr'])assert.equal(decision[key],expected[key])
}

// Only the low seven bits of the first byte can reach the queue. Times stand
// for relative order within an observed day. Empty days have no effect on caps.
function* chunks(model,bytes){
 let records=[],offset=0
 for(const [day,count] of model.lengths.entries()){
  assert.ok(Number.isInteger(count)&&count>0&&count<=5000)
  if(records.length+count>5000){yield records;records=[]}
  const date=new Date(Date.UTC(2000,0,1+day)).toISOString().slice(0,10)
  const due=date+(model.id==='boston311'?'T23:59:59':'')
  for(let i=0;i<count;i++,offset++){
   const clock=new Date(i*1000).toISOString().slice(11,19)
   const start=date+(model.id==='scms'?'':'T'+clock)
   const raw=(bytes[3*offset]&127)/100
   assert.ok(raw<=1)
   records.push({row:{id:'CASE-'+offset,start,due},raw})
  }
 }
 if(records.length)yield records
 assert.equal(offset*3,bytes.length)
 assert.equal(offset,model.counts[3][0])
}

function replay(index){
 I.restore({index})
 const m=I.model(),policy=I.settings()
 const [threshold,cap]=({boston311:[25,50],scms:[10,2],olist:[14,10]})[m.id]
 assert.deepEqual([policy.method,policy.threshold,policy.cap],['raw',threshold,cap])
 const bytes=Buffer.from(m.sequence,'base64')
 const batches=[]
 for(const records of chunks(m,bytes)){
  const queue=B.queue(records)
  const batch=C.create('TEST-'+m.id+'-'+(batches.length+1),m.id,policy,queue,now(0))
  assert.equal(batch.rows.length,records.length)
  for(const r of batch.rows){
   assert.equal(r.outcome,null)
   assert.equal(Boolean(r.task),r.status==='review')
  }
  // Exercise task transitions independently of outcomes, with one simulated
  // operator per batch. No human actions are inferred from historical labels.
  const sample=batch.rows.find(r=>r.task)
  if(sample){
   C.transition(batch,sample.id,'active','TEST','Open example',now(1))
   C.transition(batch,sample.id,'done','TEST','Close example',now(2))
   assert.equal(sample.task.state,'done')
   assert.equal(sample.outcome,null)
  }
  batches.push(batch)
 }

 // Reveal outcomes only after every admission decision has been frozen.
 const outcome=r=>bytes[3*Number(r.id.slice(5))]>>7?'late':'ontime'
 const totals={alert:{},assigned:{}}
 let reviewed=0,lateReviewed=0,overflow=0,blockedLate=0
 for(const batch of batches){
  const lines=['batch_id,id,outcome']
  const review=[]
  for(const r of batch.rows){
   const line=[batch.id,r.id,outcome(r)].join(',')
   lines.push(line)
   if(r.status==='review')review.push(line)
  }
  if(review.length){
   const partial=C.preview(batch,[lines[0],...review].join('\r\n'))
   assert.equal(partial.changes.length,review.length)
   assert.equal(C.apply(batch,partial,now(3)),review.length)
  }
  const subset=M.evaluate(batch,m)
  assert.equal(subset.known,review.length)
  assert.equal(subset.coverage,review.length/batch.rows.length)
  assert.equal(subset.groups.overflow.known+subset.groups.routine.known,0)
  assert.equal(subset.assigned.misses,0)
  checkRates(subset.assigned)
  reviewed+=subset.known
  lateReviewed+=subset.late

  // A complete CSV deliberately repeats the reviewed rows, in a different
  // order. Previously recorded outcomes must not be counted twice.
  const full=C.preview(batch,[lines[0],...lines.slice(1).reverse()].join('\r\n'))
  assert.equal(full.corrections,0)
  assert.equal(full.unchanged,review.length)
  assert.equal(C.apply(batch,full,now(4)),batch.rows.length-review.length)
  for(const r of batch.rows)assert.equal(r.outcome,outcome(r))
  const measured=M.evaluate(batch,m)
  assert.equal(measured.known,batch.rows.length)
  assert.equal(measured.coverage,1)
  assert.equal(measured.assigned.hits,subset.late)
  for(const key of ['alert','assigned']){
   const stage=measured[key]
   checkRates(stage)
   for(const k of counts)totals[key][k]=(totals[key][k]||0)+stage[k]
  }
  overflow+=measured.groups.overflow.total
  blockedLate+=measured.groups.overflow.late
 }

 // Independent day-by-day reference. Denominators are pooled across all
 // batches for this industry, rather than averaging percentages by batch.
 const [n,late]=m.counts[3],ref=E.replay(m,policy)
 const assigned=finish(totals.assigned),alert=finish(totals.alert)
 assert.equal(assigned.total,ref.alerts)
 assert.equal(reviewed,ref.alerts)
 assert.equal(lateReviewed,ref.hits)
 assert.equal(overflow,ref.overflow)
 assert.equal(blockedLate,ref.blockedLate)
 for(const [decision,slots,hits] of [[assigned,ref.alerts,ref.hits],[alert,ref.alerts+overflow,ref.hits+blockedLate]]){
  assert.equal(decision.total,slots)
  assert.equal(decision.known,slots)
  assert.equal(decision.hits,hits)
  assert.equal(decision.misses,late-hits)
  assert.equal(decision.falseAlarms,slots-hits)
  assert.equal(decision.trueNegatives,n-late-(slots-hits))
 }
 return {records:n,late,days:m.lengths.length,batches:batches.length,
  method:policy.method,thresholdPct:threshold,dailyCap:cap,
  assignedLabelsOnly:{known:reviewed,coverage:ratio(reviewed,n),late:lateReviewed,lateRate:ratio(lateReviewed,reviewed)},
  complete:{known:n,coverage:1,lateRate:ratio(late,n),alert,assigned,overflow,blockedLate}}
}

const industries=Object.fromEntries([0,1,2].map(i=>{
 const data=replay(i)
 return [I.model().id,data]
}))
const records=Object.values(industries).reduce((sum,r)=>sum+r.records,0)
assert.equal(records,89800)
const result={records,scope:'Later cohorts, raw scores floored to whole percentage points. Synthetic identifiers and timestamps preserve order and daily limits. Simulated task updates only.',industries}
const file=path.join(root,'results','feedback.json')
const body=JSON.stringify(result,null,2)+'\n'
if(process.argv.includes('--check')){
 assert.equal(fs.readFileSync(file,'utf8'),body,'Feedback results changed. Review before regenerating.')
}else fs.writeFileSync(file,body)
console.log('PASS · 89,800 historical cases, capped review tasks and partial vs complete outcome imports')
