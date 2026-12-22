const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const el={value:'',close(){},showModal(){}}
const ctx={assert,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}}
vm.runInNewContext(code+`
const data=Review.prepare(true,72),rows=data.rows
const policies=Review.replay(data)
assert.equal(rows.length,897);assert.equal(data.train,1843)
assert.equal(rows.filter(x=>x.late).length,376)
assert.ok(rows.every((r,i)=>r.time>=data.cut&&(!i||rows[i-1].time<=r.time)))
for(const policy of policies){
 const daily={}
 rows.forEach((r,i)=>{if(policy.decisions[i])daily[r.day]=(daily[r.day]||0)+1})
 assert.ok(Object.values(daily).every(n=>n<=2))
 assert.equal(policy.hits+policy.misses,376)
 assert.equal(policy.hits+policy.falseAlarms,policy.alerts)
 assert.ok(policy.brier>=0&&policy.brier<=1)
}
assert.ok(Review.replay(data,0,0).every(x=>x.alerts===0))
const inverted=Review.replay({rows:rows.map(r=>({...r,late:!r.late}))})
assert.deepEqual(inverted.map(x=>x.decisions),policies.map(x=>x.decisions))
assert.ok(Math.abs(Review.value({alerts:10,hits:6},10,60,200,.1).net-20)<1e-8)
assert.equal(Review.value({alerts:0,hits:0},10,60,200,.1).breakEven,null)
globalThis.review=Review
`,ctx)
const R=ctx.review,data=R.prepare(true,72),policies=R.replay(data)
const summary=policies.map(({decisions,...p})=>({...p,...R.value(p,10,60,200,.1)}))
console.table(summary)
// Resample paired decision days after replay. The fitted models stay fixed.
let seed=241
const groups=new Map()
for(const x of data.rows){
 const values=groups.get(x.day)||Array(R.models.length+1).fill(0)
 values[0]++
 x.probs.forEach((p,i)=>values[i+1]+=(p-Number(x.late))**2-(x.probs.at(-1)-Number(x.late))**2)
 groups.set(x.day,values)
}
const days=[...groups.values()],draws=R.models.map(()=>[])
for(let k=0;k<2000;k++){
 const sums=days[0].map(()=>0)
 for(let i=0;i<days.length;i++){
  seed=seed*16807%2147483647
  const d=days[Math.floor(seed/2147483647*days.length)]
  d.forEach((v,j)=>sums[j]+=v)
 }
 draws.forEach((a,i)=>a.push(sums[i+1]/sums[0]))
}
for(const [i,item] of summary.entries()){
 const a=draws[i].sort((a,b)=>a-b)
 item.lossMinusFull=[a[49],a[1949]]
}
const sensitivity=[]
for(const threshold of [.4,.45,.5,.55,.6])for(const cap of [1,2,4]){
 const {decisions,...p}=R.replay(data,threshold,cap).at(-1)
 sensitivity.push({threshold,cap,...p,net:[.05,.1,.2].map(rate=>Math.round(R.value(p,10,60,200,rate).net))})
}
const report={cut:new Date(data.cut).toISOString(),train:data.train,test:data.rows.length,days:days.length,summary,sensitivity}
const keys=['id','decision_time','elapsed_h','activity','late',...R.models,'full_alert']
const csv=[keys,...data.rows.map((r,i)=>[r.id,new Date(r.time).toISOString(),r.elapsed,r.a,Number(r.late),...r.probs.map(p=>p.toFixed(8)),Number(policies.at(-1).decisions[i])])].map(row=>row.join(',')).join('\n')+'\n'
for(const [path,body] of [['results/review.json',JSON.stringify(report,null,2)+'\n'],['results/review.csv',csv]]){
 if(process.argv.includes('--write'))fs.writeFileSync(path,body)
 else assert.equal(fs.readFileSync(path,'utf8'),body,path)
}
