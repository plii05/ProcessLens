// Compare existing external assignments. Never reassign, rebalance or impute rows.
const FieldCore=(()=>{
 const fail=(zh,en)=>{throw Error(typeof english!=='undefined'&&english?en:zh)}
 const moneyFields=['revenue','cogs','cost','loss','fixed']
 // Standard normal upper quantile at .025 / k, for k comparisons vs one control.
 const critical=[null,1.959963984540054,2.241402727604945,2.3939797998185095,
  2.497705474412373,2.575829303548901,2.63825727347675,2.6901095271588655,
  2.734368786533181,2.7729212946086617,2.8070337683438042,2.8375969129437935]
 function validate(row,ids,moneyOnly){
  const {id,n,events,missing,weight=null}=row||{}
  if(typeof id!=='string'||!id||id.length>80||id.trim()!==id||/[\x00-\x1F\x7F]/.test(id)||ids.has(id))
   fail('请使用不重复的组名，长度为 1 至 80 个字符。','Use unique arm names of 1 to 80 characters.')
  ids.add(id)
  if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(missing)||missing<0||missing>n)
   fail('请核对各组总人数与缺失人数。','Check enrollment and missing counts.')
  if(moneyOnly?events!==null:!(events===null&&missing===n)&&
    (!Number.isSafeInteger(events)||events<0||events>n-missing))
   fail('事件数与指标类型或已知结果数不符。','Event count conflicts with the endpoint or available outcomes.')
  if(weight!==null&&(!Number.isFinite(weight)||weight<1e-8||weight>1e9))
   fail('请核对预设分组权重。','Check the planned allocation weights.')
  const arm={id,n,events,missing,weight,rate:moneyOnly||missing?null:events/n}
  for(const key of moneyFields){
   const x=row[key]??null
   if(x!==null&&(!Number.isFinite(x)||x<0||x>1e12))
    fail('金额须在 0 到 10¹² 之间，未知请留空。','Use amounts from 0 to 1e12. Leave unknown values blank.')
   arm[key]=x
  }
  return arm
 }

 // Pearson's omnibus test detects deviations in either direction. Its upper tail
 // is Q(df/2, statistic/2). Use a lower-tail series near zero and a continued
 // fraction for the upper tail to keep very small probabilities accurate.
 function chiTail(stat,df){
  const x=stat/2,a=df/2
  if(x===0)return 1
  if(x>800)return 0
  let logGamma=df%2?Math.log(Math.PI)/2:0
  for(let i=a-1;i>0;i--)logGamma+=Math.log(i)
  const scale=Math.exp(a*Math.log(x)-x-logGamma)
  if(x<a+1){
   let term=1/a,s=term
   for(let j=1;j<=128;j++){
    term*=x/(a+j);s+=term
    if(term<=s*1e-16)break
   }
   return Math.max(0,1-scale*s)
  }
  let b=x+1-a,c=1e200,d=1/b,f=d
  for(let j=1;j<=256;j++){
   const v=j*(a-j)
   b+=2;d=1/(b+v*d);c=b+v/c
   const mult=d*c
   f*=mult
   if(Math.abs(mult-1)<1e-15)break
  }
  return Math.min(1,scale*f)
 }
 function allocation(arms,n){
  if(arms.every(a=>a.weight===null))return {expected:null,p:null,status:'unknown'}
  if(arms.some(a=>a.weight===null))
   fail('请填写全部组的预设权重，或全部留空。','Supply planned weights for every arm or none.')
  const total=arms.reduce((s,a)=>s+a.weight,0)
  const expected=arms.map(a=>n*a.weight/total)
  if(expected.some(x=>x<5-1e-12))return {expected,p:null,status:'small'}
  const stat=arms.reduce((s,a,i)=>s+(a.n-expected[i])**2/expected[i],0)
  const p=chiTail(stat,arms.length-1)
  return {expected,p,status:p<.01?'alert':'ok'}
 }
 function wilson({rate:p,n},z){
  const t=z*z/n,mid=p+t/2,r=z*Math.sqrt((p*(1-p)+t/4)/n)
  return [Math.max(0,(mid-r)/(1+t)),Math.min(1,(mid+r)/(1+t))]
 }
 function outcome(a,b,direction,k,infer){
  const out={delta:null,ci:null,bounds:null,level:1-.05/k,verdict:'money'}
  if(direction==='money')return out
  // Positive always indicates improvement. Each missing result can be either 0 or 1.
  const [x,y]=direction==='higher'?[b,a]:[a,b]
  if(x.missing||y.missing){
   const sx=x.events??0,sy=y.events??0
   out.bounds=[sx/x.n-(sy+y.missing)/y.n,(sx+x.missing)/x.n-sy/y.n]
   out.verdict='incomplete'
   return out
  }
  // Newcombe's difference of independent proportions, with Bonferroni
  // coverage across the full family even when some arms have missing data.
  const z=critical[k],d=x.rate-y.rate
  const [xl,xh]=wilson(x,z),[yl,yh]=wilson(y,z)
  out.delta=d
  out.ci=[Math.max(-1,d-Math.hypot(x.rate-xl,yh-y.rate)),Math.min(1,d+Math.hypot(xh-x.rate,y.rate-yl))]
  out.verdict=!infer||Math.min(x.n,y.n)<30?'descriptive':
   out.ci[0]>0?'positive':out.ci[1]<0?'negative':'uncertain'
  return out
 }
 // Keep cent-valued ledgers exact until division. This avoids inventing a
 // positive investment through cancellation of equal per-case costs. Public
 // tables may additionally contain unrounded decimal means multiplied by n.
 function accounts(a,b){
  const known=moneyFields.flatMap(key=>[a[key],b[key]]).filter(x=>x!==null)
  const places=x=>{
   const [s,e='0']=x.toString().split('e')
   return Math.max(0,(s.split('.')[1]||'').length-Number(e))
  }
  const precision=Math.max(0,...known.map(places))
  const units=x=>{
   const [s,e='0']=x.toString().split('e')
   return BigInt(s.replace('.',''))*10n**BigInt(precision+Number(e)-(s.split('.')[1]||'').length)
  }
  // A common denominator handles unequal arms. Divide only after subtracting
  // exact numerators. Fixed expenses apply once per strategy, not per person.
  const na=BigInt(a.n),nb=BigInt(b.n)
  const diff=k=>a[k]===null||b[k]===null?null:units(b[k])*na-units(a[k])*nb
  const rev=diff('revenue'),goods=diff('cogs'),cost=diff('cost'),loss=diff('loss')
  const profit=rev===null||goods===null?null:rev-goods
  const scaled=(num,den)=>num===null?null:Number(num+'e-'+precision)/Number(den)
  const per=x=>scaled(x,na*nb)
  const out={revenue:per(rev),cogs:per(goods),cost:per(cost),loss:per(loss),profit:per(profit),net:null,roi:null}
  if(a.missing||b.missing||[profit,cost,loss,a.fixed,b.fixed].includes(null))return out
  const investment=cost+(units(b.fixed)-units(a.fixed))*na
  const net=profit-loss-investment
  out.net=scaled(net,na)
  if(investment>0n){
   const roi=out.net/scaled(investment,na)
   if(Number.isFinite(roi))out.roi=roi
  }
  return out
 }
 function evaluate(input){
  const {arms:source,control,direction,randomized}=input||{}
  if(!Array.isArray(source)||source.length<2||source.length>12)
   fail('每项实验需 2 至 12 组。','Use 2 to 12 arms per experiment.')
  if(!['higher','lower','money'].includes(direction)||typeof randomized!=='boolean')
   fail('请核对指标方向与分配方式。','Check endpoint direction and assignment method.')
  const ids=new Set(),arms=Array.from(source,r=>validate(r,ids,direction==='money'))
  const a=arms.find(r=>r.id===control)
  if(!a)fail('找不到指定的对照组。','The specified control arm is absent.')
  const n=arms.reduce((s,r)=>s+r.n,0)
  if(n>1e9)fail('总样本量不能超过 10 亿。','Total enrollment cannot exceed one billion.')
  const srm=allocation(arms,n),infer=randomized&&srm.status==='ok'
  const comparisons=arms.filter(b=>b!==a).map(b=>({
   id:b.id,...outcome(a,b,direction,arms.length-1,infer),...accounts(a,b)
  }))
  return {n,control,direction,randomized,srm,arms,comparisons}
 }
 return {evaluate}
})()
if(typeof module!=='undefined')module.exports=FieldCore
