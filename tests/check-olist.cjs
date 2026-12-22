const fs=require('fs'),vm=require('vm'),assert=require('assert/strict')
const D=vm.runInNewContext(['olist-data','delivery'].map(p=>fs.readFileSync('web/'+p+'.js','utf8')).join('\n;')+'\nDelivery',{atob})
const plan=D.replay([14,10,10,60,200,20])
assert.deepEqual([plan.alerts,plan.hits,plan.misses,plan.wrong],[1260,429,3503,831])
assert.equal(plan.net,4560)
assert.equal(D.replay([14,0,10,60,200,20]).blockedLate,429+plan.blockedLate)
assert.equal(D.replay([10,10,10,60,200,20]).hits,423)
assert.equal(D.replay([0,10000,10,60,200,20]).alerts,52999)
assert.equal(D.replay([100,10,10,60,200,20]).alerts,0)
assert.throws(()=>D.vector([2,3,1,45,1,4,'RS','ZZ']))
for(const row of [[3,48,1,129,25,4,'RJ','SP'],[15,12,2,420,19,2,'SP','SP+MG']]){
 const r=D.explain(D.vector(row))
 assert.ok(Math.abs(1/(1+Math.exp(-r.margin))-r.risk)<1e-9)
 console.log('risk',r.risk)
}
if(process.argv[2]){
 const a=new Float32Array(Uint8Array.from(fs.readFileSync(process.argv[2])).buffer)
 let max=0,delta=0,checked=0,flips=0
 assert.equal(a.length,52999*138)
 for(let i=0;i<a.length;i+=138){
  const x=a.subarray(i,i+68),p=D.predict(x)
  max=Math.max(max,Math.abs(p-a[i+68]))
  if((p>=.14)!==(a[i+68]>=.14))flips++
  if((i/138)%53===0){
   const r=D.explain(x)
   ;[...r.phi,r.expected].forEach((v,j)=>delta=Math.max(delta,Math.abs(v-a[i+69+j])))
   checked++
  }
 }
 console.log({max,delta,checked,flips})
 assert.ok(max<5e-6&&delta<1e-5&&!flips)
}
