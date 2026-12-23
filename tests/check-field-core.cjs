// Independent checks of external ITT comparisons, SRM and financial ledgers.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const F=require('../web/field-core.js')
const near=(a,b,t=1e-12)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<t,a+' vs '+b)
const arm=(id,n,events,weight=1,extra={})=>({id,n,events,weight,missing:0,...extra})
const input=(arms,opt={})=>({arms,control:'A',direction:'higher',randomized:true,...opt})
const run=(arms,opt)=>F.evaluate(input(arms,opt))
const cmp=(arms,opt)=>run(arms,opt).comparisons[0]
const lower={direction:'lower'}
const noMoney={revenue:null,cogs:null,cost:null,loss:null,fixed:null}
const zeroMoney={revenue:0,cogs:0,cost:0,loss:0,fixed:0}

// NHS appointment reminders, trial 1, two selected arms. Compare with archived
// binary results and the original v2.3 engine without invoking its assign().
const nhs=[arm('A',2566,284),arm('B',2445,206)]
const n=cmp(nhs,lower)
near(n.delta,.02642451947522023);near(n.ci[0],.009994875490770345);near(n.ci[1],.042839529317624345)
assert.equal(n.verdict,'positive')
const old=require('../web/trial-core.js').evaluate(nhs.flatMap(g=>Array.from({length:g.n},
 (_,i)=>({id:g.id+i,arm:g.id,raw:0,outcome:i<g.events?'late':'ontime'}))),{loss:0})
near(old.delta,n.delta);near(old.ci[0],n.ci[0]);near(old.ci[1],n.ci[1])
const reverse=cmp(nhs)
near(reverse.delta,-n.delta);near(reverse.ci[0],-n.ci[1]);near(reverse.ci[1],-n.ci[0])
assert.equal(reverse.verdict,'negative')
assert.equal(n.net,null)
assert.deepEqual(run(nhs).arms[0],{...nhs[0],...noMoney,rate:284/2566})
assert.equal(cmp([arm('A',3413,131),arm('B',3333,130)],lower).verdict,'uncertain')

// Geneva: incomplete statuses retained. Incompleteness of one treatment
// cannot silently remove a contrast from the multiplicity denominator.
const partial=[arm('A',1071,122,1,{...zeroMoney,missing:93}),arm('B',1052,82,1,{...zeroMoney,missing:57})]
const g=run(partial,lower),p=g.comparisons[0]
assert(g.arms.every(a=>a.rate===null))
assert.equal(p.verdict,'incomplete')
near(p.bounds[0],122/1071-139/1052);near(p.bounds[1],215/1071-82/1052)
for(const key of ['net','roi','ci','delta'])assert.equal(p[key],null)
assert.deepEqual(cmp([arm('A',36,null,1,{missing:36}),arm('B',36,0,1,{missing:36})]).bounds,[-1,1])
const partialMulti=run([...nhs,arm('C',2500,0,1,{missing:1})],lower)
assert.equal(partialMulti.comparisons[0].level,.975)
assert.equal(partialMulti.comparisons[1].verdict,'incomplete')
assert.equal(partialMulti.comparisons[0].verdict,'positive')

// Preserve unbalanced, explicitly weighted assignment. SRM reference values
// are from scipy.stats.chisquare with no continuity correction.
const kl=run([arm('A',16687,298,1),arm('B',33396,736,2)])
near(kl.srm.p,.9445817332069164)
assert.equal(kl.srm.status,'ok')
assert.equal(kl.comparisons[0].verdict,'positive')
const hs=run([arm('B',21307,267),arm('A',21306,122),arm('C',21387,189)])
near(hs.srm.p,.9036929575604196)
assert.equal(hs.n,64000)
assert.deepEqual(hs.comparisons.map(c=>c.id),['B','C'])
const men=hs.comparisons[0]
near(men.ci[0],.004757913673858643);near(men.ci[1],.008910880974977425)
near(men.delta,267/21307-122/21306);near(men.level,.975)
const plain=[arm('A',100,20),arm('B',100,33)]
assert.equal(cmp(plain).verdict,'positive')
assert.equal(cmp([...plain,arm('C',100,50)]).verdict,'uncertain')
for(const [i,ref] of [.8430219763697248,.925961078642316,.9448789442177197,.9462113469501126,
 .9377128422587522,.9196986029286058,.8898280019691175,.8444692469474273,.7798384118248171,
 .6936458648368751,.5871320993870601].entries()){
 const many=[arm('A',50,0),...Array.from({length:i+1},(_,j)=>arm('B'+j,52+2*j,52+2*j))]
 const r=run(many)
 near(r.srm.p,ref)
 for(const c of r.comparisons){
  near(c.level,1-.05/(i+1))
  near(c.ci[1],1)
  assert(c.ci[0]>0&&c.ci[0]<1)
 }
}
const alert=run([arm('A',64,0),arm('B',36,36)])
near(alert.srm.p,.005110260660855866)
assert.equal(alert.srm.status,'alert')
assert.equal(alert.comparisons[0].verdict,'descriptive')
assert.equal(run([arm('A',1e6,0),arm('B',10,2)]).srm.p,0)
const tiny=run([arm('A',50,0,1),arm('B',50,50,100)])
assert.equal(tiny.srm.status,'small')
assert.equal(tiny.srm.p,null)
assert.equal(tiny.comparisons[0].verdict,'descriptive')
const unknown=run(nhs.map(a=>({...a,weight:null})),lower)
assert.deepEqual(unknown.srm,{status:'unknown',expected:null,p:null})
assert.equal(unknown.comparisons[0].verdict,'descriptive')
assert.equal(cmp(nhs,{randomized:false}).verdict,'descriptive')
assert.equal(cmp([arm('A',29,0),arm('B',29,29)]).verdict,'descriptive')

// B vs A scales variable amounts to the actual B count. Fixed changes
// once. Explicit zero and an absent amount have different meanings.
const A=arm('A',100,10,1,{revenue:100,cogs:20,cost:5,loss:3,fixed:1})
const B=arm('B',200,40,2,{revenue:300,cogs:50,cost:14,loss:4,fixed:5})
const immutable=JSON.stringify([A,B]),ledger=cmp([A,B])
assert.equal(JSON.stringify([A,B]),immutable)
for(const [key,value] of Object.entries({revenue:.5,cogs:.05,cost:.02,loss:-.01,profit:.45,net:84,roi:10.5}))
 near(ledger[key],value)
for(const key of Object.keys(noMoney)){
 const item=cmp([A,{...B,[key]:null}])
 assert.equal(item.net,null);assert.equal(item.roi,null)
 assert.equal(item.profit===null,['cogs','revenue'].includes(key))
 if(key!=='fixed')assert.equal(item[key],null)
}
assert.equal(cmp([A,{...B,cost:10,fixed:0}]).roi,null)
const adverse=cmp([A,{...B,cost:200}])
near(adverse.net,-102);near(adverse.roi,-102/194)
const money=cmp([arm('A',3,null,1,{...zeroMoney,cost:.3}),arm('B',5,null,2,{...zeroMoney,cost:.5,revenue:.06})],{direction:'money'})
assert.equal(money.verdict,'money')
for(const field of ['roi','ci','bounds','delta'])assert.equal(money[field],null)
near(money.net,.06);near(money.cost,0)
const cms=cmp([arm('A',366,null,1,{revenue:366*4.46}),arm('B',362,null,1,{revenue:362*12.87})],{direction:'money'})
near(cms.revenue,8.41);assert.equal(cms.net,null)
const zero=cmp([arm('A',390,2,1,zeroMoney),arm('B',390,4,1,zeroMoney)])
assert.equal(zero.net,0);assert.equal(zero.roi,null)
const frac=cmp([arm('A',30,11,1,zeroMoney),arm('B',30,5,1,{...zeroMoney,revenue:1e-7,cost:1e-8})])
near(frac.net,9e-8);near(frac.roi,9)

// Reject partial plans and invalid numbers. No accidental coercion of blanks.
for(const x of [null,{},input([]),input([A]),input([A,B],{direction:'money'}),input([A,B],{control:'unknown'}),
 input([A,B],{direction:'win'}),input([A,B],{randomized:1}),input(Array(13).fill(A)),input([A,,B])])
 assert.throws(()=>F.evaluate(x))
for(const patch of [{n:0},{n:1.1},{n:'200'},{n:1e9},{n:NaN},{id:''},{id:'A'},{id:' B'},
 {id:'\nA'},{events:null},{events:1.2},{events:NaN},{events:201},{events:-1},{missing:-1},{missing:1.1},
 {missing:190},{weight:Infinity},{weight:0},{weight:null},{weight:'1'},{revenue:''},{cogs:-1},{cost:Infinity},
 {loss:NaN},{fixed:1e13}])assert.throws(()=>run([A,{...B,...patch}]))
const blank=run([arm('__proto__',13,2),arm('constructor',17,3)],{control:'__proto__'})
assert.equal(blank.comparisons[0].id,'constructor')
const context={input:input([A,B])}
const inBrowser=vm.runInNewContext(fs.readFileSync('web/field-core.js','utf8')+'\nFieldCore.evaluate(input)',context)
assert.deepEqual(JSON.parse(JSON.stringify(inBrowser)),run([A,B]))
console.log('PASS · external assignments, unequal weights, Bonferroni ITT, missingness and separate financials')
