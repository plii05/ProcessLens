// Exercise the deployed script order and mock the single-request assistant.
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
 const I=ImpactDesk,text=()=>$('article').innerHTML
 assert.equal(page,27)
 assert.equal(I.tab(),0)
 assert.equal(JSON.stringify(I.report().replay),expected)
 let name,body
 save=(n,s)=>{name=n;body=s}
 report()
 assert.equal(name,'processlens-impact.json')
 assert.equal(JSON.parse(body).realizedNet,null)
 assert.equal(JSON.parse(body).timer.comparison,null)
 const routes=['#impact','#impact-timer','#impact-cost','#impact-usage','#impact-abc']
 for(const en of [false,true]){
  english=en
  for(const [i,hash] of routes.entries()){
   I.route(hash)
   assert.equal(I.tab(),i)
   assert.ok(text().includes('impactWrap'))
   if(en)assert.doesNotMatch(text(),/[一-鿿]/)
  }
 }
 I.route("#impact-abc");ImpactABC.start();assert.equal(I.report().abc.status,"active")
 I.open(0);assert.equal(I.report().abc.interruptions,1);ImpactABC.restore()
 I.open(1);ImpactTimer.start()
 assert.equal(I.report().timer.status,'active')
 I.help()
 assert.equal(I.report().timer.status,'ready')
 ImpactTimer.next()
 go(17)
 assert.equal(I.report().timer.interruptions,2)
 I.route('#impact-cost')
 I.template()
 assert.equal(body,ImpactCore.header+'\r\n')
 I.template(true)
 const csv=body
 I.example()
 assert.equal(I.report().accounting.synthetic,true)
 assert.match(text(),/Synthetic example/)
 const apply=()=>I.apply({elements:{hourly:{value:'30'},fixed:{value:'20'},marginPP:{value:'2'},independent:{checked:true},verified:{checked:true}}})
 apply()
 const r=I.report().accounting
 assert.equal(r.quality,'pass')
 assert.equal(r.delta.direct,5.022)
 assert.equal(r.scenario.net,79.522)
 assert.match(text(),/79\.522/)
 I.brief()
 assert.equal(name,'processlens-impact.md')
 assert.match(body,/79\.522/)
 assert.match(body,/Synthetic example/)
 assert.doesNotMatch(body,/undefined|NaN|Infinity|[一-鿿]/)
 assert.doesNotMatch(text(),/[一-鿿]/)
 I.load('bad')
 assert.equal(I.report().accounting,null)
 assert.equal(I.report().importStatus,'invalid')
 assert.doesNotMatch(text(),/79\.522/)
 const sample=csv.replaceAll('demo-','private-pair-').replace('100,100,95','100,100,94')
 await I.file({size:sample.length,text:async()=>sample})
 assert.equal(I.report().accounting.synthetic,false)
 assert.equal(I.report().accounting.quality,'descriptive')
 assert.doesNotMatch(JSON.stringify(I.report())+I.markdown()+text(),/private-pair-/)
 const snapshot=picture()
 assert.equal(Object.keys(snapshot.impact).join(''),'replay')
 assert.doesNotMatch(JSON.stringify(snapshot),/private-pair-/)
 await I.file({size:5000001,text:async()=>sample})
 assert.equal(I.report().importStatus,'invalid')
 let release
 const late=I.file({size:123,text:()=>new Promise(resolve=>{release=resolve})})
 I.example();release('bad');await late
 assert.equal(I.report().accounting.synthetic,true)
 const more=I.file({size:123,text:()=>new Promise(resolve=>{release=resolve})})
 applyPicture(snapshot)
 release(sample);await more
 assert.equal(I.report().importStatus,'empty')
 assert.equal(I.report().timer.status,'idle')
 I.open(3)
 const meter=()=>I.report().usage.session
 assert.equal(meter().inputTokens,null)
 assert.equal(meter().requests,0)
 let sent=0
 connection={authenticated:true};aiText='private-prompt'
 globalThis.fetch=async(path,opts)=>{
  sent++
  assert.equal(path,'/api/assist')
  assert.equal(opts.method,'POST')
  return {ok:true,status:200,text:async()=>JSON.stringify({result:{text:'private-response'},inputTokens:101,outputTokens:12})}
 }
 await sendAI()
 assert.equal(sent,1)
 assert.equal(meter().inputTokens,101)
 assert.equal(meter().outputTokens,12)
 globalThis.fetch=async()=>{throw Error('network')}
 await sendAI()
 assert.equal(meter().failed,1)
 assert.equal(meter().missing,1)
 const a=ImpactUsage.begin()
 ImpactUsage.finish(a,true,{inputTokens:'18',outputTokens:14})
 ImpactUsage.finish(a,true,{inputTokens:18,outputTokens:14})
 assert.equal(meter().metered,1)
 assert.equal(meter().missing,2)
 assert.equal(meter().amount,null)
 assert.doesNotMatch(JSON.stringify(I.report())+I.markdown(),/private-/)
 assert.equal(ImpactUsage.begin('private-channel'),null)
 for(const channel of ['PL100-A','PL100-B','PL100-C','routing']){
  const id=ImpactUsage.begin(channel)
  ImpactUsage.finish(id,channel!=='routing',{inputTokens:4,outputTokens:3,text:'private-data'})
 }
 assert.equal(meter().requests,7)
 assert.equal(meter().inputTokens,117)
 assert.equal(meter().failed,2)
 assert.equal(I.report().usage.channels.find(row=>row.channel==='routing').metered,1)
 assert.doesNotMatch(I.markdown(),/private-/)
 const pending=ImpactUsage.begin()
 I.restore()
 ImpactUsage.finish(pending,true,{inputTokens:13,outputTokens:42})
 assert.equal(meter().requests,0)
 assert.equal(I.report().usage.history.groups.reduce((n,x)=>n+x.inputTokens+x.outputTokens,0),100199)
 english=false;I.open(2);I.example()
 I.brief()
 assert.match(body,/模拟示例/)
 assert.doesNotMatch(body,/NaN|undefined/)
 console.log('PASS · validation desk, offline routes, billed costs, scoped usage, safe export and workspace isolation')
})()
`
vm.runInNewContext(source+test,{document,window:{scrollTo(){},addEventListener(){}},location:{hash:'#impact',protocol:'file:'},
 expected:JSON.stringify(JSON.parse(fs.readFileSync('results/impact.json','utf8'))),assert,atob,structuredClone,console,
 AbortController,TextEncoder,clearTimeout,setTimeout,performance,crypto:require('node:crypto').webcrypto})
 .catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1})
