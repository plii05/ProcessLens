const fs=require('fs'),vm=require('vm')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const phrases=new Set()
const el={value:'',close(){},showModal(){},set innerHTML(s){for(let t of s.replace(/<[^>]*>/g,'\n').split('\n'))if(/[一-鿿]/.test(t))phrases.add(t.trim())}}
vm.runInNewContext(code+String.raw`
restoreDemo();english=true
for(let i=0;i<21;i++)go(i)
for(let i=0;i<4;i++){rsTab=i;go(13)}
for(let i=0;i<3;i++){boardMode=i;go(5)}
commitRun(config(),'手动')
for(const i of [4,15,17])go(i)
const closed=run.rows.find(x=>x.status==='自动归档')
decide(closed,'重新打开','审批','完成',run.id)
assert.equal(closed.task.due,Date.parse(closed.at)+(run.rule.reviewHours||24)*36e5)
assert.ok(decisionView(closed,0).includes('data-original'))
for(const s of catalogue){reset(makeCases(s),s.title);bindScenario(s);go(17);go(2)}
for(const t of phrases)if(/[一-鿿]/.test(translate9(t))) assert.fail(t)
assert.throws(()=>csv('case_id,activity,timestamp,activity'),/重复/)
assert.throws(()=>csv('case_id,activity,timestamp\nx,y'),/列数/)
assert.equal(csv('case_id,activity,timestamp\nx,"a,b",2026-12-01T00:00Z')[0][1],'a,b')
let saved
save=(name,body)=>saved={name,body}
csvOut('unsafe.csv',[[' =cmd','@file']])
assert.ok(saved.body.includes("' =cmd")&&saved.body.includes("'@file"))
Ship.template();const batchDemo=Ship.parse(saved.body);assert.equal(batchDemo.length,2);assert.equal(Ship.queue(batchDemo)[0].status,"review");assert.equal(Ship.queue(batchDemo)[1].status,"routine");assert.throws(()=>Ship.parse(saved.body.replace("EX-2","EX-1")));assert.throws(()=>Ship.parse(saved.body.replace("2018-05-04","2018-02-30")))
go(19);Ship.show(1);report()
assert.equal(JSON.parse(saved.body).policies[0].hits,429)
Ship.set({value:"0",validity:{valid:true}},1);const shipCheckpoint=structuredClone(picture());Ship.reset();applyPicture(shipCheckpoint)
Ship.csv();assert.equal(csv(saved.body,["cap","alerts"])[0].join(),"0,0")
Ship.reset();Ship.show(0);Ship.scope();report();assert.ok(JSON.parse(saved.body).explanation.risk>.22)
Ship.example();report();assert.ok(JSON.parse(saved.body).explanation.risk<.1)
go(18)
for(const h of [24,48,72,120,168])for(const clean of [false,true]){
 studyHours=h;studyClean=clean
 const state=structuredClone(picture())
 studyHours=0;studyClean=!clean;applyPicture(state)
 assert.equal(studyHours,h);assert.equal(studyClean,clean)
 const r=studyNow()
 assert.ok(r.interval.low<=r.interval.high)
 exportRecords(studyName()+'.csv',r.rows)
 const data=csv(saved.body,['deadline_h','deduplicated','id','late','p50'])
 assert.equal(data.length,r.test)
 assert.ok(data.every(x=>+x[0]===h&&x[1]===String(clean)))
 assert.equal(data.filter(x=>x[3]==='true'&&x[4]==='true').length,r.policies[1].hits)
 report()
 assert.ok(saved.name.endsWith('.md')&&saved.body.includes(r.interval.low.toFixed(2)))
}
for(const cap of [0,2,4])for(english of [false,true]){
 studyHours=72;studyClean=true;reviewSettings=[50,cap,10,60,200,10]
 const snap=structuredClone(picture())
 reviewSettings[1]=5;applyPicture(snap)
 assert.equal(reviewSettings[1],cap)
 const {values,rows}=reviewSnapshot(),r=rows.at(-1)
 assert.equal(r.alerts,({0:0,2:93,4:134})[cap])
 const html=drawReview()
 assert.ok(html.includes('¥ '+r.net.toFixed(2)))
 report()
 assert.ok(saved.body.includes('| '+values.at(-1).join(' | ')+' |'))
 reviewExport()
 const log=csv(saved.body,['daily_cap','late','full_review','full_risk'])
 assert.equal(log.length,897)
 assert.ok(log.every(x=>Number(x[0])===cap&&Number(x[3])>=0&&Number(x[3])<=1))
 assert.equal(log.filter(x=>x[2]==='true').length,r.alerts)
 assert.equal(log.filter(x=>x[2]==='true'&&x[1]==='true').length,r.hits)
}
const old=picture();delete old.reviewSettings;delete old.studyClean;delete old.studyHours;applyPicture(old)
assert.equal(reviewSettings[1],2);assert.equal(studyHours,72);assert.equal(studyClean,true)
console.log('PASS · UI text across 21 views and 11 scenarios, CSV, reopened tasks, snapshots and study export parity')
`,{assert:require("node:assert/strict"),phrases,console,atob,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}})
