// Run the complete UI controllers in shipped script order. No real trial, API,
// external dispatch or browser storage is used.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const elements=new Map()
const document={querySelector(key){
 if(!elements.has(key))elements.set(key,{value:'',open:false,close(){this.open=false},showModal(){this.open=true},click(){this.clicked=true}})
 return elements.get(key)
}}
const body=String.raw`
;(async()=>{
 const D=DecisionDesk
 restoreDemo()
 let output
 save=(name,body)=>{output={name,body}}
 const html=()=>$('article').innerHTML
 const result=()=>$('#tgResult').innerHTML
 const dump=()=>{output=null;D.report();return JSON.parse(output.body)}
 const checked=()=>{
  assert.equal(page,25)
  assert.doesNotMatch(html(),/NaN|undefined|Infinity/)
  if(english)assert.doesNotMatch(html(),/[一-鿿]/)
 }
 const set=(settings={})=>D.update({elements:Object.fromEntries(Object.entries({...TargetingCore.defaults,...settings}).map(([k,v])=>[k,{value:String(v)}]))})
 for(const en of [false,true]){
  english=en
  D.route('#decisions');checked()
  assert.equal(dump().cases.length,15)
  assert.equal((html().match(/class="dcCard"/g)||[]).length,15)
  D.filter(2);checked()
  const ids=dump().cases.map(c=>c.id)
  assert.deepEqual(ids,['nhs','dk','geneva'])
  report();assert.match(output.name,/cases.md$/)
  assert.ok(output.body.includes(FieldData[1].url)&&!output.body.includes(FieldData[0].url))
  D.demo();checked()
  assert.match(html(),/\+43\.2/)
  assert.match(html(),/2,531/)
  assert.match(html(),/5,752/)
  assert.equal(dump().slots,8000)
  report();assert.match(output.name,/targeting.md$/)
  assert.match(output.body,/8,000/)
  assert.match(output.body,/\$8,569.66/)
  assert.match(output.body,/2,530.51/)
  set({coverage:50,offer:'C',fixed:75})
  assert.match(result(),/16,000/)
  assert.equal(dump().spend,875)
  assert.equal(dump().reference,false)
  const old=structuredClone(picture())
  set({coverage:0})
  assert.equal(dump().spend,0)
  assert.doesNotMatch(result(),/NaN|undefined|Infinity/)
  set({margin:''})
  assert($('#exp').disabled);output=null;report();assert.equal(output,null)
  set({margin:105});assert($('#exp').disabled)
  set({margin:10});assert(!$('#exp').disabled)
  applyPicture(old);checked()
  assert.equal(dump().settings.offer,'C')
  assert.equal(dump().slots,16000)
  delete old.decisions
  applyPicture(old);checked()
  assert.equal(dump().cases.length,15)
  D.route('#targeting');checked()
  assert.equal(dump().slots,8000)
  set({coverage:100})
  assert.equal(dump().comparisons[0].buyers.value,0)
  D.reset();checked()
  importCurrent();assert.equal(page,24)
  assert(FieldDesk.importing());FieldDesk.cancel()
  FieldDesk.open(0);assert.match(html(),/DecisionDesk.open\(1\)/)
 }
 console.log('PASS · industry filters, actions, bilingual exports, invalid inputs, snapshots and decision replay')
})()
`
vm.runInNewContext(source+body,{document,assert,window:{scrollTo(){}},console,atob,structuredClone,clearTimeout,setTimeout,performance,TextEncoder})
 .catch(e=>{console.error(e);process.exitCode=1})
