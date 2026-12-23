// Pure inference. Model leaves and contributions are on the raw log-odds scale.
const IndustryEngine=(()=>{
 const sigmoid=m=>1/(1+Math.exp(-m))
 function predict(model,x){
  let margin=model.base
  for(let t of model.trees){
   while(typeof t!=='number')t=Math.fround(x[t[0]])<Math.fround(t[1])?t[3]:t[4]
   margin+=t
  }
  return sigmoid(margin)
 }
 // For a given leaf, only its path features participate in the Shapley game.
 // An unknown feature follows the training cover, a known feature the input.
 // Repeated splits must share one membership bit, even across different cuts.
 function explain(model,x){
  const path=new Map(),phi=Array(x.length).fill(0),fact=[1]
  let expected=model.base
  function visit(node){
   if(typeof node==='number'){
    const entries=[...path],n=entries.length,count=1<<n
    const values=new Float64Array(count),sizes=new Uint8Array(count)
    for(let k=fact.length;k<=n;k++)fact.push(fact[k-1]*k)
    for(let mask=0;mask<count;mask++){
     let value=node
     for(let j=0;j<n;j++){
      const known=(mask>>j)&1
      value*=entries[j][1][known]
      sizes[mask]+=known
     }
     values[mask]=value
    }
    expected+=values[0]
    for(let j=0;j<n;j++)for(let mask=0;mask<count;mask++)if(!(mask&(1<<j))){
     const k=sizes[mask]
     phi[entries[j][0]]+=(values[mask|(1<<j)]-values[mask])*fact[k]*fact[n-k-1]/fact[n]
    }
    return
   }
   const [f,cut,w,left,right]=node,prev=path.get(f),[unknown,known]=prev||[1,1]
   const takeLeft=Math.fround(x[f])<Math.fround(cut)
   path.set(f,[unknown*w,takeLeft?known:0]);visit(left)
   path.set(f,[unknown*(1-w),takeLeft?0:known]);visit(right)
   if(prev)path.set(f,prev);else path.delete(f)
  }
  model.trees.forEach(visit)
  const sums=model.groups.map(g=>g.reduce((s,index)=>s+phi[index],0))
  const margin=phi.reduce((s,v)=>s+v,expected),raw=predict(model,x)
  return {expected,phi,sums,margin,raw,risk:raw}
 }
 // UTC is just a common scale for wall-clock timestamps, with no timezone conversion.
 const dayMs=86400000
 function stamp(value,clock){
  const pattern=clock?/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/:/^\d{4}-\d\d-\d\d$/
  if(typeof value!=='string'||!pattern.test(value))throw RangeError('Invalid date format')
  const iso=(clock?value:value+'T00:00:00')+'.000Z',date=new Date(iso)
  if(!Number.isFinite(+date)||date.toISOString()!==iso)throw RangeError('Invalid date')
  return date
 }
 function vector(model,row){
  const clock=model.id==='boston311'
  if(!clock&&model.id!=='scms')throw RangeError('Unknown model')
  const start=stamp(row.start,clock),due=stamp(row.due,clock)
  if(due<start)throw RangeError('Deadline precedes start')
  const days=Math.floor(due/dayMs)-Math.floor(start/dayMs),weekday=(start.getUTCDay()+6)%7
  const features=[days,Math.log1p(days),...Array.from({length:7},(_,i)=>+(i===weekday))]
  for(const [key,levels] of Object.entries(model.categories)){
   const value=row[key]
   if(value!=='__OTHER__'&&!levels.includes(value))throw RangeError('Unknown category: '+key)
   for(const level of levels)features.push(+(value!=='__OTHER__'&&value===level))
  }
  if(clock)features.push(start.getUTCHours(),(due-start)/36e5)
  return Float32Array.from(features)
 }
 const methods=['raw','platt','isotonic']
 function calibrate(model,raw,method='raw'){
  if(!Number.isFinite(raw)||raw<0||raw>1)throw RangeError('Invalid model score')
  if(method==='raw')return raw
  if(method==='platt'){
   const [slope,intercept]=model.platt
   if(slope===0)return sigmoid(intercept)
   return sigmoid(slope*(Math.log(raw)-Math.log1p(-raw))+intercept)
  }
  if(method!=='isotonic')throw RangeError('Unknown calibration')
  const [xs,ys]=model.isotonic
  let lo=0,hi=xs.length-1
  if(raw<=xs[lo])return ys[lo]
  if(raw>=xs[hi])return ys[hi]
  while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(raw<xs[mid])hi=mid
   else lo=mid
  }
  return ys[lo]+(ys[hi]-ys[lo])*(raw-xs[lo])/(xs[hi]-xs[lo])
 }
 function validate({method,threshold,cap}){
  if(!methods.includes(method)||!Number.isInteger(threshold)||threshold<0||threshold>100||
     !Number.isSafeInteger(cap)||cap<0)throw RangeError('Invalid policy')
 }
 function queue(model,rows,settings){
  validate(settings)
  const {method,threshold,cap}=settings,ids=new Set()
  let day='',used=0
  return rows.slice().sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0).map(row=>{
   if(typeof row.id!=='string'||!row.id.trim()||ids.has(row.id))throw RangeError('Missing or duplicate ID')
   ids.add(row.id)
   const raw=predict(model,vector(model,row)),risk=calibrate(model,raw,method)
   if(day!==row.start.slice(0,10)){day=row.start.slice(0,10);used=0}
   const status=risk<threshold/100?'routine':used>=cap?'overflow':'review'
   if(status==='review')used++
   return {...row,raw,risk,status}
  })
 }
 // One byte per score per method, with the outcome in the top bit of byte zero.
 // The outcome affects only accounting after a decision, never admission to the queue.
 function replay(model,settings){
  validate(settings)
  const {method,threshold,cap,minutes,wage,loss,success}=settings
  if(![minutes,wage,loss,success].every(x=>Number.isFinite(x)&&x>=0)||
     !Number.isInteger(success)||success>100)throw RangeError('Invalid economics')
  const offset=methods.indexOf(method),bytes=atob(model.sequence)
  let i=0,alerts=0,hits=0,late=0,overflow=0,blockedLate=0
  for(const count of model.lengths){
   let used=0
   for(let j=0;j<count;j++,i+=3){
    const score=bytes.charCodeAt(i+offset)&127,y=bytes.charCodeAt(i)>>7
    late+=y
    if(score<threshold)continue
    if(used>=cap){overflow++;blockedLate+=y;continue}
    used++;alerts++;hits+=y
   }
  }
  if(i!==bytes.length)throw RangeError('Replay length mismatch')
  const hours=alerts*minutes/60,cost=hours*wage,gross=hits*loss*success/100
  return {method,threshold,cap,minutes,wage,loss,success,alerts,hits,wrong:alerts-hits,misses:late-hits,
   overflow,blockedLate,precision:alerts?hits/alerts:null,recall:late?hits/late:null,
   hours,cost,gross,net:gross-cost,breakEven:hits&&loss?cost/(hits*loss):null}
 }
 return {stamp,vector,predict,explain,calibrate,replay,queue}
})()
