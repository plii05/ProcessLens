'use strict'
const Lab=(()=>{
const gates={end:'核对末节点',hours:'检查历时',block:'拦截重复活动',spec:'核对标准路径',doc:'核对材料分派'}
const teams={
 '财务组':['发票税额错误 付款金额有差异','报销发票抬头不符 申请退款 对账','账单金额不一致 付款凭证缺失','invoice payment refund billing'],
 '质检组':['产品质量不合格 验收破损 返工','到货验收抽检不合格 包装破损','质量问题 瑕疵 退货 检测异常','quality damaged inspection defect'],
 '物流组':['物流延迟 订单未到货','快递物流丢失 运单 查询发货','配送超时 运输延误 缺货催发','delivery shipment shipping delayed'],
 '合规组':['授权文件缺失 合同过期','供应商资质材料不全 补交合同','合规审核 授权书 隐私风险','contract privacy compliance license']
}
function vector(s){
 let m=new Map()
 for(let t of s.toLowerCase().match(/[a-z]+|[\u3400-\u9fff]+/g)||[]){
 let parts=/^[a-z]/.test(t)?[t]:[...t,...Array.from(t.slice(1),(_,i)=>t.slice(i,i+2))]
 for(let k of parts)m.set(k,(m.get(k)||0)+(k.length===1?.35:1))
 }
 let l=Math.hypot(...[...m.values()].slice(0,30000))||1
 for(let [k,v] of m)m.set(k,v/l)
 return m
}
function classify(text,extra=[]){
 const input=vector(text.slice(0,8000))
 let scores=Object.entries(teams).map(([team,a])=>{
 let docs=a.concat(extra.filter(x=>x.team===team).map(x=>x.text))
 let score=Math.max(...docs.map(t=>[...vector(t)].reduce((s,[k,v])=>s+v*(input.get(k)||0),0)))
 return {team,score}
 }).sort((a,b)=>b.score-a.score)
 let best=scores[0],team=best.score<.16||best.score-scores[1].score<.035?'人工分拣':best.team
 let code=text.match(/(?:PO-\d+|(?:case_id|单号|编号)\s*[：:=]?\s*[\w-]+)/i)?.[0]||''
 return {team,score:best.score,scores,id:code.replace(/^(case_id|单号|编号)\s*[：:=]?\s*/i,''),amount:text.match(/(?:[¥￥]|金额\s*[:：]?)\s*[\d,.]+/)?.[0]||''}
}
function deviation(x,seq){
 if(seq.length>200&&seq.length!==x.a.length)return '活动总数与参考路径不同'
 let count=new Map()
 for(let {n} of x.a)count.set(n,(count.get(n)||0)+1)
 let miss=[],pos=0
 for(let n of seq){
 if(count.get(n))count.set(n,count.get(n)-1);else miss.push(n)
 if(x.a[pos]?.n===n)pos++
 }
 let extra=[...count].filter(([n,v])=>v>0).map(([n,v])=>n+(v>1?' ×'+v:''))
 return [miss.length?'缺少 '+miss.join('、'):'',extra.length?'多出 '+extra.join('、'):'',!miss.length&&!extra.length&&pos<seq.length?'顺序不同':''].filter(Boolean).join(' / ')
}
function audit(data,seq){
 const groups=new Map(),risk=new Map()
 data.list.forEach((x,i)=>{
 const key=JSON.stringify(x.a.map(e=>e.n))
 if(!groups.has(key))groups.set(key,{reason:deviation(x,seq),ids:[],sum:0})
 let g=groups.get(key);g.ids.push(i);g.sum+=x.h
 if(g.reason)risk.set(x.id,g.reason)
 })
 const ref=Array.from(groups.values()).find(g=>!g.reason)
 const base=ref?ref.sum/ref.ids.length:null
 return {risk,base,groups:[...groups.values()].map(g=>({...g,avg:g.sum/g.ids.length,delta:base===null?null:g.sum-g.ids.length*base})).sort((a,b)=>b.delta-a.delta)}
}
function reviewTeam(r,id,gate){
 if(gate==='policy')return r.policy.owner
 const doc=Object.hasOwn(r.docs||{},id)?r.docs[id]:null
 return doc||r.owners?.[gate]||'运营组'
}
// Templates and old CLI files have explicit single-end rules. Generic CSV
// imports carry a separate completion decision. Even a reordered workflow
// must not pass an unfinished case to either archive or review.
function completionReady(r){
 if(r.completion===undefined)return true
 const c=r.completion
 return c?.confirmed===true&&Array.isArray(c.ends)&&c.ends.every(v=>typeof v==='string'&&v.trim())&&
  (c.ends.length?c.allOpen===false&&c.ends[0]===r.end:c.allOpen===true)
}
function plan(data,r){
 const ready=completionReady(r)
 const ends=ready&&r.completion?new Set(r.completion.ends):null
 const risks=(r.steps.includes('spec')||r.groups?.some(g=>g.keys.includes('spec')))?audit(data,r.seq).risk:new Map()
 return data.list.map(x=>{
 const last=x.a.at(-1).n
 if(!ready||ends&&!ends.has(last))return {
  id:x.id,h:x.h,status:ready?'在途':'待确认',first:'completion',team:'—',
  reason:ready?'尚未到达完成节点':'请先确认完成条件'
 }
 let doc=Object.hasOwn(r.docs,x.id)?r.docs[x.id]:null
 let failed={end:!ends&&last!==r.end?'末节点不符':'',hours:x.h>r.hours?'历时超限':'',block:x.re?'出现重复':'',spec:risks.get(x.id),doc:r.holds&&Object.hasOwn(r.holds,x.id)?'材料风险待复核':!doc?'缺少材料':doc==='人工分拣'?'材料待分拣':''}
 let reasons=r.steps.filter(k=>failed[k]);if(r.holds&&Object.hasOwn(r.holds,x.id)&&!reasons.includes('doc'))reasons.push('doc')
 if(Object.hasOwn(r.signals||{},x.id)){failed.signal='统计异常待核查';reasons.push('signal')}
 if(r.policy){
  const special=[]
  if(x.a.some(e=>e.n===r.policy.flag))special.push(r.policy.flag)
  if(!x.a.some(e=>e.n===r.policy.required))special.push('缺少'+r.policy.required)
  if(special.length){failed.policy=special.join('、');reasons.unshift('policy')}
 }
 const checks=(r.groups||[]).filter(g=>g.keys.length&&g.keys[g.all?'every':'some'](k=>!!failed[k])).map(g=>({team:g.team,key:JSON.stringify(g),ok:false}))
 if(checks.length){failed.parallel='会签 '+checks.map(c=>c.team).join(' / ');reasons.push('parallel')}
 return {...(checks.length?{checks}:{}),id:x.id,h:x.h,status:reasons.length?'待复核':'自动归档',reason:reasons.map(k=>failed[k]).join('、'),first:reasons[0]||'',team:reasons.length?reviewTeam(r,x.id,reasons[0]):'归档库'}
 })
}
// FIFO discrete-event replay. One arrival per observed case end, one completion per review.
function queue(data,rows,staff,mins,sla){
 const free=Array(staff).fill(0),wait=[],loads=Array(staff).fill(0),start=Math.min(...data.list.map(x=>x.a.at(-1).t))
 let late=0,peak=0,ends=[],head=0
 const jobs=data.list.map((x,i)=>({t:(x.a.at(-1).t-start)/60000,i})).filter(x=>rows[x.i].reason&&rows[x.i].first!=='completion').sort((a,b)=>a.t-b.t)
 for(let {t} of jobs){
 let k=free.indexOf(Math.min(...free)),b=Math.max(t,free[k]);free[k]=b+mins;wait.push(b-t);loads[k]++
 if(b+mins-t>sla)late++
 while(head<ends.length&&ends[head]<=t)head++
 if(b>t)ends.push(b)
 peak=Math.max(peak,ends.length-head)
 }
 wait.sort((a,b)=>a-b)
 return {staff,n:jobs.length,avg:wait.reduce((s,v)=>s+v,0)/(jobs.length||1),p90:wait[Math.ceil(wait.length*.9)-1]||0,late,peak,loads}
}
function evaluate(raw,limit){
 let rows=raw.map(([id,c,s,u,out,name])=>({id,name,minutes:(Date.parse(u)-Date.parse(c))/60000,fail:out==='failure'}))
 function score(t){let passed=rows.filter(x=>x.minutes<=t),missed=passed.filter(x=>x.fail)
 return {t,auto:passed.length,miss:missed.length,review:rows.length-passed.length,missIds:missed.map(x=>x.id)}}
 return {count:rows.length,failures:rows.filter(x=>x.fail).length,policies:[...new Set([5,30,45,60,limit])].sort((a,b)=>a-b).map(score),current:score(limit)}
}
// Additive decomposition of mean case duration by adjacent activity pair.
function drivers(data,risks){
 const n=risks.size,m=data.list.length-n
 if(!m||!n)return []
 let a=new Map()
 for(let x of data.list){
  let flag=risks.has(x.id)
  for(let i=1;i<x.a.length;i++){
   let prev=x.a[i-1],next=x.a[i],key=JSON.stringify([prev.n,next.n])
   if(!a.has(key))a.set(key,{from:prev.n,to:next.n,ref:0,other:0})
   let v=a.get(key),h=(next.t-prev.t)/3600000
   if(flag)v.other+=h/n;else v.ref+=h/m
  }
 }
 return [...a.values()].map(e=>({...e,diff:e.other-e.ref})).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))
}

return {drivers,audit,plan,queue,teams,gates,classify,evaluate,reviewTeam,completionReady}
})()
if(typeof module!=='undefined')module.exports=Lab
