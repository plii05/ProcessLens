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
 const D=FieldDesk, html=()=>$('article').innerHTML
 restoreDemo();english=false
 let output,approve=false
 save=(name,body)=>{output={name,body}}
 confirmUI=()=>approve
 const dump=()=>{output=null;report();return JSON.parse(output.body)}
 const check=()=>{assert.equal(page,24);assert.doesNotMatch(html(),/NaN|undefined|Infinity/)}
 for(const [i,s] of FieldData.entries()){
  D.route('#field-'+s.id);check()
  assert.ok(html().includes(s.name[0])&&html().includes(s.url))
  const p=dump()
  assert.equal(p.origin,'published')
  assert.equal(p.source.url,s.url)
  assert.equal(p.view,s.evidenceOnly?'published-estimates':s.pool?'pooled':'separate')
  assert.deepEqual(p.design,s.design)
  D.summary()
  assert.ok(output.body.includes(s.url))
  if(s.evidenceOnly){
   assert.equal(p.original,null)
   assert.match(output.name,/-evidence.csv$/)
   assert.throws(()=>FieldImport.parse(output.body))
   assert.deepEqual(p.source.evidence,s.evidence)
  }else assert.deepEqual(FieldImport.parse(output.body),{mode:'summary',...s.design})
  if(s.id==='lottery'){
   assert(!html().includes('Newcombe'))
   assert(p.original.comparisons.every(x=>x.ci===null&&x.verdict==='descriptive'))
  }
  if(s.id==='rondeau'){
   assert.match(html(),/1,620/);assert.equal(p.original.comparisons[0].revenue,null)
  }
  if(s.id==='retail'){
   assert.match(html(),/64,000/);assert.match(html(),/0.495/)
   assert.equal(p.pooled.comparisons[0].verdict,'positive')
  }
  if(s.id==='geneva'){
   assert.match(html(),/150/);assert.equal(p.original.comparisons[0].delta,null)
   assert.equal(p.original.comparisons[0].net,null)
  }
  if(s.pool){
   D.compare(1);check()
   const q=dump()
   assert.equal(q.pooled,null)
   assert.deepEqual(p.original,q.original)
   assert.equal(q.original.comparisons.length,s.pool.length)
  }
  D.show(1);check()
  assert.ok(html().includes(s.moneyTitle[0]))
  if(s.id==='stores'){
   assert.match(html(),/45,697.20/);assert.match(html(),/539.58/)
   const original=dump()
   const form={elements:{sales:{value:'0'},share:{value:'56'}}}
   D.adjust(form)
   assert.equal(dump().scenario.net,-87930)
   assert.match($('#fieldEstimate').innerHTML,/87,930/)
   form.elements.share.value='0';D.adjust(form)
   assert.equal(dump().scenario.sharePercent,56)
   D.resetStores();assert.deepEqual(dump(),original)
  }
  if(s.id==='westpac')assert.match(html(),/1,503,900/)
  if(s.id==='guatemala')assert.match(html(),/901.98/)
  english=true;D.show(0);check()
  assert.ok(html().includes(s.name[1]))
  assert.doesNotMatch(html(),/[一-鿿]/)
  D.show(1);check()
  assert.ok(html().includes(s.moneyTitle[1]))
  assert.doesNotMatch(html(),/[一-鿿]/)
  english=false
 }
 D.route('#field-import');check();assert(D.importing())
 assert($('#exp').disabled)
 D.template('rows')
 const rows=output.body
 const file=s=>({files:[{size:s.length,text:async()=>s}]})
 const submit=(weights=['2','1','1'],ref=0,dir='higher',rnd=true)=>D.apply({elements:{
  reference:{value:String(ref)},metric:{value:dir},randomized:{checked:rnd},
  ...Object.fromEntries(weights.map((v,i)=>['weight'+i,{value:v}]))
 }})
 D.sample();check()
 assert.match(html(),/确认汇总并分析/)
 submit(['0','1','1']);assert(D.importing());assert($('#fieldError').textContent)
 submit();check()
 assert(!D.importing());assert(!$('#exp').disabled)
 const synthetic=dump()
 assert.equal(synthetic.origin,'synthetic')
 assert.equal(synthetic.original.comparisons[0].net,730)
 assert.equal(synthetic.original.comparisons[1].net,-1520)
 D.show(1);check();assert.match(html(),/730/);assert.match(html(),/1,520/)
 D.start();await D.read(file(rows));submit();assert(D.importing())
 approve=true;submit();assert.equal(dump().design.mode,'rows')
 assert.deepEqual(dump().original,synthetic.original)
 D.start()
 $('#fieldPaste').value='id,arm,outcome\nprivate007,A,1\nprivate008,B,'
 D.paste();check()
 assert(!html().includes('private007'))
 submit(['',''],1,'lower',false)
 const user=dump()
 assert.equal(user.origin,'local')
 assert.equal(user.design.control,'B')
 assert.equal(user.original.srm.status,'unknown')
 assert.equal(user.original.comparisons[0].verdict,'incomplete')
 const state=structuredClone(picture())
 assert(!JSON.stringify(state.fieldStudies).includes('private00'))
 D.clear();assert.equal(D.snapshot().local,null)
 applyPicture(state);go(24);check()
 assert.deepEqual(dump(),user)
 D.start()
 await D.read(file('arm,n,events,missing\nA,20,99,0\nB,20,20,0'))
 assert.doesNotMatch(html(),/确认汇总并分析/);D.cancel()
 assert.deepEqual(dump(),user)
 D.start()
 const money='arm,n,events,missing,direction,currency,revenue\nA,50,,0,money,usd,500\nB,50,,0,money,usd,700'
 await D.read(file(money))
 submit(['1','1'],0,'money')
 assert.equal(dump().design.currency,'USD')
 assert.equal(dump().original.comparisons[0].revenue,4)
 assert.equal(dump().original.comparisons[0].roi,null)
 let finish
 D.start()
 const late=D.read({files:[{size:12,text:()=>new Promise(done=>{finish=done})}]})
 go(17);D.start();finish(rows);await late
 assert.doesNotMatch(html(),/确认汇总并分析/)
 D.cancel();assert.equal(dump().design.direction,'money')
 D.restore();D.open(0);assert.equal(D.snapshot().local,null)
 console.log('PASS · 15 live views in both languages, summary CSV, JSON, templates, privacy, workspace and stale reads')
})()
`
vm.runInNewContext(source+body,{document,assert,window:{scrollTo(){}},console,atob,structuredClone,clearTimeout,setTimeout,performance,TextEncoder})
 .catch(e=>{console.error(e);process.exitCode=1})
