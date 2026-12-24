const assert=require('node:assert/strict'),vm=require('node:vm')
const offline=require('../scripts/build-abc.cjs')()
assert.ok(!offline.includes('/* CODE */')&&!offline.includes(' src='))
const ctx={document:{hidden:false,getElementById(){},querySelector(){return this}},performance:{now:()=>clock},confirm:()=>true}
let clock=0
const A=vm.runInNewContext(offline.split('<script>')[1].split('</script>')[0]+';ImpactABC',ctx)
const token=()=>+ctx.document.innerHTML.match(/ImpactABC.choose\((\d+)/)[1]
for(let trial=0;trial<20;trial++){
 A.restore();A.start()
 const stale=token()
 clock+=700;A.pause();A.next();A.choose(stale,0,true)
 assert.equal(A.report().completed,0)
 for(let j=0;j<24;j++){
  if(j)A.next()
  const id=token()
  const arm=ctx.document.innerHTML.match(/<h2>([ABC])/)[1]
  clock+=({A:5000,B:6000,C:3000})[arm]
  assert.equal(A.report().observations.length,0)
  if(j<18)A.choose(id,0,true)
  else{
   A.submit(id);assert.equal(A.report().completed,j)
   for(let i=0;i<4;i++)A.choose(id,i,false)
   A.submit(id)
  }
  A.submit(id)
  assert.equal(A.report().completed,j+1)
 }
 const r=A.report()
 assert.equal(r.status,'complete')
 assert.equal(r.interruptions,1)
 assert.equal(r.discardedMs,700)
 assert.equal(r.single[2].reduction,.4)
 assert.equal(r.batch[0].msPerCase,1250)
 assert.equal(r.single[0].falseArchive,3)
 assert.equal(r.batch[2].unnecessaryReview,4)
 const seen=new Set()
 for(const arm of ['A','B','C']){
  const cases=r.observations.filter(x=>x.arm===arm).flatMap(x=>x.items)
  assert.equal(cases.length,14)
  for(const x of cases){
   assert.equal(A.inspect(x.events).recommend,x.expected)
   assert.equal(x.features===null,arm==='A')
   seen.add(x.events[0][1])
  }
 }
 assert.equal(seen.size,42)
 assert.doesNotMatch(ctx.document.innerHTML,/NaN|undefined|Infinity/)
}
console.log('PASS · ABC counterbalancing, fixed clock, interruption, eligibility, overrides, batch guard and offline packaging')
