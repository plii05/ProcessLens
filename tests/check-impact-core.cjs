// End-to-end CSV, privacy and statistical tests on synthetic paired batches.
// All tests run without network access, billing keys or UI dependencies.
const assert=require('node:assert/strict')
const C=require('../web/impact-core.js')
const near=(x,y,t=1e-9)=>assert(Number.isFinite(x)&&Math.abs(x-y)<=t,`${x} vs ${y}`)
const checked={independent:true,verified:true,hourly:30,fixed:20,marginPP:2}
const sample=C.parse(C.example()),saved=structuredClone(sample)
const r=C.evaluate(sample,checked)
assert.deepEqual(sample,saved)
assert.equal(r.synthetic,true)
assert.equal(r.n,12)
assert.equal(r.total,1200)
assert.equal(r.currency,'USD')
assert.equal(r.baseline.direct,18.192)
assert.equal(r.assisted.direct,13.17)
assert.equal(r.delta.minutes,189)
assert.equal(r.delta.api_cost,5.622)
assert.equal(r.delta.other_cost,-.6)
assert.equal(r.delta.direct,5.022)
assert.equal(r.delta.input_tokens,336000)
assert.equal(r.delta.output_tokens,81600)
assert.equal(r.delta.reviewed,509)
assert.equal(r.delta.reviewRate,509/1200)
assert.equal(r.delta.accuracy,3/1200)
assert.equal(r.quality,'pass')
assert.equal(r.ci.df,11)
near(r.ci.mean.minutes,15.75)
near(r.ci.mean.direct,.4185)
near(r.ci.mean.accuracy,.0025)
// The twelve accuracy gains repeat .01, -.01, 0, .01. Sum of squared
// deviations is .000825. The rounded-up critical value for df=11 is 2.201.
const radius=2.201*Math.sqrt(.000825/(12*11))
near(r.ci.accuracy[0],.0025-radius)
near(r.ci.accuracy[1],.0025+radius)
near(r.scenario.timeValue,94.5)
near(r.scenario.net,79.522)
assert.equal(C.evaluate(sample,{...checked,marginPP:0}).quality,'uncertain')
assert.equal(C.evaluate(sample,{...checked,verified:false}).quality,'descriptive')
assert.equal(C.evaluate(sample,{...checked,independent:false}).ci.direct,null)
assert.equal(C.evaluate(sample,{}).scenario.timeValue,null)
assert.equal(C.evaluate(sample,{hourly:0}).scenario.net,null)
assert.equal(C.evaluate(sample,{hourly:0,fixed:0}).scenario.net,r.delta.direct)
assert.equal(C.evaluate(sample,{hourly:0,fixed:50}).scenario.net,5.022-50)
assert(!JSON.stringify([sample,r]).includes('demo-01'))
// Reordering and relabeling the example do not turn it into measured data.
const transformed=C.example().trim().replaceAll('demo-','SECRET-').split('\r\n')
const shuffle=[transformed[0],...transformed.slice(1).reverse()].map(l=>
 l.split(',').reverse().map(k=>'"'+k+'"').join(',')).join('\n')
const imported=C.parse('\ufeff'+shuffle)
assert.equal(imported.synthetic,true)
assert.equal(C.evaluate(imported,checked).delta.direct,5.022)
assert(!JSON.stringify(imported).includes('SECRET'))
assert(C.parse(C.example().replace('1.25','1.28')).synthetic)
const rowA='pair_1,baseline,4,3,3,10.010,20,10,0.000021,0.1,USD'
const rowB='pair_1,assisted,4,2,2,11.012,16,8,0.000007,0.100010,USD'
const csv=(a=rowA,b=rowB,h=C.header)=>[h,a,b].join('\r\n')
const one=C.parse(csv())
const s=C.evaluate(one,checked)
assert.equal(s.synthetic,false)
assert.equal(s.delta.minutes,-1.002)
assert.equal(s.delta.direct,.000004)
assert.equal(s.delta.accuracy,-.25)
assert.equal(s.ci.accuracy,null)
assert.equal(s.quality,'descriptive')
assert(s.flags.includes('small'))
assert.equal(C.parse(csv().replaceAll('pair_1','"red, ""blue"""')).pairs.length,1)
assert.equal(C.parse(csv().replaceAll('USD','eur')).currency,'EUR')
// Missing metrics affect only the respective scope. Never sum a partial arm.
const partial=structuredClone(sample)
Object.assign(partial.pairs[0].baseline,{input_tokens:null,reviewed:null,minutes:null,other_cost:null,correct:null})
const p=C.evaluate(partial,checked)
assert.equal(p.quality,'missing')
for(const k of ['reviewed','correct','minutes','input_tokens','other_cost','direct','accuracy','reviewRate']){
 assert.equal(p.delta[k],null)
 assert.equal(p.baseline[k],null)
}
for(const k of ['accuracy','direct','minutes'])assert.equal(p.ci[k],null)
assert.equal(p.delta.api_cost,5.622)
assert.equal(p.scenario.net,null)
assert.equal(p.scenario.timeValue,null)
for(const v of ['reviewMissing','tokensMissing','qualityMissing','costMissing','minutesMissing'])assert(p.flags.includes(v))
const unknown=C.parse(csv().replace('0.000021',''))
assert.equal(C.evaluate(unknown,checked).delta.direct,null)
assert.equal(C.evaluate(unknown,checked).delta.other_cost,-.00001)
const equal=structuredClone(sample)
for(const e of equal.pairs)e.assisted.correct=e.baseline.correct
assert.equal(C.evaluate(equal,checked).ci.accuracy,null)
assert.equal(C.evaluate(equal,checked).quality,'descriptive')
const failure=structuredClone(sample)
for(const e of failure.pairs)e.assisted.correct-=8
assert.equal(C.evaluate(failure,checked).quality,'fail')
const tiny=structuredClone(sample)
tiny.pairs=tiny.pairs.slice(0,9)
assert.equal(C.evaluate(tiny,checked).quality,'descriptive')
// Different batch sizes give different arm-wide and batch-average effects.
const moreA='pair_2,baseline,100,80,50,8.500,10,10,.1,0.1,USD'.replace('10,.1','10,0.1')
const moreB='pair_2,assisted,100,20,75,7,10,10,0,0.1,USD'
const mixed=C.evaluate(C.parse(csv()+'\n'+moreA+'\n'+moreB),checked)
assert.equal(mixed.n,2)
assert.equal(mixed.total,104)
assert(mixed.flags.includes('unequalBatchSizes'))
assert.equal(mixed.ci.mean.accuracy,0)
assert.equal(mixed.delta.accuracy,24/104)
assert.deepEqual(mixed.ci.accuracy,[-1,1])
near(mixed.ci.mean.minutes,.249)
near(mixed.ci.minutes[0],.249-12.707*1.251)
near(mixed.ci.minutes[1],.249+12.707*1.251)
// Reject malformed inputs, incomplete pairs and invalid options in both locales.
for(const bad of [
 null,'',C.header,csv().replace('assisted','baseline'),csv().replace('assisted','A'),
 csv().replace('0.1,USD','0.1,EUR'),csv().replace('0.1,USD','0.1,'),
 csv().replace('0.000021','0.0000001'),csv().replace('10.010','10.0001'),
 csv().replace('10.010','-10'),csv().replace('10.010','1e3'),
 csv().replace('4,3,3','4,5,4'),csv().replace('4,3,3','4,2,5'),
 csv().replace('4,3,3','0,0,0'),csv().replace('4,3,3','3,2,3'),
 csv().replace('4,3,3','4,1.0,3'),csv().replace('4,3,3','4,3,1000000001'),
 csv().replace('pair_1','pair_2'),csv().replaceAll('pair_1',''),csv().replaceAll('pair_1','=2+2'),
 csv().replace('pair_1','"pair_1"oops'),csv().replace('pair_1','"pair_1'),
 csv().replaceAll('pair_1','"a\nb"'),csv().replace('pair_1','a"b'),csv().replace('pair_1','\x00'),
 csv().replace('total','arm'),csv().replace('total','unknown'),csv().replace('other_cost',''),
 csv().replace('currency','currency,metadata'),csv().replace('pair_1','pair_1,x'),
 csv().replace('pair_1','x'.repeat(1025)),csv(rowA,''),'x'.repeat(C.limits.bytes+1)
]){
 assert.throws(()=>C.parse(bad,true),e=>!/[一-鿿]/.test(e.message))
 assert.throws(()=>C.parse(bad),/[一-鿿]/)
}
for(const bad of [null,[],{hourly:'30'},{hourly:NaN},{fixed:Infinity},{fixed:-1},{fixed:.00000001},
 {independent:'false'},{verified:1},{unknown:true},{marginPP:-1},{marginPP:100.1},{marginPP:1.0001}])
 assert.throws(()=>C.evaluate(sample,bad,true))
for(const mutate of [x=>delete x.synthetic,x=>x.currency='EUR-US',x=>x.pairs=[],
 x=>x.pairs[1].baseline.correct=101,x=>x.pairs[0].assisted.total++,
 x=>x.pairs[0].baseline.id='PRIVATE',x=>x.pairs[0].baseline.minutes=Infinity,
 x=>x.pairs.forEach(y=>y.baseline.api_cost=1e9)]){
 const x=structuredClone(sample)
 mutate(x)
 assert.throws(()=>C.evaluate(x))
}
console.log('PASS · paired batch ingestion, exact billed costs, quality floor, paired intervals, missingness and privacy')
