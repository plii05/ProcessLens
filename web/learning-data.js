// Historical teaching cohorts only. The packed stream retains observed-day order,
// whole-percent scores and eventual labels, but contains no original timestamps.
// Always train this demonstration with scoreOnly:true. Never activate its model.
const LearningData=(()=>{
 const defaults={boston311:[25,50],scms:[10,2],olist:[14,10]}
 function policy(id){
  if(!Object.hasOwn(defaults,id))throw RangeError('Unknown industry')
  const [threshold,cap]=defaults[id]
  return {method:'raw',threshold,cap}
 }
 function batches(id){
  const settings=policy(id)
  const m=id==='boston311'?risk_boston311:id==='scms'?risk_scms:risk_olist
  const stream=atob(m.sequence),result=[]
  const [n,late]=m.counts[3]
  if(m.id!==id||stream.length!==n*3)throw RangeError('Historical series does not match its model')
  let offset=0,positives=0,rows=[]
  function flush(){
   if(rows.length)result.push({id:'HISTORY-'+id+'-'+String(result.length+1).padStart(3,'0'),
    model:id,demo:true,policy:{...settings},rows})
   rows=[]
  }
  for(const [index,size] of m.lengths.entries()){
   if(!Number.isSafeInteger(size)||size<1||size>5000||offset+size>n)
    throw RangeError('Invalid daily history')
   if(rows.length+size>5000)flush()
   // An ordinal day, not the actual work date. All records on the day have
   // identical times. Padded IDs preserve input order even if ties sort by ID.
   const day=new Date(Date.UTC(2000,0,1+index)).toISOString().slice(0,10)
   const start=id==='scms'?day:day+'T00:00:00'
   const due=id==='boston311'?day+'T23:59:59':day
   let used=0
   for(let i=0;i<size;i++,offset++){
    const encoded=stream.charCodeAt(offset*3)
    const score=encoded&127
    if(score>100)throw RangeError('Invalid historical score')
    const status=score<settings.threshold?'routine':used<settings.cap?'review':'overflow'
    if(status==='review')used++
    const raw=score/100,observed=encoded>>>7
    positives+=observed
    rows.push({id:'H-'+id+'-'+String(offset+1).padStart(6,'0'),start,due,raw,risk:raw,status,
     outcome:observed?'late':'ontime'})
   }
  }
  flush()
  if(offset!==n||positives!==late)throw RangeError('Historical cohort totals do not match')
  return result
 }
 return {policy,batches}
})()
