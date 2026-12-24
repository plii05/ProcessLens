// Compare the trial ledger to hand calculations using the original arm sizes.
// The separate rollout scenario must not feed trial-period costs or assignment.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const C=require('../web/trial-core.js'),B=require('../web/benefits.js')
const near=(a,b,tol=1e-8)=>assert(Number.isFinite(a)&&Math.abs(a-b)<tol,a+' vs '+b)
const row=(arm,cost,damage,received,state)=>({arm,cost,damage,received,raw:.3,
 outcome:damage?'late':'ontime',intervention:state?{state,owner:'PRIVATE'}:undefined})
function batch(rows,fixed=12){
 return {id:'PRIVATE',trial:{action:'PRIVATE',fixed:4000,loss:800,execution:{actualFixed:fixed}},
  rows:rows.map((r,i)=>({...r,id:'PRIVATE-'+i}))}
}
const original=batch([
 row('A',1,100,0),row('A',2,50,1),row('A',3,0,0),
 row('B',5,0,1,'done'),row('B',7,10,0,'failed')
])
const summary=x=>B.summarize(x,C.evaluate(x.rows,x.trial))
const saved=structuredClone(original)
const answer=summary(original)
assert.deepEqual(original,saved)
assert.doesNotMatch(JSON.stringify(answer),/PRIVATE/)
assert.equal(answer.status,'exploratory')
assert.equal(answer.execution.closed,2)
assert.equal(answer.execution.failed,1)
assert.equal(answer.execution.controlTreated,1)
assert.equal(answer.execution.confirmedRate,.5)
assert.equal(answer.execution.notTreated,1)
assert.equal(answer.actual.spend,30)
assert.equal(answer.actual.loss,160)
assert.equal(answer.estimate.volume,2)
assert.equal(answer.estimate.avoidedLoss,90)
assert.equal(answer.estimate.incrementalCost,8)
assert.equal(answer.estimate.incrementalSpend,20)
assert.equal(answer.estimate.totalNet,70)
assert.equal(answer.estimate.perAssigned,35)
assert.equal(answer.estimate.roi,3.5)
const scenario=structuredClone(original)
scenario.trial.fixed=1e6;scenario.trial.loss=0
const modified=summary(scenario)
near(modified.estimate.ci[0],answer.estimate.ci[0])
near(modified.estimate.ci[1],answer.estimate.ci[1])
assert.equal(modified.estimate.totalNet,70)
scenario.trial.execution.actualFixed=0
assert.equal(summary(scenario).estimate.totalNet,82)
scenario.trial.execution.actualFixed=null
assert.equal(summary(scenario).actual.spend,null)
assert.equal(summary(scenario).estimate,null)
// Changing exposure records alone never selects a different analysis cohort.
scenario.trial.execution.actualFixed=12
scenario.trial.fixed=original.trial.fixed
scenario.rows[1].received=0
scenario.rows[4].received=1
scenario.rows[4].intervention.state='done'
assert.deepEqual(summary(scenario).estimate,answer.estimate)
scenario.rows[4].received=0
assert.equal(summary(scenario).status,'conflict')
assert.equal(summary(scenario).estimate,null)
for(const state of ['pending','active',undefined]){
 const x=structuredClone(original)
 x.rows[4].intervention=state?{state}:undefined
 assert.equal(summary(x).estimate,null)
 assert.equal(summary(x).execution.open,1)
}
for(const [key,gap] of [['outcome','outcome'],['cost','cost'],['damage','damage'],['received','receipt']]){
 const x=structuredClone(original)
 x.rows[2][key]=null
 if(key==='outcome')x.rows[2].damage=null
 const s=summary(x)
 assert.equal(s.status,'incomplete')
 assert.equal(s.missing[gap],1)
 assert.equal(s.estimate,null)
 if(key==='cost'){
  assert.equal(s.actual.spend,null)
  assert.equal(s.actual.loggedCost,15)
 }
 if(key==='damage')assert.equal(s.actual.loss,null)
}
const allFree=batch([row('A',0,0,0),row('B',0,0,1,'done')],0)
const free=summary(allFree)
assert.equal(free.actual.spend,0)
assert.equal(free.estimate.totalNet,0)
assert.equal(free.estimate.ci,null)
assert.equal(free.estimate.roi,null)
allFree.rows[0].cost=.1
allFree.rows[1].cost=.3
allFree.trial.execution.actualFixed=.2
assert.equal(summary(allFree).actual.spend,.6)
assert.equal(summary(allFree).estimate.totalNet,-.4)
const balanced=batch([row('A',10,0,0),row('A',14,0,0),row('B',5,0,1,'done'),row('B',9,0,0,'skipped')],2)
const positive=summary(balanced)
assert.equal(positive.estimate.roi,null)
assert.equal(positive.estimate.totalNet,8)
near(positive.estimate.ci[0],8-2*4.303*Math.sqrt(8))
near(positive.estimate.ci[1],8+2*4.303*Math.sqrt(8))
balanced.rows[0].arm='B'
assert.equal(summary(balanced).estimate,null)
assert.equal(summary(balanced).invalidAllocation,true)
const many=x=>batch(Array.from({length:100},(_,i)=>i%2?
 row('B',x+(i%4===1?2:0),0,1,'done'):row('A',10+i%4,0,0)),0)
assert.equal(summary(many(1)).status,'positive')
assert.equal(summary(many(10)).status,'uncertain')
assert.equal(summary(many(25)).status,'negative')
const d=require('../web/trial-demo.js').make()
d.trial.execution={actualFixed:500}
for(const r of d.rows)if(r.arm==='B')r.intervention={state:r.received?'done':'skipped'}
const demo=summary(d)
assert.equal(demo.simulated,true)
assert.equal(demo.execution.treated,459)
assert.equal(demo.actual.spend,7284)
assert.equal(demo.estimate.totalNet,6947)
assert.equal(demo.estimate.avoidedLoss,11021)
near(demo.estimate.ci[0],1962.5337207522562)
const view=vm.runInNewContext(['study-ui','benefits'].map(k=>fs.readFileSync('web/'+k+'.js','utf8')).join('\n;')+
 '\n;(b,m,en)=>{english=en;return Benefits.view(b,m)}',{
 english:false,head:(x,y)=>x+y,tag:x=>x,table:(x,y)=>x+JSON.stringify(y)
})
for(const x of [original,scenario,d,balanced,allFree,many(25),many(1),many(10)]){
 const m=C.evaluate(x.rows,x.trial)
 for(const en of [false,true]){
  const html=view(x,m,en)
  assert.doesNotMatch(html,/undefined|NaN|Infinity|PRIVATE|\[object Object\]/)
  if(en)assert.doesNotMatch(html,/[一-鿿]/)
  if(x===d){
   assert.match(html,/6,947/)
   assert.match(html,/1,962\.53/)
   assert.match(html,en?/Simulation/:/模拟数据/)
  }
 }
}
console.log('PASS · trial ledger, assigned-volume ITT, Welch interval, missing data, crossovers, cost separation and bilingual display')
