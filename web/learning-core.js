// Local, retrospective retraining on frozen base scores and the dates known at intake.
// The original trees and historical routing decisions are never changed.
const LearningCore=(()=>{
 const fail=(zh,en)=>{throw Error(typeof english!=='undefined'&&english?en:zh)}
 const industries=['boston311','olist','scms']
 const fields=['logit_raw','log_hours_to_due','weekday_sin','weekday_cos','hour_sin','hour_cos']
 const names=(industry,scoreOnly)=>fields.slice(0,scoreOnly?1:industry==='scms'?4:6)
 const clamp=(x,min,max)=>Math.max(min,Math.min(x,max))
 const probability=x=>Number.isFinite(x)&&x>=0&&x<=1
 const sigmoid=z=>1/(1+Math.exp(-z))
 const fraction=(a,b)=>b?a/b:null
 const dayMs=86400000
 function stamp(value,clock){
  const pattern=clock?/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/:/^\d{4}-\d\d-\d\d$/
  if(typeof value==='string'&&pattern.test(value)){
   const iso=value+(clock?'':'T00:00:00')+'.000Z',date=new Date(iso)
   if(Number.isFinite(+date)&&date.toISOString()===iso)return date
  }
  fail('请检查开始与截止日期格式。','Check start and due dates.')
 }
 function vector(industry,row,scoreOnly){
  if(!probability(row?.raw))fail('原始概率应介于 0 和 1 之间。','Raw probability must be between zero and one.')
  const raw=clamp(row.raw,1e-5,1-1e-5)
  const x=[Math.log(raw)-Math.log1p(-raw)]
  const start=stamp(row.start,industry!=='scms'),due=stamp(row.due,industry==='boston311')
  if(row.due<(industry==='olist'?row.start.slice(0,10):row.start))
   fail('截止日期早于开始日期。','Deadline precedes start.')
  if(scoreOnly)return x
  // For calendar deadlines the case has through the end of its due date.
  const hours=(due-start+(industry==='boston311'?0:dayMs))/36e5
  const weekday=start.getUTCDay()*2*Math.PI/7
  x.push(Math.log1p(hours),Math.sin(weekday),Math.cos(weekday))
  if(industry!=='scms'){
   const hour=(start.getUTCHours()+start.getUTCMinutes()/60)*2*Math.PI/24
   x.push(Math.sin(hour),Math.cos(hour))
  }
  return x
 }
 function validate(model,industry,scoreOnly){
  const features=names(industry,scoreOnly),k=features.length
  const valid=(a,n,test)=>Array.isArray(a)&&a.length===n&&Array.from(a).every(test)
  if(!industries.includes(industry)||typeof scoreOnly!=='boolean'||model?.schema!==1||
     model.industry!==industry||model.scoreOnly!==scoreOnly||
     !valid(model.features,k,(name,j)=>name===features[j])||
     !valid(model.means,k,Number.isFinite)||!valid(model.scales,k,x=>Number.isFinite(x)&&x>0)||
     !valid(model.weights,k+1,x=>Number.isFinite(x)&&Math.abs(x)<1e6))
   fail('模型格式、行业或特征不匹配。','Invalid model or industry/feature mismatch.')
  if(stamp(model.trainedThrough,false)>=stamp(model.lastTestDay,false))
   fail('模型时间范围无效。','Invalid model date range.')
 }
 function standardized(model,x){
  return [1,...x.map((v,j)=>clamp((v-model.means[j])/model.scales[j],-8,8))]
 }
 function dot(w,x){
  let z=0
  for(let j=0;j<w.length;j++)z+=w[j]*x[j]
  return z
 }
 function explain(model,row){
  validate(model,model?.industry,model?.scoreOnly)
  const values=standardized(model,vector(model.industry,row,model.scoreOnly))
  return {risk:sigmoid(dot(model.weights,values)),intercept:model.weights[0],
   contributions:values.slice(1).map((v,j)=>v*model.weights[j+1])}
 }
 function predict(model,row){return explain(model,row).risk}

 // Newton step by Cholesky factorization of the small positive-definite Hessian.
 function solve(h,g){
  const n=g.length
  for(let j=0;j<n;j++){
   for(let k=0;k<=j;k++){
    let v=h[j][k]
    for(let l=0;l<k;l++)v-=h[j][l]*h[k][l]
    h[j][k]=k===j?Math.sqrt(v):v/h[k][k]
   }
   for(let k=0;k<j;k++)g[j]-=h[j][k]*g[k]
   g[j]/=h[j][j]
  }
  for(let j=n-1;j>=0;j--){
   for(let k=j+1;k<n;k++)g[j]-=h[k][j]*g[k]
   g[j]/=h[j][j]
  }
  return g
 }
 function fit(train,model){
  const k=model.features.length,n=train.length
  const sum=Array(k).fill(0),ss=Array(k).fill(0)
  let late=0
  for(const r of train){
   late+=r.y
   for(let j=0;j<k;j++)sum[j]+=r.x[j]
  }
  model.means=sum.map(v=>v/n)
  for(const r of train)for(let j=0;j<k;j++)ss[j]+=(r.x[j]-model.means[j])**2
  model.scales=ss.map(v=>v/n<1e-12?1:Math.sqrt(v/n))
  const X=train.map(r=>standardized(model,r.x)),p=k+1
  let w=[Math.log(late/(n-late)),...Array(k).fill(0)]
  // Sum of Bernoulli losses + lambda/2 * sum(non-intercept coefficients squared).
  const penalty=model.lambda
  function loss(weights){
   let total=0
   for(let i=0;i<n;i++){
    const z=dot(weights,X[i])
    total+=Math.max(z,0)-train[i].y*z+Math.log1p(Math.exp(-Math.abs(z)))
   }
   for(let j=1;j<p;j++)total+=penalty*weights[j]**2/2
   return total
  }
  let previous=loss(w)
  for(let iteration=1;iteration<=40;iteration++){
   const g=new Float64Array(p),h=Array.from({length:p},()=>new Float64Array(p))
   for(let i=0;i<n;i++){
    const x=X[i],prob=sigmoid(dot(w,x)),err=prob-train[i].y,v=prob*(1-prob)
    for(let j=0;j<p;j++){
     g[j]+=err*x[j]
     for(let l=0;l<=j;l++)h[j][l]+=v*x[j]*x[l]
    }
   }
   for(let j=1;j<p;j++){g[j]+=penalty*w[j];h[j][j]+=penalty}
   const step=solve(h,g)
   let rate=1,next,value
   do{
    next=w.map((a,j)=>a-rate*step[j])
    value=loss(next)
    rate*=0.5
   }while(value>previous&&rate>1e-9)
   if(Math.abs(previous-value)<=1e-10*(1+previous)){
    model.weights=next
    return iteration
   }
   previous=value
   w=next
  }
  fail('拟合未收敛，请检查输入或增加样本。','Fit did not converge. Check inputs or add cases.')
 }

 function summary(rows){
  return {n:rows.length,late:rows.reduce((s,r)=>s+r.y,0),days:new Set(rows.map(r=>r.day)).size,
   from:rows[0]?.day,to:rows.at(-1)?.day}
 }
 function prepare(batches,scoreOnly,active){
  if(!Array.isArray(batches)||!batches.length)fail('请选择已回填的批次。','Select labeled batches.')
  const industry=batches[0]?.model,seen=new Set(),rows=[]
  const demo=!!batches[0]?.demo
  if(demo&&!scoreOnly)fail('历史演示仅支持原始分数训练。','Historical demonstrations require score-only training.')
  if(active!==null)validate(active,industry,scoreOnly)
  for(const b of batches){
   if(!industries.includes(industry)||b?.model!==industry||!Array.isArray(b.rows)||!b.rows.length)
    fail('请选用同一行业且包含记录的批次。','Select nonempty batches from the same industry.')
   if(!!b.demo!==demo)fail('演示与实际记录不能混合。','Do not combine demo and local records.')
   if(b.trial)fail('训练中不能包含干预实验批次。','Exclude intervention trials from training.')
   for(const row of b.rows){
    if(typeof row?.id!=='string'||!row.id.trim()||seen.has(row.id))
     fail('编号缺失或跨批次重复。','Missing or duplicate case ID across batches.')
    seen.add(row.id)
    if(!['late','ontime'].includes(row.outcome))
     fail('请先回填所有结果，包括未分派记录。','Complete all outcomes, including cases without a review slot.')
    if(!probability(row.risk))fail('分派时的概率无效。','Invalid saved risk.')
    const x=vector(industry,row,scoreOnly)
    rows.push({start:row.start,day:row.start.slice(0,10),due:row.due.slice(0,10),
     y:+(row.outcome==='late'),raw:row.raw,saved:row.risk,x})
   }
  }
  // Tie order is input order, consistent with the local queue. No sorting by label.
  rows.sort((a,b)=>a.start<b.start?-1:a.start>b.start?1:0)
  const days=[...new Set(rows.map(r=>r.day))]
  if(days.length<10)fail('至少需要 10 个不同的开始日期。','At least 10 distinct start dates are required.')
  const initial=days[Math.floor(days.length*7/10)]
  const cutoff=days.find(d=>d>=initial&&(!active||d>active.lastTestDay))
  if(!cutoff)fail('上个版本已查看这些日期。请补充更晚的已回填批次。','The previous version has seen these dates. Add later labeled batches.')
  const train=rows.filter(r=>r.day<cutoff&&r.due<cutoff)
  const test=rows.filter(r=>r.day>=cutoff)
  const a=summary(train),b=summary(test)
  if(a.n<40||a.late<3||a.n-a.late<3)
   fail('剔除跨期记录后，训练集至少需 40 笔，逾期与按时各至少 3 笔。','After purging crossing deadlines, training needs 40 cases with at least 3 of each class.')
  if(b.n<20||!b.late||b.late===b.n)
   fail('后期测试至少需 20 笔，并同时包含逾期和按时记录。','The later holdout requires at least 20 cases and both outcomes.')
  return {industry,train,test,report:{industry,total:rows.length,train:a,test:b,purged:rows.length-a.n-b.n}}
 }
 function metrics(rows,key,threshold,cap){
  const n=rows.length,bins=new Float64Array(10)
  let assigned=0,overflow=0,hits=0,late=0,squared=0,total=0,day,used
  for(const r of rows){
   if(r.day!==day){day=r.day;used=0}
   const p=r[key]
   if(p>=threshold/100){
    if(used<cap){used++;assigned++;hits+=r.y}
    else overflow++
   }
   total+=p;late+=r.y;squared+=(p-r.y)**2
   bins[Math.min(9,Math.floor(p*10))]+=p-r.y
  }
  const sorted=rows.slice().sort((a,b)=>a[key]-b[key])
  let wins=0,negatives=0
  for(let i=0;i<n;){
   let j=i,pos=0
   while(j<n&&sorted[j][key]===sorted[i][key])pos+=sorted[j++].y
   const neg=j-i-pos
   wins+=pos*(negatives+neg/2);negatives+=neg
   i=j
  }
  return {auc:wins/(late*(n-late)),brier:squared/n,ece:bins.reduce((s,v)=>s+Math.abs(v),0)/n,
   mean:total/n,assigned,hits,misses:late-hits,overflow,precision:fraction(hits,assigned),
   recall:hits/late,fpr:(assigned-hits)/(n-late)}
 }
 // Paired cluster bootstrap. Each draw resamples entire start days. A replicate
 // divides by its own number of cases, including repeated draws of large days.
 function interval(rows,reference){
  const clusters=[]
  for(const r of rows){
   if(clusters.at(-1)?.day!==r.day)clusters.push({day:r.day,n:0,diff:0})
   const c=clusters.at(-1)
   c.n++;c.diff+=(r.candidate-r.y)**2-(r[reference]-r.y)**2
  }
  if(clusters.length<2)return {lo:null,hi:null}
  let state=23
  const samples=[]
  for(let i=0;i<1000;i++){
   let diff=0,n=0
   for(let j=0;j<clusters.length;j++){
    state=(Math.imul(1664525,state)+1013904223)>>>0
    const c=clusters[Math.floor(state*clusters.length/4294967296)]
    diff+=c.diff;n+=c.n
   }
   samples.push(diff/n)
  }
  samples.sort((a,b)=>a-b)
  return {lo:samples[24],hi:samples[974]}
 }
 function train(batches,{threshold=25,cap=50,active=null,scoreOnly=false}={}){
  if(!Number.isInteger(threshold)||threshold<0||threshold>100||
     !Number.isInteger(cap)||cap<0||cap>10000||typeof scoreOnly!=='boolean')
   fail('阈值、每日名额或训练模式无效。','Invalid threshold, daily capacity or training mode.')
  const {industry,train,test,report}=prepare(batches,scoreOnly,active)
  const model={schema:1,industry,scoreOnly,features:names(industry,scoreOnly),lambda:Math.max(1,0.005*train.length),
   trainedThrough:report.train.to,lastTestDay:report.test.to}
  report.iterations=fit(train,model)
  const reference=active?'active':'raw'
  for(const r of test){
   r.candidate=sigmoid(dot(model.weights,standardized(model,r.x)))
   if(active)r.active=sigmoid(dot(active.weights,standardized(active,r.x)))
  }
  report.threshold=threshold;report.cap=cap
  for(const key of ['raw','saved','candidate','active'])
   report[key]=key==='active'&&!active?null:metrics(test,key,threshold,cap)
  report.delta={reference,brier:report.candidate.brier-report[reference].brier,
   auc:report.candidate.auc-report[reference].auc,...interval(test,reference)}
  const limited=[report.train,report.test].some(s=>s.n<100||s.days<10||Math.min(s.late,s.n-s.late)<20)
  report.decision=limited?'limited':report.delta.hi<0?'improve':report.delta.lo>0?'worse':'uncertain'
  return {model,report}
 }
 return {train,predict,explain}
})()
