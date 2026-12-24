// Controlled clocks, no hard-coded timing measurements in the production module.
// Exercise the actual ProcessLens miner and inspect only the operator-facing log.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const source=['engine','study-ui','impact-timer'].map(n=>fs.readFileSync('web/'+n+'.js','utf8')).join('\n;\n')
let now=0,tab=1,approve=false,html='',seed=123456,renderCount=0
const listeners={}
const addEventListener=(name,cb)=>listeners[name]=cb
const math=Object.create(Math)
math.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647}
const ctx=vm.createContext({
 Math:math,page:27,english:true,
 document:{hidden:false,addEventListener},window:{addEventListener},
 ImpactDesk:{tab:()=>tab},performance:{now:()=>now},
 confirmUI:()=>approve,
 tag:s=>s,head:(s,a)=>s+a,table:(s,rows)=>s+JSON.stringify(rows),
 btn:(s,a)=>'<button onclick="'+a+'">'+s+'</button>',
 render:()=>{renderCount++;html=T.view()}
})
const T=vm.runInContext(source+'\n;ImpactTimer',ctx)
const info=()=>T.report()
const unsafe=/NaN|undefined|Infinity|\[object Object\]/
const token=()=>Number(html.match(/ImpactTimer.answer\((\d+),true\)/)[1])
function read(){
 const data=[...html.matchAll(/<b>([^<>]+)<\/b><time>([\d: -]+)<\/time>/g)]
 assert.equal(data.length,6)
 const steps=data.map(m=>m[1])
 const minutes=(Date.parse('2026-'+data[5][2].replace(' ','T')+'Z')-Date.parse('2026-'+data[0][2].replace(' ','T')+'Z'))/60000
 const yes=steps[5]==='Approved'&&minutes<=2880&&new Set(steps).size===6
 const assisted=html.includes('itAssist')
 if(assisted){
  assert(html.includes(Math.floor(minutes/60)+' h '+minutes%60+' min'))
  assert(html.includes('<b>'+steps[5]+'</b>'))
  assert(html.includes('<b>'+(new Set(steps).size!==6?'Yes':'No')+'</b>'))
 }else assert.doesNotMatch(html,/Elapsed|Repeat |Final /)
 return {yes,assisted,times:data.map(m=>m[2])}
}
assert.equal(info().status,'idle')
assert.equal(info().comparison,null)
assert.doesNotMatch(T.view(),/NaN|undefined|Infinity/)
tab=0
T.start();assert.equal(info().status,'idle')
tab=1
ctx.document.hidden=true;T.start()
assert.equal(info().status,'idle')
ctx.document.hidden=false
T.start()
const first=token(),start=read().times[0]
now+=1234
ctx.document.hidden=true;listeners.visibilitychange();listeners.blur()
assert.equal(info().interruptions,1)
assert.equal(info().completed,0)
assert.equal(info().discardedMs,1234)
assert.equal(info().status,'ready')
assert.doesNotMatch(html,/<time>/)
ctx.document.hidden=false
now+=30000;T.next()
assert.notEqual(read().times[0],start)
T.answer(first,true);assert.equal(info().completed,0)
T.answer(token(),true);assert.equal(info().completed,0) // no clock tick yet
now+=760;T.leave();T.leave();assert.equal(info().interruptions,2);assert.equal(info().discardedMs,1994)
T.next();now+=6;T.pause();assert.equal(info().interruptions,3)
assert.equal(info().discardedMs,2000)
T.next();now+=1000;listeners.pagehide();assert.equal(info().interruptions,4)
T.restart();assert.equal(info().interruptions,4)
approve=true;T.restart()
assert.equal(info().status,'idle')
T.start()
now+=10;T.restore()
assert.equal(info().status,'idle')
assert.equal(info().interruptions,0)
const observedFirst=new Set()
for(let run=0;run<32;run++){
 T.start()
 observedFirst.add(read().assisted)
 const before=renderCount
 T.start();T.next();assert.equal(renderCount,before)
 let assistedN=0,manualN=0
 for(let i=0;i<12;i++){
  assert.equal(info().status,'active')
  assert.equal(info().observations.length,0)
  assert.equal(info().comparison,null)
  assert.equal(info().assisted,null)
  assert.doesNotMatch(html,unsafe)
  assert.doesNotMatch(html,/[一-鿿]/)
  const id=token(),{yes,assisted}=read()
  if(assisted)assistedN++
  else manualN++
  now+=assisted?2000:3000
  ctx.english=false
  assert.match(T.view(),/计时中/)
  ctx.english=true
  T.answer(id,run===1&&assisted?true:yes)
  T.answer(id,!yes)
  assert.equal(info().completed,i+1)
  if(i===5)assert.equal(assistedN,manualN)
  if(i<11){
   assert.equal(info().status,'ready')
   assert.equal(info().manual,null)
   assert.doesNotMatch(html,/Correct|Incorrect|<time>/)
   now+=5000;T.next()
  }
 }
 const r=info()
 assert.equal(r.status,'complete')
 assert.equal(r.manual.n,6);assert.equal(r.assisted.n,6)
 assert.equal(r.manual.meanMs,3000);assert.equal(r.assisted.medianMs,2000)
 assert.equal(r.comparison.savedMsPerTask,1000)
 assert(Math.abs(r.comparison.relativeReduction-1/3)<1e-10)
 assert.equal(r.comparison.fasterPairs,6)
 assert.equal(r.manual.correct,6)
 assert.equal(r.assisted.correct,run===1?3:6)
 assert.equal(r.assisted.falseArchive,run===1?3:0)
 assert.equal(r.comparison.accuracyDelta,run===1?-.5:0)
 if(run===1)assert.match(html,/Inspect errors/)
 for(const arm of ['manual','assisted']){
  const group=r.observations.filter(a=>a.arm===arm)
  assert.equal(group.filter(x=>x.expected).length,3)
  assert.equal(new Set(group.map(x=>x.profile)).size,6)
  assert.equal(group.reduce((v,o)=>v+o.position,0),39)
  assert.equal(group.find(x=>x.profile==='boundary').expected,true)
 }
 assert.equal(new Set(r.observations.map(x=>x.events[0].at)).size,12)
 assert.notEqual(r.observations[5].profile,r.observations[6].profile)
 assert.doesNotMatch(html,unsafe)
 assert.doesNotMatch(html,/[一-鿿]/)
 ctx.english=false;assert.match(T.view(),/本轮计时结果/);ctx.english=true
 r.observations[0].events[0].at='mutated'
 assert.notEqual(info().observations[0].events[0].at,'mutated')
 T.restore()
}
assert.equal(observedFirst.size,2)
// A slower assisted arm must retain a negative effect and must never be
// characterized as a gain. A correct review can be slower than a mistake.
T.start()
for(let i=0;i<12;i++){
 const {yes,assisted}=read()
 now+=assisted?4000:2000
 T.answer(token(),assisted?yes:false)
 if(i!==11)T.next()
}
assert.equal(info().manual.unnecessaryReview,3)
assert.equal(info().comparison.savedMsPerTask,-2000)
assert.equal(info().comparison.relativeReduction,-1)
assert.equal(info().comparison.fasterPairs,0)
assert.match(html,/No speed gain/)
T.restart()
assert.equal(info().status,'idle')
assert.equal(info().observations.length,0)
console.log('PASS · paired approval tasks, clock isolation, hidden labels, counterbalancing, interruption replacement and accuracy')
