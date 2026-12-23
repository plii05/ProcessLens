const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const el={value:'',close(){},showModal(){}}
const totals=JSON.parse(fs.readFileSync('results/industries.json'))
const audit=JSON.parse(fs.readFileSync('results/industry-sensitivity.json'))
vm.runInNewContext(code+String.raw`
let saved
save=(name,body)=>saved={name,body}
restoreDemo();english=true;go(20)
const I=Industries,B=IndustryBatch,E=IndustryEngine
for(let i=0;i<3;i++){
 I.select(i);I.show(0)
 const m=I.model()
 for(const [k,v] of Object.entries(totals[m.id]))assert.equal(JSON.stringify(m[k]),JSON.stringify(v))
 assert.ok(m.intervals.rawAuc95[0]<m.test.raw.auc&&m.intervals.rawAuc95[1]>m.test.raw.auc)
 assert.equal(m.selected,Object.keys(m.validation).sort((a,b)=>m.validation[a].brier-m.validation[b].brier)[0])
 assert.equal(I.settings().method,'raw')
 const original=I.decision()
 if(i===0){
  assert.equal(original.best.threshold,45)
  assert.equal(original.later.alerts-original.candidate.alerts,389)
  assert.equal(original.candidate.hits-original.later.hits,150)
 }
 if(i===1){
  assert.equal(original.best,null)
  assert.equal(original.later.hits,0)
 }
 if(!i){
  assert.equal(JSON.stringify(audit.including_missing_closure),JSON.stringify(risk_audit.including_missing_closure))
  assert.equal(audit.closed_only.n,m.counts[3][0])
  assert.ok(Math.abs(audit.closed_only.auc-m.test.raw.auc)<1e-10)
  assert.equal(audit.including_missing_closure.n,audit.closed_only.n+audit.counts.included_missing_closed_dt)
 }
 for(const [j,c] of [[2,m.validationReplay],[3,m]]){
  const all=E.replay(c,{...I.settings(),threshold:0,cap:100000})
  assert.equal(all.alerts,m.counts[j][0]);assert.equal(all.hits,m.counts[j][1])
 }
 const r=I.example()
 assert.throws(()=>I.score({...r,due:'2024-02-30'}))
 assert.throws(()=>I.score({...r,due:'2001-01-01'+(!i?'T12:00:00':'')}))
 if(i===2){
  assert.throws(()=>I.score({...r,items:0}))
  assert.throws(()=>I.score({...r,price:Infinity}))
  assert.throws(()=>I.score({...r,origin:'SP+RJ'}))
 }
 for(const method of ['raw','platt','isotonic']){
  I.set({value:method},'method')
  const e=I.score(r,true)
  assert.ok(Math.abs(e.raw-1/(1+Math.exp(-e.margin)))<1e-7)
  assert.equal(e.risk,E.calibrate(m,e.raw,method))
 }
 B.template()
 const rows=B.parse(saved.body);assert.equal(rows.length,2)
 I.inspect({...rows[0].row,id:'PRIVATE-CASE'})
 assert.ok(I.view().includes('PRIVATE-CASE'))
 assert.ok(!JSON.stringify(picture()).includes('PRIVATE-CASE'))
 report()
 assert.ok(!saved.body.includes('PRIVATE-CASE'))
 assert.equal(JSON.parse(saved.body).explanation.risk,I.score(rows[0].row).risk)
 I.toggle()
 for(const lang of [false,true]){
  english=lang
  for(const view of [0,1,2,3]){
   I.show(view)
   const html=I.view()
   assert.ok(!/undefined|NaN|Infinity/.test(html))
   if(lang)assert.ok(!/[一-鿿]/.test(html))
  }
 }
 const {best,later,candidate}=I.decision()
 assert.equal(later.hits+later.misses,m.counts[3][1])
 assert.equal(candidate.hits+candidate.misses,m.counts[3][1])
 for(let t=0;t<=100;t+=5)assert.ok(E.replay(m.validationReplay,{...I.settings(),threshold:t}).net<=(best?.net??0))
 I.csv();assert.ok(saved.body.includes('validationNet'))
 I.set({value:'0'},'cap')
 const snap=structuredClone(picture())
 I.resetPlan();applyPicture(snap)
 assert.equal(I.settings().cap,0);assert.equal(I.settings().method,'isotonic')
 assert.equal(I.decision().best,null)
 assert.equal(I.decision().later.alerts,0)
 I.show(0);assert.ok(!I.view().includes('PRIVATE-CASE'))
}
I.restore({plans:[{method:'fake',cap:-1,threshold:101}],index:8,tab:40})
assert.equal(I.settings().cap,50);assert.equal(I.settings().threshold,25)
csvOut('numbers.csv',[[-10,'-1+2']])
assert.ok(saved.body.includes('"-10"')&&saved.body.includes("'-1+2"))
console.log('PASS · all industries, calibration choice, exported policies, SHAP and snapshot privacy')
`,{el,Math,assert,console,atob,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}},totals,audit})
