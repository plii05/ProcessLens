// Validate the same allowlist in CommonJS, a browser-free Worker and the UI.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const A=require('../web/team-assets.js'),data=require('../web/field-data.js')
const src=name=>fs.readFileSync('web/'+name+'.js','utf8')
const only=['field-data','field-core','targeting-core','team-assets']
const worker=vm.runInNewContext(only.map(n=>src(n).split('if(typeof module')[0]).join('\n;\n')+'\n;TeamAssets')
const untrusted=fn=>{
 for(const t of [A,worker])assert.throws(()=>t.validate(fn()),/INVALID/)
}
const clean=p=>{
 for(const t of [A,worker]){
  const result=t.validate(p)
  assert.notEqual(result,p)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),p)
  assert.ok(Buffer.byteLength(JSON.stringify(result))<=8192)
 }
}
const bad=(p,mutate)=>untrusted(()=>{const q=structuredClone(p);mutate(q);return q})
const base={kind:'targeting',settings:{coverage:25,cost:0.05,margin:30,fixed:0,offer:'learned'}}
clean(base)
for(const x of [null,undefined,{},[],1,'field',{kind:'__proto__'},JSON.parse('{"kind":"trial","__proto__":1}')])untrusted(()=>x)
for(const x of [NaN,Infinity,101,-1,null,true,'25',25.1])bad(base,p=>p.settings.coverage=x)
for(const mutate of [p=>delete p.settings.fixed,p=>p.settings.cost=0.0001,p=>p.settings.fixed=-1,
 p=>p.settings.margin=100.1,p=>p.settings.offer='x',p=>p.settings.customer='ABC',p=>p.rows=[]])bad(base,mutate)
for(const study of data){
 const published={kind:'field',source:'published',study:study.id,design:study.design}
 if(study.evidenceOnly){untrusted(()=>published);continue}
 clean(published)
 for(const mutate of [q=>q.design.arms[0].n++,q=>q.study='other',q=>q.design.arms[0].id='UID',
  q=>q.design.arms[0].pii='abc',q=>q.source='self',q=>q.design.currency='ABC',q=>q.design.meta={},
  q=>q.design.arms[0].cost=100,q=>q.design.arms[0].weight=.5])bad(published,mutate)
}
const local={kind:'field',source:'self',study:null,design:data[0].design}
clean(local)
for(const mutate of [p=>p.design.arms[0].n=0,p=>p.design.arms[0].events=-2,p=>p.design.arms[1].missing=99999999,
 p=>delete p.design.arms[0].fixed,p=>p.design.direction='money',p=>p.design.arms[0].weight=null,
 p=>p.design.arms[0].revenue=1.234,p=>p.design.arms[0].loss=NaN,p=>p.design.arms[0].cost=Infinity,
 p=>p.design.arms[0].id='customer-id',p=>p.design.arms[0].events=null,p=>p.design.currency='',
 p=>p.design.currency='<svg>',p=>p.design.control='X',p=>p.design.randomized='true',p=>p.source='synthetic',
 p=>p.design.arms.push({},{}),p=>p.design.arms[0].rows=Array(10000).fill(5)])bad(local,mutate)
const context=vm.createContext({structuredClone,assert,clean,bad})
for(const n of [...only,'study-ui','trial-core','trial-demo','field-import','targeting-data'])vm.runInContext(src(n),context)
vm.runInContext(`
 let english=false
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const table=(h,rows)=>'<table>'+h+' '+rows.map(x=>x.join(' ')).join(' ')+'</table>'
 let field={index:0},batch=null,settings={...TargetingCore.defaults}
 const FieldDesk={snapshot:()=>field},TrialDesk={selected:()=>batch},DecisionDesk={snapshot:()=>({options:settings})}
 const T=TeamAssets
 const deep=v=>JSON.parse(JSON.stringify(v))
 function check(){
  const candidates=T.candidates()
  for(const {label,payload} of candidates){
   assert.equal(typeof label,'string')
   const html=T.inspect(payload)
   assert.ok(html.includes('<table>'))
   assert.doesNotMatch(html,/undefined|NaN|Infinity|<svg>|PRIVATE/)
   assert.doesNotMatch(JSON.stringify(payload),/PRIVATE|SIM-|"seed"|"action"|"rows"|"raw"|"created"/)
   if(english)assert.doesNotMatch(label+html,/[一-鿿]/)
   assert.doesNotMatch(T.diff(payload,deep(payload)),/<table>/)
   clean(structuredClone(payload))
  }
  return candidates.map(c=>c.payload)
 }
 for(const en of [false,true]){
  english=en
  batch=null
  settings={...TargetingCore.defaults}
  for(let i=0;i<FieldData.length;i++){field={index:i};if(FieldData[i].evidenceOnly)assert(!check().some(c=>c.study===FieldData[i].id));else assert.equal(check()[0].study,FieldData[i].id)}
  const before=check()[1]
  settings.coverage=35
  assert.match(T.diff(before,check()[1]),/35%/)
  field={index:-1,local:FieldImport.parse(FieldImport.example('rows'))}
  const template=check()[0]
  assert.equal(template.source,'synthetic')
  bad(template,p=>p.source='self')
  bad(template,p=>p.design.arms[0].n++)
  const d=field.local
  d.arms[1].id='PRIVATE';d.control='PRIVATE';d.arms[1].events++
  const custom=check()[0]
  assert.equal(custom.source,'self')
  assert.equal(custom.design.control,'B')
  assert.match(T.diff(template,custom),/97/)
  field.index=1
  assert.equal(check().length,3)
  batch=TrialDemo.make()
  batch.trial.id=batch.trial.action='PRIVATE'
  const complete=check().at(-1)
  assert.equal(complete.source,'synthetic')
  assert.match(T.inspect(complete),/14,394/)
  let count=0
  for(const r of batch.rows)if(r.arm==='B'&&count++<100){r.outcome=null;r.damage=null}
  const masked=check().at(-1)
  assert.doesNotMatch(T.inspect(masked),/14,394/)
  assert.match(T.diff(complete,masked),/100/)
  bad(complete,p=>p.source='self')
  bad(masked,p=>p.arms[1].missing--)
  batch.demo=false
  batch.rows[0].cost+=1
  const trial=check().at(-1)
  assert.equal(trial.source,'self')
  for(const fn of [p=>p.arms[0].received=999,p=>p.arms[0].n=0,p=>p.arms[0].late=999,
   p=>p.arms[1].damageN=500,p=>p.arms[1].damage=Infinity,p=>p.arms[0].cost=null,p=>p.model='private',
   p=>p.fixed=NaN,p=>p.loss=-1,p=>p.mde=p.baseline,p=>p.source='synthetic',p=>p.arms[0].id='UID',
   p=>p.arms[0].receivedN=-1,p=>p.arms[0].costN=0,p=>p.planned=0,p=>p.action='private'])bad(trial,fn)
  batch.rows.forEach(r=>{r.outcome=null;r.damage=null})
  assert.ok(!check().some(p=>p.kind==='trial'))
 }
`,context)
console.log('PASS · cross-runtime allowlist, published and synthetic fixtures, private labels, trial masking, bilingual diffs')
