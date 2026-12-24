// Trial-only value bridge. No projection settings, identities or activity text
// enter financial calculations. The supplement contains *arm totals*, in the
// trial currency, for the same time window as the observed losses and costs.
const ValueCore=(()=>{
 const fields=Object.freeze(['revenue','cogs','repayment','refund','reversal','statement'])
 const arms=['A','B']
 const cents=x=>Math.round(x*100)
 const exactKeys=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).every(k=>keys.includes(k))
 function requireValid(ok){
  if(!ok)throw Error(typeof english!=='undefined'&&english?'Invalid settlement. Check both arms and use nonnegative amounts with at most two decimal places.':
   '请核对两组结算数据，金额应为非负数，最多两位小数。')
 }
 function normalize(input){
  if(input==null)return null
  requireValid(exactKeys(input,['A','B','settled','basis'])&&Object.hasOwn(input,'settled')&&
   typeof input.settled==='boolean')
  const basis=Object.hasOwn(input,'basis')?input.basis:null
  requireValid(basis==null||typeof basis==='string'&&/^[a-f0-9]{16}$/.test(basis))
  const out={settled:input.settled,basis:basis??null}
  for(const arm of arms){
   requireValid(Object.hasOwn(input,arm)&&exactKeys(input[arm],fields))
   out[arm]={}
   for(const field of fields){
    requireValid(Object.hasOwn(input[arm],field))
    const x=input[arm][field]
    requireValid(x===null||Number.isFinite(x)&&x>=0&&x<=1e12&&cents(x)/100===x)
    out[arm][field]=x
   }
  }
  return out
 }

 // Local change detector only, not an authentication token. Keying by the
 // original assignment keeps a sort or a new rollout budget from invalidating
 // settlement. A correction invalidates it even if the old amount returns.
 function evidenceKey(batch){
  let x=0x811c9dc5,y=0x9e3779b9
  function add(v){
   const text=JSON.stringify(v)
   for(let i=0;i<text.length;i++){
    const code=text.charCodeAt(i)
    x=Math.imul(x^code,16777619)
    y=Math.imul(y^code,0x5bd1e995)
    y^=y>>>15
   }
  }
  const t=batch.trial,e=t?.execution
  add([t?.seed,t?.planned,e?.created,e?.actualFixed,e?.history?.length,batch.rows.length])
  const entries=batch.rows.slice().sort((a,b)=>a.id===b.id?0:a.id<b.id?-1:1)
  for(const r of entries){
   const task=r.intervention
   add([r.id,r.arm,r.raw,r.received,r.outcome,r.cost,r.damage,r.executionVersion,
    r.visibleAt,r.receiptAt,r.outcomeHistory?.length,r.trialHistory?.length,
    task?.state,task?.version,task?.at,task?.cloudVersion])
  }
  return [x,y].map(v=>(v>>>0).toString(16).padStart(8,'0')).join('')
 }

 // The statement is a separate net-sales control total. A refund and a
 // reversal must refer to distinct original sales. Neither appears in damage
 // or processing expense. Principal payments are informational cash flow.
 function reconcile(batch,raw){
  let finance
  const gaps={A:null,B:null},missing=[]
  try{finance=normalize(raw)}catch{return {state:'invalid',finance:null,missing,gaps}}
  const result=state=>({state,finance,missing,gaps})
  if(!finance)return result('none')
  for(const arm of arms){
   const a=finance[arm]
   for(const k of fields)if(a[k]==null)missing.push(arm+'.'+k)
   if([a.revenue,a.refund,a.reversal,a.statement].every(v=>v!==null))
    gaps[arm]=(cents(a.revenue)-cents(a.refund)-cents(a.reversal)-cents(a.statement))/100
  }
  if(finance.settled&&finance.basis!==evidenceKey(batch))return result('stale')
  if(arms.some(k=>gaps[k]!==null&&gaps[k]!==0))return result('mismatch')
  if(missing.length)return result('incomplete')
  return result(finance.settled?'matched':'pending')
 }

 function measure(s,m,finance){
  if(!s.reconciled||!s.estimate)return null
  const q=s.estimate,fixed=s.actual.fixed
  // Compare at B's assigned volume, not the number of successful actions.
  // Preserve cents until scaling, even for large totals and unequal groups.
  const na=BigInt(m.a.n),nb=BigInt(m.b.n)
  const diff=k=>BigInt(cents(finance.B[k]))*na-BigInt(cents(finance.A[k]))*nb
  const amount=x=>Number(x)/Number(na)/100
  const part=k=>finance?amount(diff(k)):null
  const contribution=finance?amount(diff('revenue')-diff('cogs')-diff('refund')-diff('reversal')):null
  const change=contribution??0
  const value=q.avoidedLoss+change,spend=q.incrementalSpend
  const totalNet=q.totalNet+change,ci=q.ci?.map(v=>v+change)??null
  // Supplemental arm totals have no per-case variance or covariance. Shift
  // the original Welch interval conditionally, and hold spend fixed for ROI.
  const conditional=!!finance&&arms.some(a=>['revenue','cogs','refund','reversal'].some(k=>finance[a][k]>0))
  const margin=value-q.incrementalCost
  const minCases=margin>0?fixed*q.volume/margin:null
  const required=minCases===null?null:Math.max(1,Math.ceil(minCases-Number.EPSILON*Math.abs(minCases)*4))
  const breakEvenVolume=Number.isSafeInteger(required)?required:fixed===0&&margin===0?1:null
  return {...q,fixed,revenue:part('revenue'),cogs:part('cogs'),refund:part('refund'),
   reversal:part('reversal'),repayment:part('repayment'),contribution,value,conditional,
   totalNet,ci,perAssigned:totalNet/q.volume,roi:spend>0?totalNet/spend:null,
   roiCi:spend>0&&ci?ci.map(v=>v/spend):null,
   breakEvenPer:Math.max(0,(spend-change)/q.volume),breakEvenVolume}
 }

 // Only the point estimate moves. No simulated figure can alter a decision.
 function scenario(q,{valuePct=100,costPct=100}={}){
  if(!q||![valuePct,costPct].every(x=>Number.isFinite(x)&&x>=0&&x<=500))return null
  const value=q.value*(valuePct/100),incrementalCost=q.incrementalCost*(costPct/100)
  const incrementalSpend=costPct===100?q.incrementalSpend:incrementalCost+q.fixed
  const totalNet=valuePct===100&&costPct===100?q.totalNet:value-incrementalSpend
  return {value,incrementalCost,incrementalSpend,totalNet,
   roi:incrementalSpend>0?totalNet/incrementalSpend:null,perAssigned:totalNet/q.volume}
 }

 function evaluate(batch,m,s,finance=batch.trial?.execution?.finance){
  const rec=reconcile(batch,finance)
  const base=measure(s,m,null)
  const adjusted=rec.state==='matched'?measure(s,m,rec.finance):null
  const simulated=!!(batch.demo||s.simulated)
  const result=(decision,reason)=>({...rec,base,adjusted,simulated,decision,reason})
  if(!base)return result('reconcile','records')
  if(!adjusted)return result('reconcile','settlement')
  if(simulated)return result('monitor','demo')
  if(!m.ready)return result('monitor','sample')
  if(m.ci&&m.ci[1]<0)return result('stop','quality')
  if(!base.ci||!adjusted.ci||!m.ci)return result('monitor','interval')
  // Aggregate-only adjustments must never independently trigger expansion
  // or termination. Both scopes must agree, and quality must improve.
  if(base.ci[1]<0&&adjusted.ci[1]<0)return result('stop','negative')
  if(base.ci[0]>0&&adjusted.ci[0]>0){
   if(m.ci[0]<=0)return result('monitor','quality')
   // Keep the full assignment contrast, but do not recommend scaling an
   // action that the assigned group received no more often than controls.
   if(s.execution.treated*m.a.n<=s.execution.controlTreated*m.b.n)
    return result('monitor','execution')
   return result('expand','positive')
  }
  return result('monitor','crossing')
 }
 return {fields,normalize,evidenceKey,evaluate,scenario}
})()
if(typeof module!=='undefined')module.exports=ValueCore
