const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const R=vm.runInNewContext(fs.readFileSync('web/review.js','utf8')+'\nReview')
const train=[],rows=[]
for(const [time,h,left,y,old] of JSON.parse(fs.readFileSync(0,'utf8'))){
 const day=time.slice(0,10),w=new Date(day).getUTCDay()
 const b=[1/60,1,6,24,48].filter(k=>h>=k).length,a=String(Math.min(left,31))
 ;(old?train:rows).push({day,late:!!y,keys:['*',String(b),a,b+'-'+a,b+'-'+w,a+'-'+w,b+'-'+a+'-'+w]})
}
const predict=R.fit(train),byDay=new Map()
for(const x of rows){
 x.probs=predict(x)
 const d=byDay.get(x.day)||[0,0]
 d[0]++;d[1]+=Number(x.late);byDay.set(x.day,d)
}
const report=R.replay({rows},.1,10)
const flipped=R.replay({rows:rows.map(x=>({...x,late:!x.late}))},.1,10)
const policies=report.map(({decisions,...p},i)=>{
 assert.deepEqual(decisions,flipped[i].decisions)
 const counts=new Map()
 let expected=0
 decisions.forEach((flag,j)=>{
  if(!flag)return
  const day=rows[j].day,[n,y]=byDay.get(day)
  expected+=y/n
  counts.set(day,1+(counts.get(day)||0))
 })
 assert.ok(Math.max(0,...counts.values())<=10)
 return {...p,brier:+p.brier.toFixed(6),expectedRandomHits:+expected.toFixed(2)}
})
console.log(JSON.stringify({start:rows[0].day,end:rows.at(-1).day,days:byDay.size,trainLate:train.filter(x=>x.late).length,testLate:rows.filter(x=>x.late).length,policies}))
