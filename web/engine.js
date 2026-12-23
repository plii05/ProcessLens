function demo(){
 const a=[];let seed=903;function rng(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=1;i<=240;i++){
 let t=Date.UTC(2026,10,1)+Math.floor(rng()*25*86400)*1000;
 let add=(name,h=0)=>{t+=Math.round(h*3600)*1000;a.push(['PO-'+(1200+i),name,new Date(t).toISOString()])}
 add('采购申请');add('主管审批',1+rng()*6);if(i%5===0)add('财务复核',5+10*rng());add('确认订单',1+rng()*3);add('到货验收',12+rng()*28);if(i%6===0){add('补交材料',rng()*8+1);add('到货验收',rng()*12+2)}add('完成入库',.3+2*rng())
 }return a
}
function csv(s,fields=['case_id','activity','timestamp']){
 // Quotes may only wrap a whole field. Never silently alter an activity or ID.
 if(typeof s!=='string'||/[\x00\uFFFD]/.test(s))throw Error('请使用有效的 UTF-8 CSV 文件')
 const out=[]
 let row=[],v='',quoted=false,closed=false
 s=s.replace(/^\uFEFF/,'')
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(quoted){
   if(c!=='"')v+=c
   else if(s[i+1]==='"'){v+='"';i++}
   else{quoted=false;closed=true}
  }else if(c===','||c==='\n'||c==='\r'){
   row.push(v.trim());v='';closed=false
   if(c!==','){
    if(row.length>1||row[0])out.push(row)
    row=[]
    if(c==='\r'&&s[i+1]==='\n')i++
   }
  }else if(c==='"'&&!v&&!closed)quoted=true
  else if(c==='"'||closed)throw Error('CSV 引号位置错误 · '+(out.length+1))
  else v+=c
 }
 if(quoted)throw Error('引号未闭合')
 row.push(v.trim())
 if(row.length>1||row[0])out.push(row)
 let head=out.shift()||[],ix=fields.map(k=>head.indexOf(k));if(head.includes('')||ix.includes(-1))throw Error('请检查 CSV 表头')
 if(new Set(head).size!==head.length||new Set(fields).size!==fields.length)throw Error('CSV 列名或映射重复')
 return out.map((r,j)=>{
  if(r.length!==head.length)throw Error('CSV 数据行列数不符 · '+(j+1))
  return ix.map(i=>r[i])
 })
}
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length
// Validate the written date before applying its offset. Date.parse alone rolls
// impossible days into the following month, e.g. February 30 becomes March 2.
function eventMillis(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/.test(value))return NaN
 const day=value.slice(0,10),midnight=Date.parse(day+'T00:00:00Z')
 if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==day)return NaN
 const iso=value.replace(' ','T').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')
 return Date.parse(iso)
}
function mine(rows){
 if(!rows.length||rows.length>50000)throw Error('请导入 1 至 50,000 条事件')
 let cases=new Map(),nodes=new Map(),edges=new Map(),paths=new Map(),repeat=0
 rows.forEach(([id,n,time],i)=>{const t=eventMillis(time);if(!id||!n||!Number.isFinite(t))throw Error('第 '+(i+1)+' 条事件缺少有效编号、活动或时间')
 if(!cases.has(id))cases.set(id,[]);cases.get(id).push({n,t})})
 let list=Array.from(cases,([id,a])=>{a.sort((x,y)=>x.t-y.t);let seen=new Set(),seq=a.map(x=>x.n),k=JSON.stringify(seq)
 if(!paths.has(k))paths.set(k,{seq,count:0});paths.get(k).count++
 a.forEach(({n,t},i)=>{if(!nodes.has(n))nodes.set(n,{n,count:0,unique:0,pos:0});let node=nodes.get(n);node.count++;if(!seen.has(n)){node.unique++;node.pos+=i/Math.max(1,a.length-1)}seen.add(n)
 if(i){let from=a[i-1].n,key=JSON.stringify([from,n]);if(!edges.has(key))edges.set(key,{from,to:n,h:[]});edges.get(key).h.push((t-a[i-1].t)/36e5)}})
 let re=seen.size<a.length;if(re)repeat++;return {id,a,re,h:(a.at(-1).t-a[0].t)/36e5}})
 let ns=[...nodes.values()].sort((a,b)=>a.pos/a.unique-b.pos/b.unique)
 let es=[...edges.values()].map(e=>({...e,avg:mean(e.h)})).sort((a,b)=>b.avg-a.avg)
 return {rows,list,ns,es,repeat,paths:[...paths.values()].sort((a,b)=>b.count-a.count),avg:mean(list.map(x=>x.h))}
}
function route(d,r){return d.list.map(x=>{let reasons=[];if(x.a.at(-1).n!==r.end)reasons.push('末节点不符');if(x.h>r.hours)reasons.push('历时超限');if(x.re&&r.block)reasons.push('出现重复');return {id:x.id,h:x.h,reason:reasons.join('、'),status:reasons.length?'待复核':'自动归档'}})}
if(typeof module!=='undefined')module.exports={demo,csv,mine,route,eventMillis}
