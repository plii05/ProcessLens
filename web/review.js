// Decisions in second-event order. No ranking by future arrivals or case outcomes.
const Review=(()=>{
 const models=['global','elapsed','activity','both','calendar','activityWeek','full']
 const names=['全局均值','仅已用时间','仅活动','时间与活动','时间与星期','活动与星期','时间、活动与星期']
 const namesEN=['Overall','Elapsed','Activity','Elapsed + activity','Elapsed + weekday','Activity + weekday','All three']
 const cache=new Map()
 function vector(x,h){
  const elapsed=(x.a[1].t-x.a[0].t)/36e5,time=x.a[1].t
  const a=x.a[1].n,b=[1/60,1,6,24,48].filter(t=>elapsed>=t).length,w=new Date(time).getUTCDay()
  return {id:x.id,time,day:new Date(time).toISOString().slice(0,10),elapsed,a,w,late:x.h>h,
   keys:['*',String(b),a,b+'-'+a,b+'-'+w,a+'-'+w,b+'-'+a+'-'+w]}
 }
 function fit(train){
  const tables=models.map(()=>new Map())
  for(const x of train)x.keys.forEach((key,i)=>{
   const m=tables[i],s=m.get(key)||[0,0];s[0]++;s[1]+=Number(x.late);m.set(key,s)
  })
  const [n,y]=tables[0].get('*'),base=y/n
  return x=>x.keys.map((k,i)=>{
   const [count,hits]=tables[i].get(k)||[0,0]
   return (hits+20*base)/(count+20)
  })
 }
 function prepare(clean,h){
  const k=String(clean)+':'+h
  if(cache.has(k))return cache.get(k)
  const split=Science.split(Study.log(clean))
  const eligible=x=>x.a.length>=2&&x.a[1].n!=='A6'&&x.a[1].t-x.a[0].t<h*36e5
  const train=split.train.filter(eligible).map(x=>vector(x,h))
  const predict=fit(train)
  const rows=split.test.filter(eligible).map(x=>vector(x,h)).sort((a,b)=>a.time-b.time||Number(a.id)-Number(b.id))
  for(const x of rows)x.probs=predict(x)
  const result={rows,train:train.length,cut:split.cut,h}
  cache.set(k,result)
  return result
 }
 function replay(data,threshold=.5,cap=2){
  return models.map((model,i)=>{
   let hits=0,alerts=0,overflow=0,loss=0,late=0,used=0,day=''
   const decisions=[]
   for(const r of data.rows){
    if(r.day!==day){used=0;day=r.day}
    const p=r.probs[i],eligible=p>=threshold,flag=eligible&&used<cap
    if(flag){used++;alerts++;if(r.late)hits++}else if(eligible)overflow++
    loss+=(p-Number(r.late))**2;late+=Number(r.late)
    decisions.push(flag)
   }
   return {model,alerts,hits,overflow,misses:late-hits,falseAlarms:alerts-hits,brier:loss/data.rows.length,decisions}
  })
 }
 function value(r,minutes,wage,benefit,success){
  const hours=r.alerts*minutes/60,cost=hours*wage
  return {hours,cost,net:r.hits*success*benefit-cost,breakEven:r.hits&&benefit?cost/(r.hits*benefit):null}
 }
 return {models,names,namesEN,prepare,replay,value,fit}
})()
const reviewDefaults=[50,2,10,60,200,10],reviewMax=[100,1000,1440,100000,1000000,100]
let reviewSettings=[...reviewDefaults]
function reviewSnapshot(){
 const [threshold,cap,m,w,b,s]=reviewSettings
 const data=Review.prepare(studyClean,studyHours)
 const rows=Review.replay(data,threshold/100,cap).map(r=>({...r,...Review.value(r,m,w,b,s/100)}))
 const labels=english?Review.namesEN:Review.names
 const header=english?'Model|Brier ↓|Reviews|Hits|Misses|Over cap|Hours|Scenario net ¥|Break-even':'模型|Brier ↓|复核|命中|漏报|超容量|工时|假设净值 ¥|回本干预率'
 const values=rows.map((r,i)=>[labels[i],r.brier.toFixed(4),r.alerts,r.hits,r.misses,r.overflow,r.hours.toFixed(1),r.net.toFixed(2),r.breakEven===null?'—':pct(r.breakEven)])
 return {rows,header,values,data}
}
function reviewReport(){
 const {header,values}=reviewSnapshot()
 const [p,c,m,w,b,s]=reviewSettings
 return [english?'## Review capacity and hypothetical net value':'## 复核容量与假设净值',
 english?'Risk ≥ '+p+'%, daily cap '+c+', '+m+' min/review, ¥'+w+'/h, ¥'+b+' per avoided breach, prevention '+s+'%. No intervention outcomes were observed.':'风险阈值 ≥ '+p+'%，每日最多 '+c+' 笔，每笔 '+m+' 分钟，人工 '+w+' 元/时，避免一次超时价值 '+b+' 元，干预成功率 '+s+'%。日志没有记录干预效果。',
 [header.split('|'),values[0].map(()=>'---'),...values].map(a=>'| '+a.join(' | ')+' |').join('\n')].join('\n\n')
}
function reviewExport(){
 const {rows,data}=reviewSnapshot()
 const [threshold_pct,daily_cap,minutes,wage_cny,benefit_cny,prevention_pct]=reviewSettings
 exportRecords(studyName()+'-capacity.csv',data.rows.map((x,i)=>{
  const row={id:x.id,decision_time:new Date(x.time).toISOString(),deadline_h:studyHours,deduplicated:studyClean,threshold_pct,daily_cap,minutes,wage_cny,benefit_cny,prevention_pct,late:x.late}
  for(const [j,r] of rows.entries()){
   row[r.model+'_risk']=x.probs[j]
   row[r.model+'_review']=r.decisions[i]
  }
  return row
 }))
}
function drawReview(){
 const {rows,header,values}=reviewSnapshot(),r=rows.at(-1)
 const t=(a,b)=>english?b:a
 const items=[[t('完整模型复核','Full model reviews'),r.alerts],[t('命中超时','Breaches flagged'),r.hits],[t('漏报','Missed breaches'),r.misses],[t('假设净值','Scenario net'),'¥ '+r.net.toFixed(2)]]
 return '<div class="reviewStats" aria-live="polite">'+items.map(([label,n])=>'<div><small>'+label+'</small><b>'+n+'</b></div>').join('')+'</div>'+table(header,values)
}
function reviewPanel(){
 const t=(a,b)=>english?b:a
 const fields=t(['风险阈值 %','每日名额','分钟/笔','人工 ¥/时','避免超时价值 ¥/笔','干预成功率 %'],['Risk %','Daily cap','Minutes / review','Labor ¥/h','Value ¥/avoided breach','Prevention %'])
 return '<section class="reviewCase">'+head(t('预警消融与成本测算','Alert ablation and costs'),'<div class="row">'+btn(t('恢复默认','Reset inputs'),'resetReview()')+btn(t('导出复核 CSV','Export reviews CSV'),'reviewExport()','tiny')+'</div>')+
 '<p>'+t('按第二次活动的先后顺序分配每日名额。Brier 越小，概率预测误差越低。','Slots are assigned in second-event order. Lower Brier scores indicate smaller probability errors.')+'</p>'+
 '<div class="controls">'+fields.map((label,i)=>'<label>'+label+'<input type="number" min="0" max="'+reviewMax[i]+'" step="1" value="'+reviewSettings[i]+'" onchange="updateReview(this,'+i+')"></label>').join('')+'</div><div id="reviewTable">'+drawReview()+'</div><p>'+
 t('净值 = 命中数 × 干预成功率 × 单笔价值 − 全部复核人工费。日志没有干预结果，页面金额仅供试点测算。','Net = hits × prevention rate × value − all review labor. The log has no intervention outcomes. Amounts are hypothetical.')+'</p></section>'
}
function updateReview(el,i){
 if(el.value===''||!el.validity.valid){el.value=reviewSettings[i];return}
 reviewSettings[i]=Number(el.value);dirty();$('#reviewTable').innerHTML=drawReview()
}

function resetReview(){reviewSettings=[...reviewDefaults];dirty();document.querySelector(".reviewCase").outerHTML=reviewPanel()}
