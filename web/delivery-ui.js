const Ship=(()=>{
 const D=Delivery,tr=(zh,en)=>english?en:zh
 const defaults=[14,10,10,60,200,20],max=[100,1000,1440,100000,1000000,100]
 const samples=[[3,48,1,129,25,4,'RJ','SP'],[15,12,2,420,19,2,'SP','SP']]
 const limits=[730,8760,10000,1e7,1e7]
 let selected=null,loadVersion=0
 let settings=defaults.slice(),order=samples[0].slice(),tab=0,global=false
 const labels=()=>tr(['剩余天数','交运前耗时','商品行数','跨州运输','商品总价','运费','交运星期','收货州','发货州'],['Days left','Time to dispatch','Item count','Interstate','Price','Freight','Weekday','Destination','Origin'])
 const money=v=>'¥ '+v.toLocaleString('en-US',{maximumFractionDigits:2})
 const rate=v=>v===null?'—':(v*100).toFixed(2)+'%'
 const plus=v=>(v>0?'+':'')+v.toFixed(3)
 function field(name,i,v,m,action,options){
  const change=' onchange="Ship.'+action+'(this,'+i+')"'
  return '<label>'+name+(options?'<select'+change+'>'+options.map(([key,name])=>'<option value="'+key+'" '+(v===key?'selected':'')+'>'+name+'</option>').join('')+'</select>':
   '<input type="number" required min="'+(action==='edit'&&i===2?1:0)+'" max="'+m+'" step="'+(action==='edit'&&[1,3,4].includes(i)?'any':'1')+'" value="'+v+'"'+change+'>')+'</label>'
 }
 function bars(r){
  const names=labels(),values=global?olistData.importance:r.sums
  const peak=Math.max(...values.map(Math.abs))
  return '<div class="shipBars">'+values.map((v,i)=>({v,i})).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v)).map(({v,i})=>{
   const width=Math.abs(v)/peak*(global?100:50)
   return '<div><span>'+names[i]+'</span><i style="--axis:'+(global?0:50)+'%"><b style="left:'+(global?0:v<0?50-width:50)+'%;width:'+width+'%;background:'+(global?'#43649f':v>0?'#c96630':'#008677')+'"></b></i><strong>'+(global?v.toFixed(3):plus(v))+'</strong></div>'
  }).join('')+'</div>'
 }
 function score(){
  const r=D.explain(D.vector(order)),high=r.risk>=settings[0]/100
  const active=selected===null?null:queue()[selected]
  const hint=active?.status==='overflow'?tr('本单符合预警条件，但当天复核名额已满。','Above threshold, but the daily review cap was reached.'):active?.status==='review'?tr('本单已列入批次复核建议，尚未执行。','Included in the proposed batch queue. No action was taken.'):high?tr('达到阈值，建议核查承运进度和预计签收日。','At threshold or above. Check carrier progress and delivery estimate.'):tr('低于阈值，按常规跟踪。','Below threshold. Continue routine tracking.')
  return (active?'<p><strong>'+tr('批次订单 ','Batch order ')+esc(active.id)+'</strong> · '+tr('修改输入仅用于试算，原批次保持不变。','Edits affect this scenario only. The batch stays unchanged.')+'</p>':'')+
    '<div class="shipScore"><div><small>'+tr('预计迟到风险','Predicted late risk')+'</small><b>'+rate(r.risk)+'</b></div><div>'+tag(tr('预警阈值 ','Threshold ')+settings[0]+'%',high?'warm':'blue')+'<p>'+hint+'</p></div></div>'+
    head(tr('SHAP 贡献','SHAP contributions'),btn(global?tr('查看本单','This order'):tr('全局重要性','Global importance'),'Ship.scope()','tiny'))+
    '<p>'+(global?tr('52,999 单各组 SHAP 合计值的平均绝对值，越大影响越强。','Mean absolute grouped SHAP across 52,999 orders.'):tr('橙色推高风险，绿色降低风险。单位为对数几率，不能当作百分点。','Orange raises risk, teal lowers it. Values are log-odds, not percentage points.'))+'</p>'+
    bars(r)+'<small>'+(global?tr('重要性仅代表模型依赖程度，不代表因果关系。','Model dependence does not imply causation.'):
    tr('基准 ','Base ')+r.expected.toFixed(3)+' '+plus(r.margin-r.expected)+' ≈ '+r.margin.toFixed(3)+' → '+rate(r.risk)+tr('。按原始特征计算后分组相加，不代表因果关系。','. Grouped after attribution. No causal claim.'))+'</small>'
 }
 function single(){
  const names=tr(['距预计签收（天）','下单至交运（小时）','商品行数','商品金额 R$','运费 R$','交运日','收货州','发货州'],['Days to due date','Hours to dispatch','Items','Price R$','Freight R$','Dispatch day','Destination','Seller state'])
  const days=tr(['周一','周二','周三','周四','周五','周六','周日'],['Mon','Tue','Wed','Thu','Fri','Sat','Sun']).map((n,i)=>[i,n])
  return '<div class="shipGrid"><section>'+head(tr('交运时的订单信息','At dispatch'),btn(tr('切换示例','Switch example'),'Ship.example()','tiny'))+
    '<p>'+tr('可编辑示例，适用于巴西境内单一发货州的订单。修改后自动重算。','Editable example for a single Brazilian origin state. Changes update the score.')+'</p><div class="shipInputs">'+
    order.map((v,i)=>field(names[i],i,v,limits[i],'edit',i===5?days:i>5?D.states.map(x=>[x,x]):null)).join('')+
    '</div><p>'+tr('实际签收日期晚于预计签收日计为迟到。测试集平均预测 4.44%，实际迟到 7.42%。模型整体低估风险，建议用于排序。','Late means delivery after the estimated date. Mean test score was 4.44% vs 7.42% observed late. Use for ranking with this underprediction in mind.')+'</p>'+
    btn(tr('测算人力与收益 →','Explore capacity and costs →'),'Ship.show(1)','primary')+'</section><section id="shipScore">'+score()+'</section></div>'
 }
 function scenarios(){
  const [p,c,...other]=settings
  return [...new Set([p,10,14,Math.max(0,p-5),Math.min(100,p+5)])].map(x=>D.replay([x,c,...other]))
 }
 function outcome(){
  const rows=scenarios(),a=rows[0],extra=D.replay([settings[0],Math.min(1000,a.cap+1),...settings.slice(2)])
  const breakEven=a.breakEven===null?(a.cost>0?tr('当前方案无法回本','No break-even at this cost'):tr('无复核成本','No labor cost')):a.breakEven>1?tr('超过 100%，无法回本','Over 100%, no break-even'):rate(a.breakEven)
  const cards=[[tr('需复核','Reviews'),a.alerts],[tr('命中迟到','Late flagged'),a.hits],[tr('精确率','Precision'),rate(a.precision)],[tr('召回率','Recall'),rate(a.recall)]]
  return '<div class="reviewStats">'+cards.map(([label,n])=>'<div><small>'+label+'</small><b>'+n+'</b></div>').join('')+'</div>'+
   '<p>'+tr('误报 '+a.wrong+' 单，漏报 '+a.misses+' 单。其中 '+a.blockedLate+' 单达到预警阈值但名额已满，其余 '+(a.misses-a.blockedLate)+' 单低于阈值。',a.wrong+' false alerts and '+a.misses+' misses. '+a.blockedLate+' late orders exceeded capacity and '+(a.misses-a.blockedLate)+' were below threshold.')+'</p>'+
   '<div class="shipScore"><div><small>'+tr('假设净收益','Scenario net')+'</small><b>'+money(a.net)+'</b></div><div>'+tr('复核工时 ','Hours ')+num(a.hours)+tr(' 小时 · 人工成本 ',' · Cost ')+money(a.cost)+tr(' · 预计避免损失 ',' · Avoided loss ')+money(a.gross)+
   '<p>'+tr('收支平衡所需干预成功率 ','Break-even prevention ')+breakEven+(a.cap<1000?tr('。每天多一个名额，命中增加 '+(extra.hits-a.hits)+' 单，净收益变化 ',' · One more slot per day adds '+(extra.hits-a.hits)+' hits. Net change ')+money(extra.net-a.net):'')+'</p></div></div>'+
   head(tr('相同人力下比较阈值','Thresholds at the same daily cap'),btn(tr('导出策略 CSV','Export policies CSV'),'Ship.csv()','tiny'))+
   table(tr('阈值|复核|命中|误报|漏报|精确率|召回率|假设净收益|方案','Risk|Reviews|Hits|False alerts|Misses|Precision|Recall|Scenario net|Plan'),rows.map((r,i)=>[r.threshold+'%',r.alerts,r.hits,r.wrong,r.misses,rate(r.precision),rate(r.recall),money(r.net),i?btn(tr('试用','Try'),'Ship.use('+r.threshold+')','tiny'):tag(tr('当前','Active'))]))+
   '<p>'+tr('净收益 = 命中数 × 干预成功率 × 单笔可避免损失 − 所有复核人工费。金额为人民币情景假设，与模型输入的巴西雷亚尔分开。没有实际干预结果。','Net = hits × prevention probability × loss avoided per order − labor for all reviews. Costs are illustrative CNY, separate from order prices in BRL. No observed intervention outcomes.')+'</p>'
 }
 function decisions(){
  const names=tr(['风险阈值 %','每日复核名额','分钟 / 单','人工 ¥ / 小时','可避免损失 ¥ / 单','干预成功率 %'],['Risk %','Daily slots','Min / review','Labor ¥ / h','Loss avoided ¥','Prevention %'])
  return '<section>'+head(tr('历史订单回测','Historical replay'),btn(tr('恢复默认','Reset settings'),'Ship.reset()','tiny'))+
   '<p>'+tr('2018 年 · 52,999 单中 3,932 单迟到。按交运先后分配每日名额，不提前查看当天后续订单。14% 阈值来自 2017 年验证集。','2018 · 3,932 late out of 52,999. First eligible orders each day get the slots. The 14% threshold was selected on 2017 validation data.')+'</p><div class="shipInputs plan">'+
   names.map((n,i)=>field(n,i,settings[i],max[i],'set')).join('')+'</div><div id="shipOutcome" aria-live="polite">'+outcome()+'</div></section>'
 }
 // Retain imported orders in this tab only. Historical replay remains independent.
 let batch=[],issue='',start=0
 function replaceBatch(rows){
  if(selected!==null){order=samples[0].slice();global=false}
  selected=null;batch=rows;issue='';start=0
 }
 const columns=['order_id','dispatch_time','days_left','hours_to_dispatch','items','price_brl','freight_brl','destination','origin']
 function parse(text){
  let rows
  try{rows=csv(text,columns)}catch(err){
   throw Error(tr(err.message,'Invalid CSV. Check column headers, quotes and row length against the template.'))
  }
  const seen=new Set()
  if(!rows.length||rows.length>5000)throw Error(tr('需 1 至 5,000 行','Use 1–5,000 rows'))
  return rows.map(([id,time,...rest],i)=>{
   const bad=field=>{throw Error(tr('请检查数据行 ','Check record ')+(i+1)+' · '+field)}
   if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(id))bad('order_id')
   if(seen.has(id))bad(tr('order_id 重复','duplicate order_id'))
   seen.add(id)
   const date=new Date(time+'Z')
   if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(time)||!Number.isFinite(+date)||date.toISOString().slice(0,19)!==time)bad('dispatch_time')
   const values=rest.slice(0,5).map((v,k)=>{
    const n=Number(v)
    if(!/^\d+(?:\.\d+)?$/.test(v)||n>limits[k]||((k===0||k===2)&&!Number.isInteger(n))||(k===2&&!n))bad(columns[k+2])
    return n
   })
   if(!D.states.includes(rest[5]))bad('destination')
   if(!D.states.includes(rest[6]))bad('origin')
   const input=[...values,(date.getUTCDay()+6)%7,rest[5],rest[6]]
   return {id,time,input,risk:D.predict(D.vector(input))}
  }).sort((a,b)=>a.time<b.time?-1:a.time>b.time?1:0)
 }
 function queue(rows=batch){
  let used=0,day=''
  return rows.map(x=>{
   if(day!==x.time.slice(0,10)){day=x.time.slice(0,10);used=0}
   const status=x.risk<settings[0]/100?'routine':used>=settings[1]?'overflow':'review'
   if(status==='review')used++
   return {...x,status}
  })
 }
 function batchPanel(){
  const q=queue(),a=q.filter(x=>x.status==='review').length,b=q.filter(x=>x.status==='overflow').length
  const names=tr({review:'优先复核',overflow:'超出名额',routine:'常规跟踪'},{review:'Review',overflow:'Over cap',routine:'Routine'})
  return '<section>'+head(tr('批量预测','Batch scoring'),'<div class="row">'+btn(tr('下载模板','Template'),'Ship.template()','tiny')+
   '<label class="shipUpload">'+tr('选择 CSV','Choose CSV')+'<input type="file" accept=".csv" onchange="Ship.load(this)"></label></div>')+
   '<p>'+tr('批次仅在本机处理，查看单笔时输入值会存入本机快照。最多 5,000 单。使用匿名编号和当地交运时间，州名填巴西两位代码。按交运顺序分配，决策模拟中的阈值和名额同步生效。','Local only. Inspecting a row saves its inputs locally. Up to 5,000 rows. Use anonymous IDs, local dispatch time and two-letter Brazilian states. Replay settings apply in dispatch order.')+'</p>'+
   (issue?'<p role="alert">'+esc(issue)+'</p>':'')+
   (q.length?'<p>'+tr('阈值 ','Threshold ')+settings[0]+tr('% · 每日复核名额 ','% · Daily slots ')+settings[1]+' '+btn(tr('调整方案','Edit policy'),'Ship.show(1)','tiny')+'</p>'+
    '<div class="row"><b>'+q.length+tr(' 单 · 优先复核 ',' orders · review ')+a+tr(' · 超出名额 ',' · over cap ')+b+' · '+money(a*settings[2]*settings[3]/60)+tr(' 复核成本',' labor')+'</b><div>'+btn(tr('导出全部','Export all'),'Ship.download()')+btn(tr('清空批次','Clear batch'),'Ship.clear()')+'</div></div>'+
    '<div class="row"><small>'+(start+1)+'–'+Math.min(start+20,q.length)+' / '+q.length+'</small><div>'+(start?btn(tr('上一页','Previous'),'Ship.move(-20)'):'')+(start+20<q.length?btn(tr('下一页','Next'),'Ship.move(20)'):'')+'</div></div>'+
    table(tr('匿名编号|交运时间|风险|建议|解释','ID|Dispatch|Risk|Action|Explain'),q.slice(start,start+20).map((x,i)=>[esc(x.id),x.time.replace('T',' '),rate(x.risk),names[x.status],btn('SHAP','Ship.inspect('+(start+i)+')','tiny')])):'')+'</section>'
 }
 function view(){
  return '<div class="row"><div><h1>'+tr('订单预警','Delivery risk')+'</h1><p>Olist · XGBoost · '+tr('巴西电商历史数据，非商业研究演示','Historical Brazilian orders, non-commercial research')+'</p></div><div class="row">'+
   [tr('单笔预测','Score order'),tr('决策模拟','Policy replay')].map((v,i)=>btn(v,'Ship.show('+i+')',tab===i?'primary':'secondary')).join('')+'</div></div>'+(tab?decisions():single()+batchPanel())
 }
 function restore(s){
  ++loadVersion;replaceBatch([])
  settings=defaults.map((v,i)=>{const x=s?.settings?.[i];return Number.isInteger(x)&&x>=0&&x<=max[i]?x:v})
  order=samples[0].slice();tab=s?.tab===1?1:0;global=false
  if(Array.isArray(s?.order)&&s.order.length===8&&limits.every((m,i)=>s.order[i]<=m)&&s.order.slice(6).every(x=>D.states.includes(x))){
   try{D.vector(s.order);order=s.order.slice()}catch{}
  }
 }
 function refresh(){dirty();$('#shipScore').innerHTML=score()}
 function use(p){settings[0]=p;render()}
 return {view,use,restore,parse,queue,
  template(){csvOut('shipping-template.csv',[columns,['EX-1','2018-05-04T09:20:00',3,48,1,129,25,'RJ','SP'],['EX-2','2018-05-04T10:00:00',15,12,2,420,19,'SP','SP']])},
  async load(input){
   const file=input.files[0];if(!file)return
   const version=++loadVersion
   try{
    if(file.size>2000000)throw Error(tr('文件超过 2 MB','File over 2 MB'))
    const text=await file.text()
    if(version!==loadVersion)return
    replaceBatch(parse(text))
   }catch(err){
    if(version!==loadVersion)return
    issue=tr('未导入，仍保留原批次。','Import failed. Previous batch retained. ')+err.message}
   render()
  },
  move(n){start+=n;render()},
  clear(){++loadVersion;replaceBatch([]);render()},
  inspect(i){selected=i;order=batch[i].input.slice();global=false;go(19)},
  download(){exportRecords('delivery-queue.csv',queue().map(x=>({order_id:x.id,dispatch_time:x.time,risk:x.risk,status:x.status,threshold_pct:settings[0],daily_cap:settings[1],review_minutes:settings[2],wage_cny_hour:settings[3],scenario_labor_cny:x.status==='review'?settings[2]*settings[3]/60:0})))},
  snapshot:()=>({settings:settings.slice(),order:order.slice(),tab}),
  show(i){tab=i;render()},scope(){global=!global;refresh()},
  edit(el,i){if(!el.validity.valid){el.reportValidity?.();el.value=order[i];return}selected=null;order[i]=i>=6?el.value:+el.value;global=false;refresh()},
  set(el,i){if(!el.validity.valid){el.reportValidity?.();el.value=settings[i];return}settings[i]=+el.value;dirty();$('#shipOutcome').innerHTML=outcome()},
  example(){selected=null;order=samples[order[0]===3?1:0].slice();global=false;render()},
  reset(){settings=defaults.slice();render()},
  csv(){exportRecords('olist-policies.csv',scenarios().map((p,i)=>({...p,active:i===0,currency:'CNY',hypothetical:true,cohort:'Olist 2018',records:52999})))},
  exportReport(){save('olist-decision.json',JSON.stringify({model:'Olist XGBoost 160',replay:{dataset:'Olist 2018',records:52999,late:3932,days:206,assignment:'dispatch_order',thresholdUnit:'percent',successUnit:'percent',breakEvenUnit:'fraction'},shapUnit:'log_odds',batchStatus:selected===null?null:queue()[selected].status,orderFields:['daysLeft','hours','items','priceBRL','freightBRL','weekdayMon0','destination','origin'],order,explanation: D.explain(D.vector(order)),groups:labels(),meanAbsShap:olistData.importance,currency:'CNY',hypothetical:true,policies:scenarios()},null,2))}
 }
})()
