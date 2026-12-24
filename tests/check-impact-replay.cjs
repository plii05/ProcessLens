const assert=require('node:assert/strict')
const {load}=require('../scripts/replay-impact.cjs')
let renders=0
const env={english:false,head:(a,b)=>a+b,tag:x=>x,table:(h,r)=>h+JSON.stringify(r),render(){renders++}}
const {ImpactReplay:R,Review,Study}=load(env)
const local=x=>JSON.parse(JSON.stringify(x))
const result=local(R.report()),s=result.summary
assert.equal(result.cut,'2012-01-25T16:58:57.000Z')
assert.equal(result.train,1843)
assert.equal(result.realizedNet,null)
assert.equal(s.queued+result.excluded.closed+result.excluded.expired,s.eligible)
assert.deepEqual([s.eligible,s.queued,s.late,s.days,s.starts,s.reviews],[897,532,343,152,147,274])
assert.deepEqual([s.firstInHits,s.deadlineHits,s.riskHits,s.difference],[188,192,174,-18])
assert.deepEqual(s.interval95,[-38,1])
assert.deepEqual(s.queueInterval95,[-29,-8])
assert.equal(s.onlyRisk-s.onlyDeadline,s.difference)
assert.equal(s.scenarioCost,2740)
assert.deepEqual(result.policies.map(p=>p.scenarioNet),[1020,1100,740])
assert.deepEqual(result.sensitivity[0],{preventionPct:0,fifo:-2740,deadline:-2740,risk:-2740})
assert.doesNotMatch(JSON.stringify(result),/ticketId|case_id|SIM-|NaN|Infinity/)
// Rebuild historical eligibility independently from the same event stream.
const histories=new Map(Study.log(true).list.map(c=>[c.id,c.a]))
const data=Review.prepare(true,72)
const groups=new Map(),labels=new Map()
for(const x of data.rows){
 const a=histories.get(x.id),start=a[0].t,midnight=Date.parse(x.day+'T00:00:00Z')+864e5,due=start+72*36e5
 const observed=a.filter(e=>e.t<=midnight)
 assert.equal(R.freeze(a),R.freeze(observed))
 assert.equal(R.freeze(a),R.freeze([...observed,{n:'A6',t:midnight+1}]))
 if(observed.some(e=>e.n==='A6')||due<=midnight)continue
 const q=groups.get(x.day)||[]
 q.push({arrival:x.time,id:x.id,due,risk:x.probs.at(-1),start:new Date(start).toISOString().slice(0,10)})
 groups.set(x.day,q)
 labels.set(x.id,x.late)
}
assert.equal(labels.size,532)
const assigned=R.allocate(groups,2),rev=new Map([...groups].map(([k,g])=>[k,g.slice().reverse()]))
const permuted=R.allocate(rev,2)
for(const id of Object.keys(assigned)){
 assert.deepEqual([...assigned[id]],[...permuted[id]])
 let total=0
 for(const g of groups.values()){
  const picked=g.filter(r=>assigned[id].has(r.id))
  assert.equal(picked.length,Math.min(2,g.length))
  total+=picked.filter(r=>labels.get(r.id)).length
 }
 assert.equal(total,result.policies.find(p=>p.id===id).hits)
}
// The routing and paired analysis remain fixed when the time spent reviewing changes.
assert(result.policies.every(p=>p.feasibleHits===p.hits&&p.tooLateHits===0))
R.restore({...result.settings,minutes:60})
const slower=local(R.report())
assert.deepEqual(slower.summary.interval95,s.interval95)
assert.equal(slower.summary.scenarioCost,16440)
assert.deepEqual(slower.policies.map(p=>p.hits),[188,192,174])
assert.deepEqual(slower.policies.map(p=>p.feasibleHits),[186,190,173])
assert.deepEqual(slower.policies.map(p=>p.tooLateHits),[2,2,1])
assert.deepEqual(slower.policies.map(p=>p.scenarioNet),[-12720,-12640,-12980])
for(const p of slower.policies){
 assert.equal(p.breakEven,16440/(p.feasibleHits*200))
 for(const z of slower.sensitivity)assert.equal(z[p.id],p.feasibleHits*2*z.preventionPct-16440)
}
for(env.english of [false,true])assert.ok(R.view().includes(env.english?'Feasible hits':'可按时复核'))
// Finishing exactly at the deadline counts, one millisecond later does not.
const boundary={id:'1',arrival:1,due:864e5+36e5,risk:1}
const toy={queues:new Map([['day',[boundary]]]),labels:new Map([['1',true]])}
const picked=R.allocate(toy.queues,1)
assert.equal(R.feasible(toy,picked,60).deadline,1)
boundary.due--
assert.equal(R.feasible(toy,picked,60).deadline,0)
assert.equal(R.feasible(toy,picked,0).deadline,1)
toy.labels.set('1',false)
assert.equal(R.feasible(toy,picked,0).deadline,0)
R.restore(result.settings)
const opposite=new Map([...labels].map(([id,v])=>[id,!v]))
const reversed=R.compare({eligible:s.eligible,labels:opposite,queues:groups},2)
assert.equal(reversed.difference,-s.difference)
assert.equal(reversed.riskHits,s.reviews-s.riskHits)
const prefix=[{n:'A1',t:0},{n:'A2',t:1000}]
assert.equal(R.freeze([...prefix,{t:864e5,n:'A6'}]),'closed')
assert.equal(R.freeze([...prefix,{t:864e5+1,n:'A6'}]),'open')
assert.equal(R.freeze([prefix[0],{n:'A2',t:72*36e5-1}]),'expired')
for(const cap of [0,1,2,4,100]){
 R.restore({...result.settings,cap})
 const x=R.report()
 const n=[...groups.values()].reduce((a,g)=>a+Math.min(cap,g.length),0)
 for(const p of x.policies){
  assert.equal(p.hits+p.falseAlarms,n)
  assert.equal(p.reviews,n)
  assert.equal(p.hits+p.misses,s.late)
  if(!cap)assert.equal(p.precision,null)
 }
 if(cap===100)assert(x.policies.every(p=>p.hits===343))
 if(!cap)assert(x.policies.every(p=>p.scenarioNet===0&&p.breakEven===null))
 for(env.english of [false,true]){
  const html=R.view()
  assert.doesNotMatch(html,/undefined|Infinity|NaN|\[object Object\]/)
  if(env.english)assert.doesNotMatch(html,/[一-鿿]/)
  if(cap===2)assert.ok(html.includes(env.english?'18 fewer':'少命中 18'))
 }
}
R.restore({...result.settings,cap:-1})
assert.deepEqual(local(R.snapshot()),result.settings)
R.restore({...result.settings,value:0})
assert(R.report().policies.every(x=>x.scenarioNet===-2740&&x.breakEven===null))
R.restore({...result.settings,wage:0,prevention:0})
assert(R.report().policies.every(x=>x.scenarioNet===0&&x.breakEven===0))
R.restore({...result.settings,wage:600,minutes:30,prevention:100})
assert(R.report().policies.every(x=>x.scenarioNet<0&&x.breakEven>1))
R.restore(result.settings)
const form={elements:Object.fromEntries(Object.entries(result.settings).map(([k,v])=>[k,{value:String(v)}]))}
form.elements.cap.value=''
R.apply(form)
assert.equal(renders,0)
form.elements.cap.value='1'
R.apply(form)
assert.equal(renders,1)
assert.equal(R.report().summary.reviews,152)
R.reset()
assert.equal(renders,2)
const draft=R.report()
draft.summary.interval95[0]=100
draft.settings.cap=10
assert.deepEqual(local(R.report()),result)
console.log('PASS · fair capacity, frozen risk, paired bootstrap, scenario checks, bilingual historical replay')
