// Clock times have no timezone. Use a common UTC scale without shifting the source.
const Study=(()=>{
 const cache=new Map()
 function log(clean){
  const seen=new Set(),rows=[]
  for(const [id,a,t] of ticketData){
   const k=[id,a,t].join(',')
   if(clean&&seen.has(k))continue
   seen.add(k);rows.push([String(id),'A'+a,new Date(t*1000).toISOString()])
  }
  return mine(rows)
 }
 function stats(rows,field){
  const hits=rows.filter(x=>x[field]&&x.late).length
  const alerts=rows.filter(x=>x[field]).length,late=rows.filter(x=>x.late).length
  return {alerts,hits,falseAlarms:alerts-hits,misses:late-hits,precision:alerts?hits/alerts:null,recall:late?hits/late:null}
 }
 // Resample complete start days, retaining paired errors and weighting by ticket count.
 function pairedError(rows,base){
  const days=new Map()
  for(const x of rows){
   const a=days.get(x.start_day)||[0,0]
   a[0]+=Math.abs(x.pred-x.remaining)-Math.abs(base-x.remaining)
   a[1]++;days.set(x.start_day,a)
  }
  const blocks=[...days.values()],samples=[]
  let seed=281
  for(let b=0;b<2000;b++){
   let total=0,n=0
   for(let i=0;i<blocks.length;i++){
    seed=seed*16807%2147483647
    const [err,size]=blocks[Math.floor(seed/2147483647*blocks.length)]
    total+=err;n+=size
   }
   samples.push(total/n)
  }
  samples.sort((a,b)=>a-b)
  return {days:blocks.length,draws:samples.length,low:samples[49],high:samples[1949]}
 }
 function analyze(clean=true,deadline=72){
  const k=String(clean)+deadline
  if(cache.has(k))return cache.get(k)
  const data=log(clean),s=Science.split(data)
  // Use only tickets with an observed second event other than A6. Skip already-breached cases for early warnings.
  const eligible=x=>x.a.length>=2&&x.a[1].n!=='A6'&&(x.a[1].t-x.a[0].t)<deadline*36e5
  const train=s.train.filter(eligible),test=s.test.filter(eligible)
  const quant=(a,q)=>a[Math.ceil(a.length*q)-1]
  const global=train.map(x=>x.h).sort((a,b)=>a-b)
  const start=x=>(x.a[1].t-x.a[0].t)/36e5
  const times=train.map(start).sort((a,b)=>a-b)
  const bins=[.25,.5,.75].map(q=>quant(times,q))
  const groups=new Map()
  function keys(x){return [x.a[0].n+'-'+x.a[1].n+'-'+bins.filter(b=>start(x)>b).length,x.a[1].n,'all']}
  for(const x of train)for(const key of keys(x)){
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(x.h-start(x))
  }
  for(const a of groups.values())a.sort((a,b)=>a-b)
  const risks=new Map()
  for(const [key,a] of groups){
   risks.set(key,{total:a.length,late:0})
  }
  for(const r of train)if(r.h>deadline)for(const key of keys(r))risks.get(key).late++
  const rows=test.map(x=>{
   const bucket=keys(x).find(key=>groups.get(key)?.length>=20),a=groups.get(bucket)
   const elapsed=start(x),remaining=x.h-elapsed,pred=quant(a,.5)
   const risk=risks.get(bucket).late/a.length
   return {deadline_h:deadline,deduplicated:clean,start_day:new Date(x.a[0].t).toISOString().slice(0,10),baseline_h:quant(groups.get('all'),.5),risk,flag:risk>=.60,id:x.id,second:x.a[1].n,elapsed,remaining,bucket,n:a.length,pred,late:x.h>deadline,
   naive:elapsed+quant(groups.get('all'),.5)>deadline,p50:elapsed+pred>deadline,p75:elapsed+quant(a,.75)>deadline,p90:elapsed+quant(a,.9)>deadline}
  })
  const base=quant(groups.get('all'),.5)
  const mae=mean(rows.map(r=>Math.abs(r.pred-r.remaining))),baseline=mean(rows.map(r=>Math.abs(base-r.remaining)))
  const result={interval:pairedError(rows,base),clean,deadline,events:data.rows.length,cases:data.list.length,variants:data.paths.length,cut:new Date(s.cut).toISOString().slice(0,10),cutTime:new Date(s.cut).toISOString(),trainAll:s.train.length,testAll:s.test.length,purged:s.purged,train:train.length,test:test.length,earlyClosed:s.test.filter(x=>x.a.length<2||x.a[1].n==='A6').length,late:rows.filter(r=>r.late).length,mae,baseline,base,median:quant(global,.5),policies:['naive','p50','p75','p90','flag'].map(key=>({key,...stats(rows,key)})),rows}
  cache.set(k,result);return result
 }
 return {analyze,log}
})()
