const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const nodes=new Map()
const document={querySelector(key){
 if(!nodes.has(key))nodes.set(key,{value:'',close(){},showModal(){}})
 return nodes.get(key)
}}
class FormData{
 constructor(form){return Object.entries(form).filter(([k])=>k!=='id').map(([k,v])=>[k,String(v)])}
}
const run=vm.runInNewContext(code+String.raw`
;(async()=>{
 let saved
 save=(name,body)=>saved=body
 restoreDemo();english=true;go(20)
 const I=Industries,B=IndustryBatch
 let opened=0
 const chooser=$('#industryBatch input[type=file]')
 chooser.focus=()=>{};chooser.click=()=>{opened++}
 importCurrent()
 assert.equal(opened,1)
 assert.equal(I.snapshot().tab,1)
 I.show(0)
 const edit={...I.example(),due:'2019-09-11T17:00'}
 const normalized={...edit,due:edit.due+':00'}
 assert.ok(I.view().includes('oninput="Industries.pending(this)"'))
 I.pending(edit)
 assert.ok(!I.view().includes('shipScore'))
 assert.ok(!$('#indOutcome').innerHTML.includes('95.32%'))
 report()
 assert.equal(saved,undefined)
 assert.match($('#indEdit').textContent,/not exported/)
 I.set({value:'platt'},'method');I.show(1);I.show(0)
 assert.ok(I.view().includes('value="'+edit.due+'"'))
 assert.ok(!JSON.stringify(picture()).includes(edit.due))
 english=false
 assert.match(I.view(),/尚未导出报告/)
 english=true
 I.submit({...edit,due:'2019-09-01T10:00'})
 assert.match($('#indEdit').textContent,/Check dates/)
 report();assert.equal(saved,undefined)
 I.submit(edit);report()
 assert.equal(JSON.parse(saved).explanation.risk,I.score(normalized).risk)
 assert.notEqual(JSON.parse(saved).explanation.risk,I.score(I.example()).risk)
 assert.equal(JSON.parse(saved).batch,null)

 // Incomplete numeric fields must not become zeros, even after changing policy.
 I.select(2)
 I.pending({...I.example(),price:''})
 I.set({value:'24'},'threshold')
 assert.match(I.view(),/name="price"[^>]*value=""/)
 I.sample(1);assert.ok(I.view().includes('shipScore'))
 I.pending({...I.example(),price:'9137.05'})
 assert.ok(!JSON.stringify(picture()).includes('9137.05'))
 I.restore(I.snapshot());assert.ok(!I.view().includes('9137.05'))

 I.select(0);I.resetPlan();I.show(1)
 I.set({value:'1'},'cap');I.set({value:'25'},'threshold')
 B.template()
 const [headLine,first,second]=saved.split('\r\n')
 const csv=[headLine,first,first.replace('CASE-1','PRIVATE-ID'),second].join('\r\n')
 const load=text=>B.load({files:[{size:text.length,text:async()=>text}]})
 await load(csv)
 const q=B.queue()
 assert.equal(q.map(x=>x.status).join(','),'review,overflow,routine')
 report()
 const audit=JSON.parse(saved)
 assert.deepEqual(Object.keys(audit.batch).sort().join(','),'overflow,psi,review,routine,total')
 assert.equal(audit.batch.total,q.length)
 for(const k of ['review','overflow','routine'])assert.equal(audit.batch[k],q.filter(x=>x.status===k).length)
 assert.equal(audit.batch.psi,B.psi(q,I.model().drift.reference))
 assert.equal(audit.explanation,null)
 assert.ok(!saved.includes('PRIVATE-ID'))
 assert.notEqual(audit.decision.later.alerts,audit.batch.review)

 B.inspect(1)
 assert.match(I.view(),/PRIVATE-ID/)
 assert.match(I.view(),/Over cap/)
 report()
 assert.equal(JSON.parse(saved).batchStatus,'overflow')
 assert.ok(!saved.includes('PRIVATE-ID'))
 I.submit(q[1].row)
 assert.match(I.view(),/Over cap/)
 I.set({value:'2'},'cap');assert.match(I.view(),/Review slot assigned/)
 I.set({value:'100'},'threshold');assert.match(I.view(),/Below threshold/)
 I.set({value:'25'},'threshold')
 I.pending({...edit,due:'2030-09-11T17:00'})
 I.show(1);await load('wrong_schema');I.show(0)
 assert.match(I.view(),/PRIVATE-ID/)
 assert.match(I.view(),/2030-09-11/)
 I.show(1);B.clear();report()
 assert.equal(JSON.parse(saved).batch,null)
 I.show(0)
 assert.doesNotMatch(I.view(),/PRIVATE-ID|2030-09-11/)
 assert.match(I.view(),/shipScore/)

 // Replacing a file can finish while the previous row is open.
 I.show(1);await load(csv)
 const pending=load(csv.replace('PRIVATE-ID','NEXT-CASE'))
 B.inspect(1)
 assert.match(I.view(),/PRIVATE-ID/)
 await pending
 assert.doesNotMatch(I.view(),/PRIVATE-ID/)
 assert.doesNotMatch($('article').innerHTML,/PRIVATE-ID/)
 I.show(1);B.inspect(1)
 assert.match(I.view(),/NEXT-CASE/)
 I.submit({...edit,due:'2031-10-01T12:00'})
 assert.doesNotMatch(I.view(),/NEXT-CASE|Review slot assigned/)
 assert.match(I.view(),/2031-10-01/)
 assert.equal(B.queue()[1].row.due,q[1].row.due)
 I.show(1);B.clear();I.show(0)
 assert.doesNotMatch(I.view(),/2031-10-01/)
 // Clearing a batch must leave an unrelated manual draft intact.
 I.pending({...edit,due:'2032-10-01T12:00'})
 I.show(1);await load(csv);B.clear();I.show(0)
 assert.match(I.view(),/2032-10-01/)
 console.log('PASS · industry edits, private snapshots, batch summary, live capacity and case cleanup')
})()
`,{document,FormData,window:{scrollTo(){}},assert,console,Math,atob,clearTimeout,structuredClone})
run.catch(err=>{console.error(err);process.exitCode=1})
