// Reconcile the public experiment, then audit allocation and paired uncertainty.
const assert=require('node:assert/strict')
const T=require('../web/targeting-core.js')
const data=require('../web/targeting-data.js')
const original=require('../web/field-data.js').find(s=>s.id==='retail').design.arms
const close=(x,y,tolerance=1e-7)=>assert(Number.isFinite(x)&&Math.abs(x-y)<tolerance,`${x} differs from ${y}`)
const total=(a,f)=>a.reduce((s,x)=>s+f(x),0)
const plans=r=>r.policies.map(p=>p.allocations)
const chosen=p=>p.allocations.filter(x=>x.units>0).map(x=>[x.id,x.send,x.units])
const run=settings=>T.evaluate(data,settings)
const cells=Object.values(data.groups)
assert.equal(cells.length,6)
for(const g of cells){
 assert.equal(g.train.length,3)
 assert.equal(g.test.length,3)
 for(const [n,e,cents,sq] of g.test){
  assert(n>1&&e>=0&&e<=n)
  assert(Number.isSafeInteger(cents)&&Number.isSafeInteger(sq)&&sq*n>=cents*cents)
 }
}
for(const [j,arm] of original.entries()){
 assert.equal(total(cells,g=>g.train[j][0]+g.test[j][0]),arm.n)
 assert.equal(total(cells,g=>g.train[j][1]+g.test[j][1]),arm.events)
}

// Independent Python replay of the locked 25% holdout comparison.
const base=run()
assert.deepEqual(base.settings,{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'})
assert.deepEqual([base.training,base.n,base.slots,base.common,base.spend,base.reference],
 [32000,32000,8000,1,400,true])
assert.deepEqual(base.policies.map(p=>p.id),['lift','propensity','random'])
const [lift,propensity,random]=base.policies
assert.deepEqual(chosen(lift),[['11R',1,2248],['01L',1,5752]])
assert.deepEqual(chosen(propensity),[['11R',1,2248],['10R',1,5752]])
for(const g of random.allocations)close(g.units,g.size/4)
for(const [p,b,s] of [[lift,90.42532348,8569.65918130],[propensity,71.38650224,8413.33685156],
 [random,47.27291605,6039.14970310]]){
 close(p.buyers.value,b)
 close(p.sales.value,s)
 close(p.net.value,s*.30-400)
 close(p.roi,p.net.value/400)
 close(p.breakEven,s*.30/8000)
}
const diff=base.comparisons.find(c=>c.against==='random')
close(diff.buyers.value,43.15240743)
close(diff.buyers.low,8.49167266)
close(diff.buyers.high,77.81314221)
close(diff.sales.value,2530.51,.005)
close(diff.sales.low,-3030.27,.005)
close(diff.sales.high,8091.29,.005)

// Changing all held-out outcomes must change evaluation without changing ranking or offers.
const erased=structuredClone(data)
for(const g of Object.values(erased.groups))for(const a of g.test)a.fill(0,1)
const empty=T.evaluate(erased)
assert.deepEqual(plans(empty),plans(base))
for(const p of empty.policies){
 assert.equal(p.buyers.value,0)
 assert.equal(p.sales.value,0)
 assert.equal(p.net.value,-400)
}
assert.deepEqual(run(),base)

// Check all capacity limits, including no campaign and identical full-coverage plans.
for(const offer of ['learned','B','C'])for(let coverage=0;coverage<=100;coverage++){
 const r=run({offer,coverage,fixed:200})
 assert.equal(r.reference,offer==='learned'&&coverage===25)
 assert.equal(r.slots,coverage*320)
 for(const p of r.policies){
  close(total(p.allocations,g=>g.units),r.slots)
  assert.equal(new Set(p.allocations.map(g=>g.id)).size,cells.length)
  for(const g of p.allocations){
   assert(g.units>=0&&g.units<=g.size)
   if(offer!=='learned')assert.equal(g.send,offer==='B'?1:2)
   if(p.id!=='random')assert(Number.isInteger(g.units))
   else close(g.units,g.size*coverage/100)
  }
  if(!coverage)assert.deepEqual([r.spend,p.net.value,p.roi,p.breakEven],[0,0,null,null])
 }
 if(coverage===0||coverage===100&&offer!=='learned'){
  for(const c of r.comparisons)for(const key of ['buyers','sales'])
   assert.deepEqual(c[key],{value:0,low:0,high:0})
 }
}

// Financial assumptions do not change the policy, test outcomes or paired contrasts.
const costly=run({margin:10,cost:1,fixed:400})
assert.deepEqual(plans(costly),plans(base))
assert.deepEqual(costly.comparisons,base.comparisons)
assert.equal(costly.spend,8400)
for(const [j,p] of costly.policies.entries()){
 assert.deepEqual(p.buyers,base.policies[j].buyers)
 assert.deepEqual(p.sales,base.policies[j].sales)
 for(const k of ['value','low','high'])close(p.net[k],.1*p.sales[k]-8400)
 close(p.breakEven,(.1*p.sales.value-400)/8000)
 assert(p.net.value<0)
}
for(const p of run({cost:0,fixed:0}).policies)assert.equal(p.roi,null)
for(const [key,values] of Object.entries({
 coverage:[-1,1.5,101,'25',NaN],margin:[-1,101,null],cost:[-.01,1001,Infinity],
 fixed:[-1,10000001,NaN],offer:['A','',null,'random']
}))for(const value of values)assert.throws(()=>run({[key]:value}))
assert.doesNotThrow(()=>run({coverage:100,margin:100,cost:1000,fixed:10000000,offer:'C'}))

// Hand calculation. Each buyer spends $2.50. Overall B wins in training,
// yet C wins in Y. At 50% capacity lift selects all Y and propensity all X.
const test=counts=>counts.map(e=>[10,e,250*e,62500*e])
const toy={groups:{
 X:{train:[[1000,700],[1000,900],[1000,100]],test:test([2,5,1])},
 Y:{train:[[1000,100],[1000,300],[1000,800]],test:test([1,2,6])}
}}
const half=T.evaluate(toy,{coverage:50})
assert.equal(half.common,1)
assert.deepEqual(chosen(half.policies[0]),[['Y',2,30]])
assert.deepEqual(chosen(half.policies[1]),[['X',1,30]])
for(const [i,v] of [15,9,6].entries()){
 close(half.policies[i].buyers.value,v)
 close(half.policies[i].sales.value,2.5*v)
}
// Lift minus random weights are (+15,-15,0) for X and (-15,-15,+30) for Y.
// The shared controls enter with the weight difference before squaring.
function paired(r,delta,variance){
 const c=r.comparisons.find(x=>x.against==='random')
 for(const [k,scale] of [['buyers',1],['sales',2.5]]){
  const width=1.959963984540054*Math.sqrt(variance)
  close(c[k].value,scale*delta)
  close(c[k].low,scale*(delta-width))
  close(c[k].high,scale*(delta+width))
 }
}
paired(half,9,40.5)
// At full coverage X and both controls cancel. Only Y's C minus B remains.
paired(T.evaluate(toy,{coverage:100}),12,40)
console.log('PASS · retail counts, held-out policy replay, no outcome leakage, capacity, paired variance and costs')
