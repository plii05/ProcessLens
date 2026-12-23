// Prospective randomization and intention-to-treat summaries. No browser storage,
// global RNG state or references to individual records in the returned report.
const TrialCore=(()=>{
 const fail=(zh,en)=>{throw Error(typeof english!=='undefined'&&english?en:zh)}
 const z=1.959963984540054
 const divide=(v,n)=>n?v/n:null
 const validMoney=v=>Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER
 const tier=raw=>Math.min(4,Math.floor(raw*5))

 // Equal allocation, two-sided alpha=.05, 80% power, two independent proportions.
 // Inputs are fractions, and mde is the expected absolute reduction.
 function design(baseline,mde){
  if(!Number.isFinite(baseline)||!Number.isFinite(mde)||!(0<mde&&mde<baseline&&baseline<1))
   fail('最小可检测降幅应大于零且小于基准逾期率，基准逾期率须低于 100%。',
    'Require 0 < absolute reduction < baseline late rate < 100%.')
  const a=baseline,b=a-mde,p=(a+b)/2
  const se0=Math.sqrt(2*p*(1-p)),se1=Math.sqrt(a*(1-a)+b*(1-b))
  const perArm=Math.ceil(((z*se0+.8416212335729143*se1)/mde)**2)
  if(!Number.isSafeInteger(2*perArm))fail('检测幅度过小。','Detectable effect is too small.')
  return {perArm,total:2*perArm,baseline,mde,power:.8,alpha:.05}
 }

 function validateRows(rows){
  if(!Array.isArray(rows)||rows.length<2)fail('至少需要两笔记录。','At least two records are required.')
  const ids=new Set()
  for(const r of rows){
   if(typeof r?.id!=='string'||!r.id||r.id.trim()!==r.id||ids.has(r.id))
    fail('实验编号为空或重复。','Missing or duplicate case ID.')
   if(!Number.isFinite(r.raw)||r.raw<0||r.raw>1)
    fail('原始风险分数无效。','Invalid baseline score.')
   ids.add(r.id)
  }
 }
 // A fixed seed and sorted IDs remove dependence on CSV row order. Permute within
 // five fixed risk bands. Randomize which odd bands receive one extra B, keeping
 // the total as well as every band within one case of an equal split.
 function assign(rows,seed){
  validateRows(rows)
  if(!Number.isInteger(seed)||seed<1||seed>0xffffffff)
   fail('请使用 1–4294967295 之间的整数种子。','Seed must be an integer from 1 to 4294967295.')
  const bands=Array.from({length:5},()=>[])
  for(const r of rows){
   if(['arm','outcome','cost','received','damage'].some(key=>r[key]!=null))
    fail('只能在分组、干预和结果回填前随机分派。','Randomize before assignment, intervention or outcome recording.')
   bands[tier(r.raw)].push(r.id)
  }
  // Mulberry32, then Fisher–Yates. The seed is for reproducibility only.
  const next=()=>{
   seed=(seed+0x6D2B79F5)>>>0
   let v=Math.imul(seed^(seed>>>15),seed|1)
   v^=v+Math.imul(v^(v>>>7),v|61)
   return ((v^(v>>>14))>>>0)/4294967296
  }
  function shuffle(a){
   for(let i=a.length-1;i>0;i--){
    const j=Math.floor(next()*(i+1)),x=a[i]
    a[i]=a[j];a[j]=x
   }
   return a
  }
  const extra=shuffle(bands.filter(b=>b.length%2))
  const moreB=new Set(extra.slice(0,Math.floor(extra.length/2+next())))
  const allocation=new Map()
  for(const band of bands){
   const nB=Math.floor(band.length/2)+Number(moreB.has(band))
   shuffle(band.sort()).forEach((id,i)=>allocation.set(id,i<nB?'B':'A'))
  }
  return rows.map(r=>({...r,arm:allocation.get(r.id)}))
 }
 function verify(rows,seed){
  const expected=assign(rows.map(({id,raw})=>({id,raw})),seed)
  return rows.every((r,i)=>r.arm===expected[i].arm)
 }
 function summarize(rows,arm){
  const n=rows.length
  let known=0,late=0,meanRisk=0,m2=0,costN=0,sumCost=0,receivedN=0,received=0,damageN=0,sumDamage=0
  rows.forEach((r,i)=>{
   const gap=r.raw-meanRisk
   meanRisk+=gap/(i+1);m2+=gap*(r.raw-meanRisk)
   if(r.outcome!=null){known++;if(r.outcome==='late')late++}
   if(r.cost!=null){costN++;sumCost+=r.cost}
   if(r.damage!=null){damageN++;sumDamage+=r.damage}
   if(r.received!=null){receivedN++;received+=r.received}
  })
  return {n,known,missing:n-known,late,rate:divide(late,known),meanRisk,riskVariance:divide(m2,n-1),
   receivedN,received,receiptRate:divide(received,receivedN),adherence:divide(arm==='A'?receivedN-received:received,receivedN),
   costN,sumCost:costN?sumCost:null,meanCost:divide(sumCost,costN),
   damageN,sumDamage:damageN?sumDamage:null,meanDamage:divide(sumDamage,damageN)}
 }

 // Wilson intervals combined as Newcombe's unpooled difference interval.
 // Avoids the degenerate Wald interval when either arm has zero late cases.
 function wilson({rate:p,n}){
  const z2=z*z,mid=p+z2/(2*n),r=z*Math.sqrt((p*(1-p)+z2/(4*n))/n),den=1+z2/n
  return [Math.max(0,(mid-r)/den),Math.min(1,(mid+r)/den)]
 }
 function interval(a,b){
  const [al,ah]=wilson(a),[bl,bh]=wilson(b),d=a.rate-b.rate
  return [Math.max(-1,d-Math.hypot(a.rate-al,bh-b.rate)),Math.min(1,d+Math.hypot(ah-a.rate,b.rate-bl))]
 }
 // Nominal exact two-sided p against independent fair coins. The stronger
 // invariant for this blocked design is checked separately in evaluate().
 function ratioP(n,k){
  k=Math.min(k,n-k)
  if(n-2*k<=1)return 1
  let log=-n*Math.LN2
  for(let j=1;j<=k;j++)log+=Math.log((n-j+1)/j)
  let weight=1,total=1
  for(let j=k;j>0;j--){weight*=j/(n-j+1);total+=weight}
  return Math.min(1,2*Math.exp(log)*total)
 }
 // 97.5th percentiles of Student's t, rounded upward. Round Welch degrees of
 // freedom down to the next available knot to err toward a wider interval.
 const t95=[0,12.707,4.303,3.183,2.777,2.571,2.447,2.365,2.307,2.263,2.229,2.201,2.179,2.161,
  2.145,2.132,2.120,2.110,2.101,2.094,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.049,2.046,2.043]
 function critical(df){
  for(const [min,c] of [[1000,1.963],[500,1.965],[200,1.972],[120,1.980],[100,1.984],[80,1.991],[60,2.001],[40,2.022]])
   if(df>=min)return c
  return t95[Math.min(30,Math.max(1,Math.floor(df)))]
 }
 // One combined cost per unit retains the covariance between loss and expense.
 // This interval concerns a projected rollout to the same number of cases.
 function observedInterval(A,B,totalNet){
  if(A.length<2||B.length<2)return null
  function varianceOfMean(rows){
   const n=rows.length
   let mean=0,m2=0
   rows.forEach((r,i)=>{
    const x=r.damage+r.cost,d=x-mean
    mean+=d/(i+1);m2+=d*(x-mean)
   })
   return m2/(n*(n-1))
  }
  const u=varianceOfMean(A),v=varianceOfMean(B)
  if(!(u+v>0))return null
  const w=u/(u+v),df=1/(w*w/(A.length-1)+(1-w)**2/(B.length-1))
  const margin=critical(df)*Math.sqrt(u+v)*(A.length+B.length)
  return [totalNet-margin,totalNet+margin]
 }
 function evaluate(rows,{loss,fixed=0,planned=null,seed=null}={}){
  validateRows(rows)
  if(!validMoney(loss)||!validMoney(fixed))
   fail('请核对每笔逾期损失和一次性投入。','Check the assumed loss per late case and the one-time cost.')
  if(planned!==null&&(!Number.isSafeInteger(planned)||planned<2))
   fail('目标总样本量无效。','Invalid planned total.')
  const A=[],B=[],bands=[0,0,0,0,0],n=rows.length
  for(const r of rows){
   if(!['A','B'].includes(r.arm))fail('实验组别无效。','Invalid trial arm.')
   if(r.outcome!=null&&!['late','ontime'].includes(r.outcome))
    fail('结果应为 late、ontime 或留空。','Use late, ontime or a blank outcome.')
   if(r.received!=null&&![0,1].includes(r.received))
    fail('实际干预应填 0、1 或留空。','Intervention received must be 0, 1 or blank.')
   if(r.cost!=null&&!validMoney(r.cost))
    fail('实际处理成本必须是非负数。','Logged operating cost must be nonnegative.')
   if(r.damage!=null&&(!validMoney(r.damage)||r.outcome==null||r.outcome==='ontime'&&r.damage!==0))
    fail('逾期损失须非负，按时填零，结果未知时请留空。','Loss must be nonnegative, zero for on-time cases and blank for unknown outcomes.')
   if(r.arm==='A'){A.push(r);bands[tier(r.raw)]++}
   else{B.push(r);bands[tier(r.raw)]--}
  }
  if(!A.length||!B.length)fail('对照和干预两组都需要样本。','Both trial arms must contain cases.')
  const a=summarize(A,'A'),b=summarize(B,'B')
  const complete=!(a.missing+b.missing),costs=a.costN+b.costN===n,damages=a.damageN+b.damageN===n
  const delta=complete?a.rate-b.rate:null,ci=complete?interval(a,b):null
  // Worst and best possible A-B over every labeling of unobserved outcomes.
  const bounds=[a.late/a.n-(b.late+b.missing)/b.n,(a.late+a.missing)/a.n-b.late/b.n]
  const srm=ratioP(n,a.n)
  const sd=a.n>1&&b.n>1?Math.sqrt((a.riskVariance+b.riskVariance)/2):null
  const gap=b.meanRisk-a.meanRisk,smd=sd?gap/sd:gap===0?0:null
  const flags=[]
  if(!complete)flags.push('missing')
  if(planned!=null&&(n<planned||Math.min(a.n,b.n)<Math.floor(planned/2)))flags.push('underpowered')
  if(Math.min(a.n,b.n)<30)flags.push('small')
  if(Math.abs(a.n-b.n)>1||bands.some(v=>Math.abs(v)>1)||(seed!=null&&!verify(rows,seed)))flags.push('allocation')
  if(smd===null||Math.abs(smd)>=.1)flags.push('imbalance')
  const ready=!flags.length
  if(a.receivedN+b.receivedN<n)flags.push('receipt')
  if(a.received>0||b.received<b.receivedN)flags.push('crossover')
  if(!costs)flags.push('cost')
  if(!damages)flags.push('damage')

  // All incremental effects are per assigned case (B vs A), even when people
  // decline treatment. Fixed cost is charged once for a full n-case rollout.
  const incrementalCost=costs?b.meanCost-a.meanCost:null
  const netAt=d=>(d*loss-incrementalCost)*n-fixed
  const totalNet=complete&&costs?netAt(delta):null
  const economics={loss,fixed,incrementalCost,ready:ready&&costs,totalNet,
   meanNet:totalNet===null?null:totalNet/n,ci:totalNet===null?null:ci.map(netAt),
   breakEven:delta>0&&costs?Math.max(0,incrementalCost+fixed/n)/delta:null,observed:null}
  if(complete&&costs&&damages){
   const avoidedLoss=a.meanDamage-b.meanDamage
   const net=(avoidedLoss-incrementalCost)*n-fixed
   economics.observed={avoidedLoss,meanNet:net/n,totalNet:net,ci:observedInterval(A,B,net)}
  }
  return {n,planned,a,b,complete,ready,flags,delta,ci,bounds,srm,smd,economics}
 }
 return {design,assign,verify,evaluate}
})()
if(typeof module!=='undefined')module.exports=TrialCore
