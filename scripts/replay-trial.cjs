// Reproduce the synthetic in-app intervention example, never a live pilot.
// Store aggregate values only, rounded to avoid platform-level libm differences.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const TrialCore=require('../web/trial-core.js'),TrialDemo=require('../web/trial-demo.js')
const {trial,rows,demo}=TrialDemo.make()
assert.equal(demo,true)
const design=TrialCore.design(trial.baseline,trial.mde)
assert.equal(design.total,trial.planned)
assert.ok(TrialCore.verify(rows,trial.seed))
assert.ok(TrialCore.verify([...rows].reverse(),trial.seed))
const evaluate=r=>TrialCore.evaluate(r,trial)
const result=evaluate(rows)
assert.ok(result.ready&&result.economics.ready)
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-9)
const sum=(r,f)=>r.reduce((s,x)=>s+f(x),0)
const a=rows.filter(r=>r.arm==='A'),b=rows.filter(r=>r.arm==='B')
assert.equal(a.length,b.length)
for(const [group,report] of [[a,result.a],[b,result.b]]){
 assert.equal(report.late,sum(group,r=>Number(r.outcome==='late')))
 assert.equal(report.received,sum(group,r=>r.received))
 assert.equal(report.sumCost,sum(group,r=>r.cost))
 assert.equal(report.sumDamage,sum(group,r=>r.damage))
}
const saving=f=>rows.length*(sum(a,f)/a.length-sum(b,f)/b.length)-trial.fixed
near(result.economics.totalNet,saving(r=>r.cost+trial.loss*Number(r.outcome==='late')))
near(result.economics.observed.totalNet,saving(r=>r.cost+r.damage))
const crossovers=sum(rows,r=>Number(r.received!==Number(r.arm==='B')))
assert.ok(crossovers>0)

// Remove the first 100 B outcomes in enrollment order, independently of label.
// Unknowns must block the effect estimate and both projected benefits.
let remaining=100
const partial=evaluate(rows.map(r=>{
 if(r.arm==='A'||!remaining)return r
 remaining--
 return {...r,outcome:null,damage:null}
}))
assert.equal(partial.b.missing,100)
assert.equal(partial.delta,null)
assert.equal(partial.ci,null)
assert.equal(partial.economics.totalNet,null)
assert.equal(partial.economics.observed,null)
assert.ok(partial.bounds[0]<0&&partial.bounds[1]>0)
assert.ok(partial.bounds[0]<=result.delta&&result.delta<=partial.bounds[1])

const noLog=key=>evaluate(rows.map(r=>({...r,[key]:null})))
const noCosts=noLog('cost'),noLosses=noLog('damage'),noReceipt=noLog('received')
for(const subset of [noCosts,noLosses,noReceipt]){
 assert.equal(subset.delta,result.delta)
 assert.deepEqual(subset.ci,result.ci)
}
assert.equal(noCosts.economics.totalNet,null)
assert.equal(noCosts.economics.observed,null)
assert.equal(noLosses.economics.totalNet,result.economics.totalNet)
assert.equal(noLosses.economics.observed,null)
assert.equal(noReceipt.a.receiptRate,null)
assert.equal(noReceipt.b.receiptRate,null)
assert.ok(noReceipt.flags.includes('receipt'))

const report={
 simulated:true,scope:'Synthetic randomized intervention. No actual Boston cases, measured pilot effects or realized savings.',
 seed:trial.seed,design,allocation:'1:1 within five fixed baseline risk bands, A usual process, B added intervention',
 estimand:'A minus B late rate by assigned arm. Net benefit compares all B with all A over n cases, charging fixed once.',
 intervals:'95% Newcombe for late reduction. Assumed net fixes cost means and loss per late. Logged net uses approximate Welch on combined expense and loss.',
 crossovers,result,
 checks:{
  first100BOutcomesHidden:{known:partial.b.known,missing:partial.b.missing,delta:partial.delta,bounds:partial.bounds,net:partial.economics.totalNet},
  allCostsHidden:{delta:noCosts.delta,net:noCosts.economics.totalNet,logged:noCosts.economics.observed},
  allLossesHidden:{net:noLosses.economics.totalNet,logged:noLosses.economics.observed},
  receiptLogsHidden:{delta:noReceipt.delta,exposedRateA:noReceipt.a.receiptRate,exposedRateB:noReceipt.b.receiptRate}
 }
}
const output=JSON.stringify(report,(_,x)=>typeof x==='number'?Number(x.toFixed(9)):x,2)+'\n'
const file=path.resolve(__dirname,'../results/trial.json')
assert.ok(!output.includes('SIM-'))
if(process.argv.includes('--check')){
 assert.equal(fs.readFileSync(file,'utf8'),output,'Trial replay changed. Inspect the difference before regenerating.')
}else fs.writeFileSync(file,output)
console.log('PASS · synthetic randomized trial, ITT, rollout economics and partial logs')
