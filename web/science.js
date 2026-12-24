// Numerical routines. Time is UTC milliseconds internally, with user-facing hours or minutes.
const Science=(()=>{
 const sorted=a=>[...a].sort((a,b)=>a-b)
 const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0
 const quant=(a,p)=>a.length?a[Math.max(0,Math.ceil(a.length*p)-1)]:0
 const med=a=>quant(sorted(a),.5)
 function rng(seed=47){return ()=>{seed=seed*16807%2147483647;return seed/2147483647}}
 function group(m,k,v){if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
 const hours=(a,b)=>(a.t-b.t)/36e5
 // Timestamp split with embargo. The model sees only training outcomes known by the cutoff.
 function split(data){
  const list=data.list.map((x,i)=>({...x,i})).sort((a,b)=>a.a[0].t-b.a[0].t)
  if(list.length<15)return null
  const cut=list[Math.floor(.7*list.length)].a[0].t
  const train=list.filter(x=>x.a.at(-1).t<cut),test=list.filter(x=>x.a[0].t>=cut)
  if(train.length<8||test.length<3)return null
  return {cut,train,test,purged:list.length-train.length-test.length}
 }
 function forecast(data,step,deadline,alertQ=.5){
  const s=split(data)
  if(!s)return null
  const feature=x=>{
   const a=x.a
   if(a.length<=step)return null
   const elapsed=hours(a[step-1],a[0])
   return {i:x.i,id:x.id,node:a[step-1].n,prefix:JSON.stringify(a.slice(0,step).map(e=>e.n)),elapsed,
    target:hours(a.at(-1),a[step-1])}
  }
  const train=s.train.map(feature).filter(Boolean),test=s.test.map(feature).filter(Boolean)
  if(train.length<8||!test.length)return null
  const buckets=new Map(),byActivity=new Map(),elapsed=sorted(train.map(x=>x.elapsed))
  const bounds=[.25,.5,.75].map(q=>quant(elapsed,q))
  const key=x=>JSON.stringify([x.prefix,bounds.filter(b=>x.elapsed>b).length])
  for(const t of train){
   group(buckets,key(t),t.target);group(buckets,t.prefix,t.target);group(byActivity,t.node,t.target)
  }
  for(const m of [buckets,byActivity])for(let [k,a] of m)m.set(k,sorted(a))
  const all=sorted(train.map(x=>x.target)),base=quant(all,.5)
  function predict(node,prefix,elapsed){
    const options=[[buckets.get(key({prefix,elapsed})),'路径与历时'],[buckets.get(prefix),'路径'],[byActivity.get(node),'当前环节'],[all,'全局']]
    const [a,source]=options.find(([samples])=>samples?.length>=5)
    const pred=quant(a,.5)
    return {pred,lo:quant(a,.1),hi:quant(a,.9),source,n:a.length,upper:quant(a,.75),alertTime:quant(a,alertQ),late:elapsed+quant(a,alertQ)>deadline}
  }
  const rows=test.map(({id,i,node,prefix,elapsed,target})=>{
    const r=predict(node,prefix,elapsed)
    const same=byActivity.get(node),simple=same?.length>=5?quant(same,.5):base
    return {id,i,node,elapsed,target,simple,...r,error:Math.abs(r.pred-target),actualLate:elapsed+target>deadline}
  })
  const mae=avg(rows.map(x=>x.error)),baseMAE=avg(rows.map(x=>Math.abs(base-x.target)))
  const simpleMAE=avg(rows.map(x=>Math.abs(x.simple-x.target)))
  const warnings=['pred','upper','hi'].map((field,i)=>{
    const positives=rows.filter(x=>x.elapsed+x[field]>deadline)
    const actual=rows.filter(x=>x.actualLate).length,hits=positives.filter(x=>x.actualLate).length
    return {q:[.5,.75,.9][i],alerts:positives.length,hits,falseAlarms:positives.length-hits,misses:actual-hits}
  })
  const result={alertQ,warnings,simpleMAE,cut:s.cut,step,purged:s.purged,train:train.length,test:rows.length,excluded:s.test.length-rows.length,mae,baseMAE,base,
    rmse:Math.sqrt(avg(rows.map(x=>x.error**2))),coverage:avg(rows.map(x=>Number(x.lo<=x.target&&x.target<=x.hi))),
    late:rows.filter(x=>x.late).length,trueLate:rows.filter(x=>x.actualLate).length,hits:rows.filter(x=>x.late&&x.actualLate).length,rows}
  result.predict=(path,h)=>predict(path.at(-1),JSON.stringify(path),h)
  return result
 }
 // Detect atypically long transitions and previously unseen transitions on held-out traces.
 function detect(data,z,truth){
  const s=split(data)
  if(!s)return null
  const edges=new Map(),labels=new Map(truth||[])
  function walk(x,fn){for(let i=1;i<x.a.length;i++){
    const a=x.a[i-1],b=x.a[i];fn(JSON.stringify([a.n,b.n]),hours(b,a),a.n,b.n)
  }}
  for(let x of s.train)walk(x,(k,h)=>group(edges,k,h))
  const stats=new Map()
  for(let [k,a] of edges){
   const center=med(a),mad=med(a.map(h=>Math.abs(h-center)))
   stats.set(k,{center,n:a.length,scale:Math.max(.001,center*.05,1.4826*mad)})
  }
  let rows=s.test.map(x=>{
   const flags=[]
   walk(x,(k,h,from,to)=>{
     const a=stats.get(k)
     if(!a)flags.push({from,to,h,kind:'新流转',n:0})
     else if(a.n>=5&&(h-a.center)/a.scale>=z)flags.push({from,to,h,kind:'长间隔',score:(h-a.center)/a.scale,...a})
   })
   return {i:x.i,id:x.id,flags,label:labels.get(x.id)||'',score:Math.max(0,...flags.map(f=>f.score||0))}
  }).sort((a,b)=>b.score-a.score||b.flags.length-a.flags.length)
  const marked=rows.filter(x=>x.flags.length),actual=rows.filter(x=>x.label),tp=marked.filter(x=>x.label).length
  return {cut:s.cut,train:s.train.length,purged:s.purged,test:rows.length,z,detected:marked.length,labels:truth?actual.length:null,tp,rows}
 }
 function bootstrap(days){
  if(days.length<3)return null
  const random=rng(95),means=[]
  for(let b=0;b<500;b++){
    let n=0,total=0
    for(let j=0;j<days.length;j++){let a=days[Math.floor(random()*days.length)];total+=a.sum;n+=a.n}
    means.push(total/n)
  }
  means.sort((a,b)=>a-b)
  return [quant(means,.025),quant(means,.975)]
 }
 function jobs(data,rows,opt){
  const start=Math.min(...data.list.map(x=>x.a.at(-1).t))
  return data.list.flatMap((x,i)=>{
    const r=rows[i]
    if(!r.reason||r.first==='completion')return []
    const arrival=x.a.at(-1).t,urgent=['policy','end','doc'].includes(r.first)
    const service=opt.service*(x.re?1.5:1)*(r.first==='policy'?1.25:1)
    const t=(arrival-start)/60000/opt.load
    return [{i,id:x.id,t,service,urgent,due:t+opt.sla*(urgent?.6:1),day:Math.floor(arrival/86400000)}]
  }).sort((a,b)=>a.t-b.t||a.i-b.i)
 }
 // Non-preemptive dispatch, with a priority heap containing only released jobs.
 function dispatch(list,m,policy){
  const free=Array(m).fill(0),heap=[],rows=[]
  const priority=x=>policy==='short'?x.service:policy==='due'?x.due:x.t
  const cmp=(a,b)=>priority(a)-priority(b)||a.t-b.t||a.i-b.i
  function push(x){
   let i=heap.length;heap.push(x)
   while(i){const p=(i-1)>>1;if(cmp(heap[p],x)<=0)break;heap[i]=heap[p];i=p}
   heap[i]=x
  }
  function pop(){
   const top=heap[0],x=heap.pop()
   if(heap.length){
    let i=0
    while(2*i+1<heap.length){
     let j=2*i+1
     if(j+1<heap.length&&cmp(heap[j+1],heap[j])<0)j++
     if(cmp(heap[j],x)>=0)break
     heap[i]=heap[j];i=j
    }
    heap[i]=x
   }
   return top
  }
  let at=0,clock=0
  while(at<list.length||heap.length){
   const slot=free.indexOf(Math.min(...free)),t=Math.max(clock,free[slot],heap.length?0:list[at].t)
   clock=t
   while(at<list.length&&list[at].t<=t)push(list[at++])
   const x=pop(),end=t+x.service
   free[slot]=end
   rows.push({...x,worker:slot+1,start:t,wait:t-x.t,end,late:end>x.due})
  }
  const waits=sorted(rows.map(x=>x.wait)),late=rows.filter(x=>x.late)
  return {m,policy,n:rows.length,late:late.length,urgentLate:late.filter(x=>x.urgent).length,avg:avg(waits),p90:quant(waits,.9),max:waits.at(-1)||0,rows}
 }
 function optimize(data,rows,opt){
   const list=jobs(data,rows,opt)
   if(!list.length)return null
   const plans=[]
   for(let m=1;m<=opt.cap;m++)for(let policy of ['fifo','due','short']){
     const {rows:ignore,...p}=dispatch(list,m,policy)
     plans.push({...p,pass:p.late*100<=opt.target*p.n})
   }
   const quality=(a,b)=>a.late-b.late||a.urgentLate-b.urgentLate||a.avg-b.avg||a.m-b.m
   const feasible=plans.filter(p=>p.pass)
   const pick=feasible.length?feasible.sort((a,b)=>a.m-b.m||quality(a,b))[0]:[...plans].sort(quality)[0]
   const base=dispatch(list,opt.base,'fifo'),best=dispatch(list,pick.m,pick.policy)
   const original=new Map(base.rows.map(x=>[x.i,x])),clusters=new Map()
   const pairs=best.rows.map(x=>{
     const a=original.get(x.i)
     let g=clusters.get(x.day)||{n:0,sum:0}
     g.sum+=a.wait-x.wait;g.n++;clusters.set(x.day,g)
     return {id:x.id,day:x.day,urgent:x.urgent,arrival:x.t,worker:x.worker,service:x.service,waitA:a.wait,waitB:x.wait,lateA:a.late,lateB:x.late}
   })
   return {opt,plans,pick,baseline:plans.find(p=>p.m===opt.base&&p.policy==='fifo'),pairs,days:clusters.size,interval:bootstrap([...clusters.values()])}
 }
 // Independent two-arm experiment, one outcome per experimental unit.
 function experiment(rows){
   const a=[],b=[],ids=new Set()
   if(!rows.length||rows.length>10000)throw Error('请提供 1 至 10000 个实验单元')
   for(let [id,g,v] of rows){
    if(!id||ids.has(id))throw Error('实验单元编号须非空且唯一')
    if(!['A','B'].includes(g)||!String(v).trim()||!Number.isFinite(+v)||+v<0||+v>1e9)throw Error('组别必须为 A 或 B，历时须为非负数')
    ids.add(id);(g==='A'?a:b).push(+v)
   }
   if(Math.min(a.length,b.length)<5)throw Error('每组至少 5 个独立单元')
   const random=rng(319),pool=a.concat(b),diff=avg(b)-avg(a),boot=[]
   let extreme=0
   function sample(v){let s=0;for(let i=0;i<v.length;i++)s+=v[Math.floor(random()*v.length)];return s/v.length}
   for(let i=0;i<999;i++){
     boot.push(sample(b)-sample(a))
     for(let j=pool.length-1;j>0;j--){let k=Math.floor(random()*(j+1));[pool[j],pool[k]]=[pool[k],pool[j]]}
     if(Math.abs(avg(pool.slice(a.length))-avg(pool.slice(0,a.length)))>=Math.abs(diff)-1e-10)extreme++
   }
   boot.sort((x,y)=>x-y)
   return {nA:a.length,nB:b.length,a:avg(a),b:avg(b),diff,interval:[quant(boot,.025),quant(boot,.975)],p:(extreme+1)/1000}
 }
function demoTrial(){
 let seed=831
 const r=()=>{seed=seed*16807%2147483647;return seed/2147483647}
 const a=Array.from({length:200},(_,i)=>i<100?'A':'B')
 for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a.map((g,i)=>['unit-'+(i+1),g,(8+18*r()+6*r()-(g==='B'?2.5:0)).toFixed(3)])
}
 return {demoTrial,split,forecast,detect,dispatch,optimize,experiment}
})()
if(typeof module!=='undefined')module.exports=Science
