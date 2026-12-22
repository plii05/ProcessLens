const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const files=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1])
const code=files.map(f=>fs.readFileSync('web/'+f,'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
vm.runInNewContext(code+`
const bad=inspectLog([['a','b','2026-02-30T12:00Z'],['','',''],['a','b','2026-01-01T12:00Z'],['a','b','2026-01-01T13:00+01:00'],['a','c','2026-01-01T11:00Z']])
assert.equal(bad.issues.length,2);assert.equal(bad.duplicates,1);assert.equal(bad.unordered,1)
assert.equal(bad.unique.length,2)
for(const s of catalogue){
 reset(makeCases(s),s.title);bindScenario(s)
 const key=d.list[0].id
 signals[key]={flags:[],z:3}
 commitRun(config(),'test')
 assert.equal(run.rows[0].status,'待复核')
 assert.match(run.rows[0].reason,/统计异常/)
 assert.throws(()=>decide(run.rows[0],'批准','','why',1))
 decide(run.rows[0],'转派','A','x',1,'主管')
 decide(run.rows[0],'退回','A','x',1)
 assert.throws(()=>decide(run.rows[0],'批准','A','x',1))
 signals={};rule.hours=1e6;steps=[]
 assert.ok(preRun().includes('重跑'))
 commitRun(config(),'test')
 assert.equal(run.rows[0].status,'已退回')
 assert.equal(run.rows[0].team,'主管')
 decide(run.rows[0],'补正提交','B','y',2)
 decide(run.rows[0],'批准','A','ok',2)
 assert.equal(priorRuns[0].rows[0].log.length,2)
 const snap=structuredClone(picture())
 applyPicture(snap)
 assert.equal(run.rows[0].log.length,4)
 assert.equal(run.rows[0].status,'人工批准')
 decide(run.rows[0],'重新打开','A','check',2)
 assert.equal(run.rows[0].status,'待复核')
 assert.match(decisionView(run.rows[0],0),/补正提交/)
}
for(let i=0;i<7;i++)commitRun(config(),'test')
assert.equal(priorRuns.length,5)
assert.equal(priorRuns[0].id,8)
`,{assert,structuredClone,clearTimeout,document:{querySelector:()=>({value:'',close(){}})},window:{scrollTo(){}}})
console.log('PASS · intake, signals, transfers, returns, approval, reopen, snapshots & replays across 11 templates')
vm.runInNewContext(code+`
for(const s of catalogue){
 reset(makeCases(s),s.title);bindScenario(s)
 ctrl.groups=[{keys:['hours','block'],team:'A',all:true},{keys:['hours','block'],team:'B',all:false}]
 const rows=routing()
 rows.forEach((r,i)=>{
  const x=d.list[i]
  assert.equal(r.checks?.length||0,Number(x.h>rule.hours&&x.re)+Number(x.h>rule.hours||x.re))
 })
 for(const p of [5,14,16])go(p)
 commitRun(config(),'test');go(15)
 const x=run.rows.find(x=>x.checks)
 if(!x)continue
 assert.throws(()=>decide(x,'批准','a','ok',1))
 assert.equal(overdue(x,x.task.due),true)
 x.checks.forEach((_,i)=>signCheck(x,i,'A','checked',1))
 decide(x,'退回','a','fix',1)
 assert.ok(x.checks.every(x=>!x.ok))
 ctrl.groups=[]
 commitRun(config(),'rerun')
 const y=run.rows.find(r=>r.id===x.id)
 assert.equal(x.task.due,y.task.due)
 assert.equal(x.checks.length,y.checks.length)
 decide(y,'补正提交','B','fixed',2)
 y.checks.forEach((_,i)=>signCheck(y,i,'A','checked',2))
 decide(y,'批准','a','ok',2)
 assert.ok(x.checks.every(x=>!x.ok))
}
reset(demo(),'PO')
const estimateSample=outcomes()[2]
assert.equal(estimateSample.auto,185)
assert.equal(estimateSample.firstMonth,(185*6/60*80-185*.25)*4-1200)
console.log('PASS · gates, timeouts, screens, inherited checks and ROI',estimateSample)
let count=0
saveRetry(()=>{if(++count<3)throw Error();return 9},async()=>{}).then(v=>assert.equal(v,9))
`,{assert,console,structuredClone,clearTimeout,document:{querySelector:()=>({value:'',close(){}})},window:{scrollTo(){}}})
vm.runInNewContext(code+`
for(const s of catalogue){
 reset(makeCases(s),s.title);bindScenario(s);go(17)
 const {bins}=buckets8(d.list)
 assert.equal(bins.flatMap(b=>b.ids).length,d.list.length)
 assert.ok(bins.length<=30)
 assert.match(dashboard(),/分流预览/)
 trendMode=1
 assert.doesNotMatch(dashboard(),/NaN|undefined|Infinity/)
 commitRun(config(),'test');go(17)
 assert.match(dashboard(),/批次分流/)
 modeTasks8(1);go(15)
 for(const mode of [0,1,2]){boardMode=mode;go(5)}
}
restoreDemo();assert.equal(page,17)
commitRun(config(),'demo');go(15)
assert.match(tasks(),/待分配 <span>55/)
assert.equal(tasks().match(/class="ticket8"/g).length,5)
pages8[0]=10
run.rows.filter(isOpen)[0].task.owner='Test'
assert.match(tasks(),/处理中 <span>1/)
assert.match(tasks(),/待分配 <span>54/)
reset([['one','<a>','2026-01-01T00:00Z']],'one')
assert.doesNotMatch(dashboard(),/NaN|undefined|Infinity/)
assert.equal(buckets8(d.list).bins.length,1)
`,{assert,structuredClone,clearTimeout,document:{querySelector:()=>({value:'',close(){}})},window:{scrollTo(){}}})
console.log('PASS · dashboard, grouped tasks, sparse samples & board views')
