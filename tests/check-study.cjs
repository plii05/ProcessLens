const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),crypto=require('crypto')
const input=fs.readFileSync('data/helpdesk.csv')
assert.equal(crypto.createHash('sha256').update(input).digest('hex'),'1306e06414481a1debd845ea760b5ce8331d087ddc67d7f7ec300b4bea3f41b7')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const ctx={assert,structuredClone,clearTimeout,document:{querySelector:()=>({value:'',close(){}})},window:{scrollTo(){}},console}
vm.runInNewContext(code+`
const clean=Study.analyze(),raw=Study.analyze(false)
assert.equal(ticketData.length,13710)
assert.equal(clean.events,13619);assert.equal(clean.cases,3804)
assert.equal(clean.test,897);assert.equal(clean.late,376)
assert.equal(clean.policies[1].hits,47)
assert.equal(clean.mae.toFixed(2),'137.33')
assert.equal(clean.baseline.toFixed(2),'136.65')
assert.equal(clean.mae,raw.mae)
const rows9=Study.log(true)
assert.ok(rows9.list.every(x=>x.a.at(-1).n==='A6'))
assert.equal(rows9.list.filter(x=>x.a.slice(0,-1).some(e=>e.n==='A6')).length,256)
const split9=Science.split(rows9)
assert.ok(split9.train.every(x=>x.a.at(-1).t<split9.cut))
assert.ok(split9.test.every(x=>x.a[0].t>=split9.cut))
const summary9=[]
for(const hours of [24,48,72,120,168])for(const flag of [true,false]){
 studyClean=flag;studyHours=hours
 const a=studyNow(),{rows,...summary}=a
 summary9.push(summary)
 assert.equal(a.trainAll+a.testAll+a.purged,3804)
 assert.ok(rows.every(r=>r.elapsed<hours&&r.n>=20))
 for(const p of a.policies){
 assert.equal(p.alerts,p.hits+p.falseAlarms)
 assert.equal(a.late,p.hits+p.misses)
 }
 for(english of [true,false]){const html=studyPage();assert.ok(html.includes(english?'Review workload':'复核量'));assert.doesNotMatch(html,/undefined|NaN/)}
}
globalThis.summary9=summary9
globalThis.rows9=clean.rows
globalThis.reports9=[]
save=(name,content)=>reports9.push(content)
studyHours=72;studyClean=true
for(english of [false,true])studyReport()
console.log('PASS · Helpdesk source, temporal split, 10 replays, exports and both languages')
`,ctx)
if(process.argv.includes('--report')){
 fs.writeFileSync('results/helpdesk.json',JSON.stringify(ctx.summary9,null,2))
 const keys=Object.keys(ctx.rows9[0])
 fs.writeFileSync('results/helpdesk-72h.csv',[keys,...ctx.rows9.map(x=>keys.map(k=>x[k]))].map(a=>a.join(',')).join('\n')+'\n')
 fs.writeFileSync('results/Helpdesk-Case-Study.md',ctx.reports9.join('\n\n---\n\n')+'\n')
}
