// Reconcile a pair of source statements and keep observed and modeled value apart.
const assert=require('node:assert/strict')
const Trial=require('../web/trial-core.js'),Benefits=require('../web/benefits.js'),V=require('../web/value-core.js')
const near=(x,y,t=1e-8)=>assert(Number.isFinite(x)&&Math.abs(x-y)<=t,x+' ≠ '+y)
const zero=()=>({revenue:0,cogs:0,refund:0,reversal:0,repayment:0,statement:0})
function trial(nA=100,nB=100){
 const rows=[]
 for(const arm of ['A','B']){
  const b=arm==='B'
  for(let i=0;i<(b?nB:nA);i++){
   const late=i<(b?10:60)
   rows.push({id:'PRIVATE-'+arm+i,raw:.25,arm,received:b?1:0,cost:b?3:1,
    damage:late?100:0,outcome:late?'late':'ontime',executionVersion:1,
    intervention:b?{state:'done',version:1,owner:'SECRET'}:undefined})
  }
 }
 return {rows,trial:{loss:75,fixed:98765,execution:{actualFixed:300,history:[]}}}
}
function post(b,A=zero(),B=zero()){
 return b.trial.execution.finance={A,B,settled:true,basis:V.evidenceKey(b)}
}
function report(b,draft){
 const m=Trial.evaluate(b.rows,b.trial),s=Benefits.summarize(b,m)
 return V.evaluate(b,m,s,draft)
}
const b=trial(),initial=report(b)
assert.equal(initial.state,'none')
assert.equal(initial.adjusted,null)
assert.equal(initial.decision,'reconcile')
assert.equal(initial.base.totalNet,4500)
assert.equal(initial.base.contribution,null)
assert.equal(initial.base.repayment,null)
assert.equal(initial.base.breakEvenPer,5)
assert.equal(initial.base.breakEvenVolume,7)
const supplement=post(b,
 {revenue:1000,cogs:400,refund:70,reversal:30,statement:900,repayment:90000},
 {revenue:1600,cogs:700,refund:75,reversal:25,statement:1500,repayment:60000})
const before=structuredClone(b),r=report(b),q=r.adjusted
assert.deepEqual(before,b)
assert.deepEqual(initial.base,r.base)
assert.equal(r.state,'matched')
assert.equal(r.decision,'expand')
assert.deepEqual(r.gaps,{A:0,B:0})
assert.equal(q.contribution,300)
assert.equal(q.revenue,600)
assert.equal(q.cogs,300)
assert.equal(q.refund,5)
assert.equal(q.reversal,-5)
assert.equal(q.value,5300)
assert.equal(q.repayment,-30000)
assert.equal(q.incrementalSpend,500)
assert.equal(q.totalNet,4800)
assert.equal(q.roi,9.6)
assert.equal(q.perAssigned,48)
assert.equal(q.breakEvenPer,2)
assert.equal(q.breakEvenVolume,6)
assert(q.conditional)
for(let i=0;i<2;i++){
 near(q.ci[i],r.base.ci[i]+300)
 near(q.roiCi[i],q.ci[i]/500)
}
assert.doesNotMatch(JSON.stringify(r),/PRIVATE|SECRET/)
assert.notEqual(r.finance,supplement)
assert.notEqual(r.finance.A,supplement.A)
// Equal cash receipt changes in this group cannot change the estimated benefit.
const moreCash=structuredClone(supplement)
moreCash.B.repayment=1000000000000
assert.equal(report(b,moreCash).adjusted.totalNet,q.totalNet)
assert.equal(report(b,moreCash).adjusted.roi,q.roi)
const noSales=report(b,{...moreCash,A:zero(),B:{...zero(),repayment:1e6}})
assert.equal(noSales.adjusted.conditional,false)
assert.equal(noSales.adjusted.totalNet,noSales.base.totalNet)
assert.equal(noSales.adjusted.repayment,1e6)
// Variable spend and benefits respond to separate knobs, never the fixed cost.
assert.equal(V.scenario(null),null)
for(const p of [-1,501,'100',null,Infinity,NaN])assert.equal(V.scenario(q,{costPct:p}),null)
assert.equal(V.scenario(q).totalNet,q.totalNet)
const low=V.scenario(q,{valuePct:50,costPct:150})
assert.equal(low.incrementalSpend,600)
assert.equal(low.totalNet,2050)
near(low.roi,2050/600)
assert.equal(V.scenario(q,{valuePct:0,costPct:0}).totalNet,-300)
assert.deepEqual(report(b),r)
// A blank is not a zero. Do not calculate a result before the statement is signed.
for(const key of V.fields){
 const draft=structuredClone(supplement)
 draft.B[key]=null
 const part=report(b,draft)
 assert.deepEqual(part.missing,['B.'+key])
 assert.equal(part.state,'incomplete')
 assert.equal(part.adjusted,null)
}
const pending=report(b,{...supplement,settled:false,basis:null})
assert.equal(pending.state,'pending')
assert.equal(pending.adjusted,null)
const difference=structuredClone(supplement)
difference.A.statement=899.99
difference.B.statement=1500.01
const mismatch=report(b,difference)
assert.equal(mismatch.state,'mismatch')
assert.equal(mismatch.adjusted,null)
assert.deepEqual(mismatch.gaps,{A:.01,B:-.01})
assert.equal(mismatch.decision,'reconcile')
const badRefund=report(b,{...supplement,A:{...zero(),refund:.01}})
assert.equal(badRefund.state,'mismatch')
assert.equal(V.normalize(null),null)
for(const malformed of [
 [],{...supplement,A:null},{...supplement,A:{}},{...supplement,settled:'true'},
 {...supplement,basis:'invalid'},{...supplement,staff:'PRIVATE'},
 ...['',undefined,'0',false,NaN,-1,.001,Infinity,1e12+1].map(revenue=>({...supplement,A:{...zero(),revenue}}))
]){
 assert.throws(()=>V.normalize(malformed))
 const invalid=report(b,malformed)
 assert.equal(invalid.state,'invalid')
 assert.equal(invalid.adjusted,null)
 assert.equal(invalid.finance,null)
}
assert.match(supplement.basis,/^[0-9a-f]{16}$/)
const sorted=structuredClone(b)
sorted.rows.reverse()
sorted.trial.fixed=1e6
sorted.trial.loss=1
assert.equal(V.evidenceKey(sorted),supplement.basis)
assert.equal(report(sorted).state,'matched')
for(const edit of [
 x=>x.rows[0].cost++,x=>x.rows[0].damage++,x=>x.rows[0].executionVersion++,
 x=>x.rows[0].received=1,x=>x.rows.at(-1).intervention.state='active',
 x=>x.trial.execution.actualFixed++,x=>x.trial.execution.history.push({op:'fixed'}),
 x=>x.trial.execution.finance.basis=null
]){
 const x=structuredClone(b)
 edit(x)
 assert.equal(report(x).state,'stale')
 assert.equal(report(x).adjusted,null)
 assert.equal(report(x).decision,'reconcile')
}
const open=trial()
open.rows.at(-1).intervention.state='active'
post(open)
assert.equal(report(open).base,null)
assert.equal(report(open).adjusted,null)
assert.equal(report(open).reason,'records')
// Original arm sizes even when treatment was missed. Non-integer cents from
// volume scaling are not rounded until display.
const uneven=trial(100,101)
uneven.rows.at(-1).received=0
uneven.rows.at(-1).intervention.state='failed'
post(uneven,{...zero(),revenue:10.01,statement:10.01},{...zero(),revenue:14,statement:14})
const u=report(uneven)
near(u.adjusted.contribution,14-10.01*101/100)
near(u.adjusted.totalNet,(60-1000/101-2)*101-300+14-10.01*101/100)
assert.equal(u.adjusted.volume,101)
const saved=trial()
saved.trial.execution.actualFixed=0
saved.rows.forEach(x=>{x.cost=x.arm==='A'?5:1})
post(saved)
assert.equal(report(saved).adjusted.roi,null)
assert.equal(report(saved).adjusted.roiCi,null)
assert.equal(report(saved).adjusted.breakEvenVolume,1)
assert.equal(V.scenario(report(saved).adjusted).roi,null)
const small=trial(5,5)
post(small)
assert.equal(report(small).reason,'sample')
const demo=structuredClone(b)
demo.demo=true
assert.equal(report(demo).reason,'demo')
assert.equal(report(demo).decision,'monitor')
// Expansion requires an actual increase in execution rates, not counts.
// Retain all assignments in ITT, including skipped B tasks and A crossovers.
for(const [inA,inB,nB,decision] of [[0,0,100,'monitor'],[30,30,100,'monitor'],
 [51,51,101,'monitor'],[83,12,100,'monitor'],[10,95,101,'expand']]){
 const mixed=trial(100,nB)
 mixed.rows.forEach((x,i)=>{
  if(x.arm==='A')x.received=+(i<inA)
  else if(i-100>=inB){x.received=0;x.intervention.state='skipped'}
 })
 post(mixed)
 const check=report(mixed)
 assert.equal(check.decision,decision)
 assert.equal(check.reason,decision==='monitor'?'execution':'positive')
 assert.equal(check.adjusted.volume,nB)
 assert(check.adjusted.ci[0]>0)
}
const harmful=trial()
for(const x of harmful.rows){
 x.outcome=x.outcome==='late'?'ontime':'late'
 x.damage=x.outcome==='late'?100:0
}
post(harmful)
assert.equal(report(harmful).decision,'stop')
assert.equal(report(harmful).reason,'quality')
const bad=trial()
bad.rows.filter(x=>x.arm==='B').forEach(x=>{x.cost=110})
post(bad)
assert.equal(report(bad).decision,'stop')
assert.equal(report(bad).reason,'negative')
assert.equal(report(bad).adjusted.breakEvenVolume,null)
// An aggregate-only shift cannot make an otherwise losing result a rollout.
post(bad,zero(),{...zero(),revenue:20000,statement:20000})
assert.equal(report(bad).decision,'monitor')
assert.equal(report(bad).reason,'crossing')
const flat=trial()
flat.rows.forEach(x=>{x.damage=0})
post(flat)
assert.equal(report(flat).decision,'monitor')
assert.equal(report(flat).reason,'interval')
console.log('PASS · net sales, excluded principal, cents reconciliation, stale evidence, conditional intervals, break-even and recommendation guards')
