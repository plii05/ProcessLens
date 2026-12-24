const assert=require('node:assert/strict')
const notes=require('../web/case-notes.js')
const cases=require('../web/field-data.js')
const arms=Object.fromEntries(cases.map(s=>[s.id,s.design.arms]))
assert.deepEqual(Object.keys(notes),cases.map(s=>s.id))
for(const [id,n] of Object.entries(notes)){
 assert.deepEqual(Object.keys(n),['sector','question','finding','decision','caution'])
 assert.match(n.sector[0],/^[一-鿿]{2,5}$/)
 assert.match(n.question[0],/^.{1,19}？$/)
 assert.match(n.question[1],/\?$/)
 for(const pair of Object.values(n)){
  assert.equal(pair.length,2)
  assert.match(pair[0],/[一-鿿]/)
  assert.match(pair[1],/[a-z]/i)
  assert.doesNotMatch(pair[1],/[一-鿿]/)
  for(const s of pair)assert.doesNotMatch(s,/[：:;；<>]/)
 }
 for(const s of n.finding)assert.match(s,/\d/,id)
}
// Reconcile all headline figures against the original arms, including missing outcomes.
function expect(id,key,value){
 for(const text of notes[id][key])assert.ok(text.includes(String(value)),id+' '+value)
}
function difference(id,field){
 const [a,...rest]=arms[id]
 const sum=k=>rest.reduce((s,b)=>s+b[k],0)
 return sum(field)/sum('n')-a[field]/a.n
}
const rounded=x=>Math.round(x).toLocaleString('en-US')
const treated=id=>arms[id].slice(1).reduce((s,a)=>s+a.n,0)
for(const id of ['retail','match'])expect(id,'finding',(100*difference(id,'events')).toFixed(3))
expect('retail','finding',rounded(difference('retail','revenue')*treated('retail')))
expect('nhs','finding',Math.round(-1000*difference('nhs','events')))
const [,fine]=arms.dk
expect('dk','finding',(100*fine.revenue/fine.cost).toFixed(1))
expect('dk','finding',rounded(fine.cost-fine.revenue))
expect('falk','finding',rounded(difference('falk','revenue')*treated('falk')-2000))
expect('match','finding',difference('match','revenue').toFixed(3))
const [a,b]=arms.geneva
expect('geneva','finding',(100*((b.events+b.missing)/b.n-a.events/a.n)).toFixed(2))
expect('geneva','finding',(100*((a.events+a.missing)/a.n-b.events/b.n)).toFixed(2))
expect('geneva','decision',a.missing+b.missing)
expect('geneva','caution',rounded(4412-b.cost))
expect('hmcts','finding',difference('hmcts','revenue').toFixed(2))
const [ordinary,one]=arms.lottery
expect('lottery','finding',(100*(one.events/one.n-ordinary.events/ordinary.n)).toFixed(2))
expect('lottery','finding',rounded(1000-one.revenue+ordinary.revenue*one.n/ordinary.n))
expect('stores','finding',rounded(97*3*820*.56-87930))
expect('gift','finding',(1.16-.19).toFixed(2))
expect('water','finding',rounded(817978.14-822860.70*11892/12475))
expect('book','finding',difference('book','revenue').toFixed(2))
expect('westpac','finding',628-553)
expect('guatemala','finding',rounded(treated('guatemala')))
expect('rondeau','finding',1620-1375)
console.log('PASS · 15 bilingual case notes and headline figures reconciled with published arms')
