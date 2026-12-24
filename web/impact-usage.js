// Count user-initiated model POSTs in one tab and workspace. No prompts,
// task IDs, response content, authentication details or prices are collected.
const ImpactUsage=(()=>{
 const trials=[
  {group:'C',requests:100,inputTokens:43833,outputTokens:5981},
  {group:'B',requests:100,inputTokens:44253,outputTokens:6132}
 ]
 const channels=['assistant','PL100-A','PL100-B','PL100-C','routing']
 let pending,stats
 function reset(){
  pending=new Map()
  stats=new Map(channels.map(channel=>[channel,{channel,requests:0,succeeded:0,failed:0,metered:0,inputTokens:0,outputTokens:0}]))
 }
 reset()
 function begin(channel='assistant'){
  if(!stats.has(channel))return null
  const id={},row=stats.get(channel)
  pending.set(id,row)
  row.requests++
  return id
 }
 const count=x=>Number.isSafeInteger(x)&&x>=0&&x<1e9
 function finish(id,ok,body){
  const row=pending.get(id)
  if(!row)return
  pending.delete(id)
  row[ok?'succeeded':'failed']++
  const a=body?.inputTokens,b=body?.outputTokens
  if(count(a)&&count(b)){
   row.metered++
   row.inputTokens+=a
   row.outputTokens+=b
  }
 }
 function totals(rows){
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const requests=sum('requests'),succeeded=sum('succeeded'),failed=sum('failed'),metered=sum('metered')
  return {requests,succeeded,failed,metered,pending:requests-succeeded-failed,missing:succeeded+failed-metered,
   inputTokens:metered?sum('inputTokens'):null,outputTokens:metered?sum('outputTokens'):null,amount:null}
 }
 function report(){
  const rows=[...stats.values()]
  return {
   scope:'Assistant, PL100 and routing POSTs in this workspace and tab. Counts are partial if requests are pending or missing usage. No invoice.',
   session:totals(rows),channels:rows.map(r=>({channel:r.channel,...totals([r])})),
   history:{source:'docs/PL100-v3.md',scope:'Recorded model calls on synthetic benchmark tasks, separate from the current session.',groups:trials.map(t=>({...t})),amount:null}
  }
 }
 return {reset,begin,finish,report}
})()
