// Browser controller integration in production order, isolated from network and storage.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const els=new Map(),document={querySelector(k){
 if(!els.has(k))els.set(k,{value:'',innerHTML:'',textContent:'',close(){},showModal(){}})
 return els.get(k)
}}
const test=String.raw`
;(async()=>{
 await boot()
 confirmUI=()=>true
 const initial=TrialDesk.selected()
 assert(initial.financeDemo&&initial.demo)
 let json
 save=(name,body)=>{json=JSON.parse(body)}
 const dump=()=>{TrialDesk.report();return json.valueAnalysis}
 const v=dump()
 assert.equal(v.adjusted.totalNet,9247)
 assert.equal(v.adjusted.repayment,3000)
 assert.equal(v.adjusted.contribution,2300)
 assert.equal(v.base.totalNet,6947)
 assert.equal(v.decision,'monitor')
 assert.equal(v.reason,'demo')
 assert.equal(v.adjusted.volume,500)
 assert.equal(v.finance.basis,undefined)
 assert.equal(v.state,'matched')
 assert(!JSON.stringify(picture()).includes('SIM-TRIAL'))
 for(english of [false,true]){
  render()
  const html=$('article').innerHTML
  assert(html.includes('9,247')&&html.includes('vdScenario')&&html.includes('B_statement'))
  assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object Object\]/)
  if(english)assert.doesNotMatch(html,/[一-鿿]/)
 }
 ValueDesk.adjust({elements:{valuePct:{value:0},costPct:{value:100}}})
 assert.match($('#vdResult').innerHTML,/-4,074/)
 assert.equal(dump().adjusted.totalNet,9247)
 const form=$('#vdForm'),x=form.elements={settled:{checked:true}}
 form.dataset={basis:ValueCore.evidenceKey(initial)}
 for(const a of ['A','B'])for(const k of ValueCore.fields)x[a+'_'+k]={value:String(v.finance[a][k])}
 x.B_refund.value='1200'
 ValueDesk.changed(form,x.B_refund)
 assert.equal(x.settled.checked,false)
 assert.match($('#vdGapB').textContent,/-300/)
 x.settled.checked=true
 ValueDesk.submit(form)
 assert.match($('#vdError').textContent,/balance/)
 assert.equal(dump().adjusted.totalNet,9247)
 x.settled.checked=false
 ValueDesk.submit(form)
 assert.equal(dump().state,'mismatch')
 assert.equal(dump().adjusted,null)
 x.B_statement.value='44700'
 x.settled.checked=true
 ValueDesk.submit(form)
 assert.equal(dump().adjusted.totalNet,8947)
 x.A_repayment.value='1.999'
 ValueDesk.submit(form)
 assert.match($('#vdError').textContent,/decimal/)
 x.A_repayment.value=''
 x.settled.checked=false
 ValueDesk.submit(form)
 assert.equal(dump().state,'incomplete')
 ValueDesk.zeros(form)
 ValueDesk.submit(form)
 assert.equal(dump().state,'pending')
 x.settled.checked=true
 ValueDesk.submit(form)
 assert.equal(dump().adjusted.totalNet,8947)
 initial.trial.execution.actualFixed++
 assert.equal(dump().state,'stale')
 ValueDesk.submit(form)
 assert.equal(dump().state,'stale')
 ValueDesk.clear()
 assert.equal(dump().state,'none')
 assert.equal(dump().decision,'reconcile')
 assert.equal(dump().adjusted,null)
 assert.equal(dump().base.totalNet,6946)
 console.log('PASS · bilingual settlement, checks, drafts, stale data, cash separation, scenario and aggregate export')
})()
`
vm.runInNewContext(source+test,{document,window:{scrollTo(){},addEventListener(){}},location:{hash:'#benefits',protocol:'file:'},
 assert,atob,structuredClone,console,clearTimeout,setTimeout,performance,crypto:require('node:crypto').webcrypto})
 .catch(e=>{console.error(e.stack.slice(0,1300));process.exitCode=1})
