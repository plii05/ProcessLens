// Shared by offline previews and the Worker. Return source spans, never guessed IDs.
const Grounding=(()=>{
 function fields(text){
  const ids=new Set(),dates=new Set(),amounts=new Set(),invalid=[]
  for(const m of text.matchAll(/(?:^|[^A-Za-z0-9_-])([A-Za-z]{1,12}[-_]\d[\w-]*|[A-Za-z]{2,10}\d{3,})(?![\w-])/g)){
   if(!/^(?:CNY|USD|RMB|EUR)\d/i.test(m[1]))ids.add(m[1])
  }
  for(const m of text.matchAll(/(?:单号|编号|case_id)\s*[:：=]?\s*(\d{3,})(?![\d./年月元-])/gi))ids.add(m[1])
  for(const m of text.matchAll(/(?<!\d)(\d{4})([-/.年])(\d{1,2})([-/.月])(\d{1,2})日?(?!\d)/g)){
   const [,y,s,mo,t,d]=m,dt=new Date(Date.UTC(+y,+mo-1,+d))
   if((s==='年'?t==='月':s===t)&&dt.getUTCFullYear()===+y&&dt.getUTCMonth()===+mo-1&&dt.getUTCDate()===+d)dates.add(m[0])
   else invalid.push('日期无效')
  }
  for(const m of text.matchAll(/(?:[¥￥$]|CNY|USD|RMB|EUR)\s*[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?![\d.,]\d|\d)(?:\s*(?:元|美元|人民币))?|(?<![\d.,A-Za-z_-])[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(?:万元|美元|元|人民币|USD|CNY|EUR)/gi))amounts.add(m[0])
  const single=(set,label)=>{
   if(set.size>1)invalid.push(label+'不唯一')
   return set.size===1?[...set][0]:''
  }
  return {reference:single(ids,'编号'),amount:single(amounts,'金额'),date:single(dates,'日期'),warnings:invalid}
 }
 function reconcile(text,result){
  const f=fields(text),warnings=[...f.warnings]
  for(const [k,label] of Object.entries({reference:'编号',amount:'金额',date:'日期'})){
   if(f[k]!==(result[k]||''))warnings.push(label+'与原文规则不一致')
   result[k]=f[k]
  }
  if(!f.reference)warnings.push('请手动核对编号')
  if(warnings.length)result.risk=true
  return warnings
 }
 function facts(x){
  const g=x.topGaps[0],c=x.contributions[0]
  return '共 '+x.cases+' 笔流程，偏离参考路径 '+x.deviations+' 笔，含重复活动的流程 '+x.repeat+' 笔。两类可能重叠。平均历时 '+x.avgHours+' 小时。'+
   (g?g.from+' 至 '+g.to+' 平均间隔最长，为 '+g.avgHours+' 小时，观察到 '+g.count+' 次流转。':'没有相邻活动。')+
   (c?'按每笔流程累计，'+c.from+' 至 '+c.to+' 在偏离组比参考组'+(c.deltaHours<0?'少':'多')+Math.abs(c.deltaHours)+' 小时。':'没有可比较的两组。')
 }
 return {fields,reconcile,facts}
})()
if(typeof module!=='undefined')module.exports=Grounding
