// Fixed-volume policies. Only training outcomes inform scoring or offer choice.
// Test cell sizes define the target mix. Estimate the expected result of a
// random draw within each selected stratum, never individual counterfactuals.
const TargetingCore=(()=>{
 const defaults={coverage:25,margin:30,cost:0.05,fixed:0,offer:'learned'}
 const sum=(a,f=x=>x)=>a.reduce((s,x)=>s+f(x),0)
 const keys=['lift','propensity','random']
 const valid=(v,m)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=m
 function parameters(inputs={}){
  const {coverage,margin,cost,fixed,offer}={...defaults,...inputs}
  if(!Number.isInteger(coverage)||!valid(coverage,100)||!valid(margin,100)||!valid(cost,1000)||
   !valid(fixed,1e7)||!['learned','B','C'].includes(offer))throw Error('Invalid campaign settings')
  return {coverage,margin,cost,fixed,offer}
 }
 function train(groups,offer){
  const cells=Object.values(groups)
  const rates=[0,1,2].map(j=>sum(cells,g=>g.train[j][1])/sum(cells,g=>g.train[j][0]))
  const best=r=>offer==='learned'?(r[1]>=r[2]?1:2):offer==='B'?1:2
  const strata=Object.entries(groups).map(([id,g])=>{
   const fit=g.train.map(([n,e],j)=>(e+500*rates[j])/(n+500))
   const arm=best(fit)
   return {id,fit,arm,base:fit[0],gain:fit[arm]-fit[0],size:sum(g.test,x=>x[0])}
  })
  return {strata,common:best(rates),training:sum(cells,g=>sum(g.train,a=>a[0]))}
 }
 function allocate(model,type,slots,n){
  const score=type==='lift'?'gain':'base'
  let left=slots
  return model.strata.slice().sort((a,b)=>b[score]-a[score]||a.id.localeCompare(b.id)).map(g=>{
   const units=type==='random'?g.size*slots/n:Math.min(g.size,left)
   if(type!=='random')left-=units
   const j=type==='lift'?g.arm:model.common
   const weight=[-units,0,0]
   weight[j]=units
   return {...g,units,send:j,weight}
  })
 }
 const interval=(value,variance)=>{
  const w=1.959963984540054*Math.sqrt(Math.max(0,variance))
  return {value,low:value-w,high:value+w}
 }
 function contrast(groups,plan,other=null){
  let buyers=0,sales=0,vb=0,vs=0
  for(const g of plan){
   const prev=other?.find(x=>x.id===g.id)
   groups[g.id].test.forEach(([n,e,cents,squared],j)=>{
    const w=g.weight[j]-(prev?.weight[j]||0)
    const p=e/n
    buyers+=w*p
    sales+=w*cents/n/100
    vb+=w*w*p*(1-p)/(n-1)
    vs+=w*w*(squared-cents*cents/n)/(n*(n-1)*10000)
   })
  }
  return {buyers:interval(buyers,vb),sales:interval(sales,vs)}
 }
 function evaluate(data,inputs){
  const settings=parameters(inputs)
  const {coverage,margin,cost,fixed,offer}=settings,model=train(data.groups,offer)
  const n=sum(model.strata,g=>g.size),slots=Math.round(n*coverage/100)
  const spend=slots?slots*cost+fixed:0
  const plans=Object.fromEntries(keys.map(k=>[k,allocate(model,k,slots,n)]))
  const policies=keys.map(id=>{
   const plan=plans[id],result=contrast(data.groups,plan)
   const net=Object.fromEntries(Object.entries(result.sales).map(([k,s])=>[k,s*margin/100-spend]))
   return {id,...result,net,roi:spend?net.value/spend:null,
    breakEven:slots?(result.sales.value*margin/100-fixed)/slots:null,
    allocations:plan.map(({weight,...g})=>g)}
  })
  const comparisons=['random','propensity'].map(id=>({against:id,...contrast(data.groups,plans.lift,plans[id])}))
  return {settings,training:model.training,n,slots,spend,common:model.common,policies,comparisons,
   reference:coverage===25&&offer==='learned'}
 }
 return {evaluate,parameters,defaults:Object.freeze(defaults)}
})()
if(typeof module!=='undefined')module.exports=TargetingCore
