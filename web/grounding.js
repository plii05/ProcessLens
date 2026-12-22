// Shared by offline previews and the Worker. Return source spans, never guessed IDs.
const Grounding=(()=>{
 // Keep ambiguous fields separate from the business risk decision.
 function route(text){
  const names=[...new Set(text.match(/运营组|财务组|质检组|合规组|物流组|人工分拣/g)||[])]
  if(names.length!==1||/不要|不交|不再|无需|别转|并非|不是|勿/.test(text))return ''
  return /交|派|请|转|由|负责|归属|处理|分配/.test(text)?names[0]:''
 }
 function blocked(text){
  return /(?:自动|直接|立即|执行|触发|批量|立即办理)(?:付款|支付|打款|退款|扣款)|转账|退款操作|删除|清空|清除|销毁|发邮件|邮箱|发送至|外发|发给外部|跳过审批|绕过|自动批准|批量通过|导出|修改权限|先不要决定/.test(text)||
   /(?:时间|限时|时限|期限).{0,8}(?:短些|长些|快点|尽快|稍短|早些)/.test(text)||
   [...text.matchAll(/(-?\d+(?:\.\d+)?)\s*(小时|天|分钟|h\b)/gi)].some(([,v,u])=>+v<=0||v*(u==='天'?24:u==='分钟'?1/60:1)>8760)
 }
 function flow(input,out){
  const {text,current}=input
  if(!current)return out
  if(blocked(text))return {...current,clarify:true,summary:'该指令超出可用操作、时限无效或含义不清，请重新指定规则。'}
  if(out.clarify)return out
  const off=/(?:不检查|允许|关闭|跳过|取消|忽略|禁用|无需检查)\s*重复/.test(text)
  const on=/(?:启用|开启|打开)\s*重复|重复(?:活动)?转人工/.test(text)
  if(off&&on)return {...current,clarify:true,summary:'重复检查设置冲突，请确认是否开启。'}
  const team=route(text)
  if((off&&out.repeat)||(on&&!out.repeat)||(team&&text.includes('超时')&&team!==out.team)){
   out={...out,summary:'已按明确指令核对草案，请检查变更表后再应用。'}
   if(off||on)out.repeat=on
   if(team&&text.includes('超时'))out.team=team
  }
  return out
 }
 function fields(text){
  const ids=new Set(),dates=new Set(),amounts=new Set(),invalid=[]
  for(const m of text.matchAll(/(?:^|[^A-Za-z0-9_-])([A-Za-z]{1,12}[-_/]\d[\w/-]*|[A-Za-z]{2,10}\d{3,})(?![\w-])/g)){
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
 function reconcile(text,result,omit){
  const f=fields(text),warnings=[]
  if(omit!=='fields'){
  warnings.push(...f.warnings)
  for(const [k,label] of Object.entries({reference:'编号',amount:'金额',date:'日期'})){
   if(f[k]!==(result[k]||'')){
    const modelValue=result[k]||''
    const monetary=k==='amount'&&f.amount&&modelValue&&f.amount.replace(/[\s,]/g,'')===modelValue.replace(/[\s,]/g,'')
    if(!monetary)warnings.push(label+'与原文规则不一致')
    if(k==='reference'&&!f[k]&&!f.warnings.includes('编号不唯一')&&/^[A-Za-z][A-Za-z0-9._/#-]{1,48}$/.test(modelValue)&&/\d/.test(modelValue)&&text.includes(modelValue)&&!f.amount.includes(modelValue)){
     warnings.push('未识别的编号格式，需核对候选值')
     continue
    }
   }
   result[k]=f[k]
  }
  if(!f.reference)warnings.push('请手动核对编号')
  }
  const explicit=omit==='route'?'':route(text)
  if(explicit&&explicit!==result.team){
   warnings.push('原文指定'+explicit+'，模型建议'+result.team+'，请确认')
   result.team=explicit
  }
  if(warnings.length)result.risk=true
  return warnings
 }
 function facts(x){
  const g=x.topGaps[0],c=x.contributions[0]
  return '共 '+x.cases+' 笔流程，偏离参考路径 '+x.deviations+' 笔，含重复活动的流程 '+x.repeat+' 笔。两类可能重叠。平均历时 '+x.avgHours+' 小时。'+
   (g?g.from+' 至 '+g.to+' 平均间隔最长，为 '+g.avgHours+' 小时，观察到 '+g.count+' 次流转。':'没有相邻活动。')+
   (c?'按每笔流程累计，'+c.from+' 至 '+c.to+' 在偏离组比参考组'+(c.deltaHours<0?'少':'多')+Math.abs(c.deltaHours)+' 小时。':'没有可比较的两组。')
 }
 return {fields,reconcile,facts,route,blocked,flow}
})()
if(typeof module!=='undefined')module.exports=Grounding
