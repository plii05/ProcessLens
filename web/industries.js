// Each model has its own operating policy. Case data never enters a workspace snapshot.
const Industries=(()=>{
 const E=IndustryEngine,D=Delivery,tr=(zh,en)=>english?en:zh
 const models=[risk_boston311,risk_scms,risk_olist],methods=['raw','platt','isotonic']
 const titles=()=>tr(['市政工单 · Boston 311','医疗采购 · SCMS','电商履约 · Olist'],['City requests · Boston 311','Medical supplies · SCMS','E-commerce · Olist'])
 const methodsLabel=k=>({raw:tr('原始概率','Raw'),platt:'Platt',isotonic:tr('保序回归','Isotonic')})[k]
 const fields=()=>tr({country:'目的国',product:'产品组',vendor:'供应商',subject:'受理部门',reason:'工单类型',source:'来源渠道',hours:'交运前耗时 (h)',items:'商品行数',price:'商品总价 (BRL)',freight:'运费 (BRL)',dest:'收货州',origin:'发货州'},
  {country:'Country',product:'Product group',vendor:'Vendor',subject:'Department',reason:'Reason',source:'Source',hours:'Hours to dispatch',items:'Items',price:'Price (BRL)',freight:'Freight (BRL)',dest:'Destination',origin:'Seller state'})
 const limits={hours:8760,items:10000,price:1e7,freight:1e7}
 const maxima={threshold:100,cap:10000,minutes:1440,wage:100000,loss:1000000,success:100}
 const defaults=i=>({method:'raw',threshold:[25,10,14][i],cap:[50,2,10][i],minutes:10,wage:60,loss:200,success:20})
 const rate=v=>v==null?'—':(v*100).toFixed(2)+'%',fmt=v=>v.toLocaleString('en-US',{maximumFractionDigits:2})
 const stats=a=>'<div class="reviewStats">'+a.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
 let index=0,tab=0,plans=models.map((_,i)=>defaults(i)),row=null,global=false,fromBatch=false
 // Keep incomplete inputs (including empty numeric fields) separate from the last scored case.
 // Neither belongs in snapshot(). Renders can happen on a policy, tab or language change.
 let draft=null,issue=''
 const model=()=>models[index],settings=()=>plans[index]
 function restore(state){
  index=[0,1,2].includes(state?.index)?state.index:0
  tab=[0,1,2,3].includes(state?.tab)?state.tab:0
  plans=models.map((m,i)=>{
   const s=defaults(i),p=state?.plans?.[i]
   if(methods.includes(p?.method))s.method=p.method
   for(const [k,max] of Object.entries(maxima))if(Number.isInteger(p?.[k])&&p[k]>=0&&p[k]<=max)s[k]=p[k]
   return s
  })
  startOver();IndustryBatch.reset()
 }
 function example(i=0){
  const id='EX-'+(i+1),m=model()
  if(index===0)return {id,start:'2019-09-04T09:30:00',due:i?'2019-09-11T17:00:00':'2019-09-04T11:30:00',...m.examples[i]}
  if(index===1)return {id,start:'2014-05-09',due:i?'2014-09-15':'2014-06-11',...m.examples[i]}
  return i?{id,start:'2018-05-04T11:15:00',due:'2018-05-19',hours:12,items:2,price:420,freight:19,dest:'SP',origin:'SP'}:
   {id,start:'2018-05-04T08:30:00',due:'2018-05-07',hours:48,items:1,price:129,freight:25,dest:'RJ',origin:'SP'}
 }
 function vector(r){
  if(index!==2)return E.vector(model(),r)
  const at=E.stamp(r.start,true),end=E.stamp(r.due,false)
  for(const [k,v] of Object.entries(limits))if(!Number.isFinite(r[k])||r[k]<0||r[k]>v)throw RangeError(k)
  if(!D.states.includes(r.origin))throw RangeError('origin')
  return D.vector([Math.floor(end/864e5)-Math.floor(at/864e5),r.hours,r.items,r.price,r.freight,(at.getUTCDay()+6)%7,r.dest,r.origin])
 }
 function score(r,explain=false){
  const x=vector(r),m=model(),raw=index===2?D.predict(x):E.predict(m,x)
  const risk=E.calibrate(m,raw,settings().method)
  if(!explain)return {raw,risk}
  const {sums,expected,margin}=index===2?D.explain(x):E.explain(m,x)
  const outOfRange=x[0]<m.support[0]||x[0]>m.support[1],other=Object.values(r).includes('__OTHER__')
  return {raw,risk,expected,sums,margin,outOfRange,other}
 }
 function startOver(){row=null;global=false;fromBatch=false;draft=null;issue=''}
 function dropBatch(){
  if(!fromBatch)return
  startOver()
  // A replacement file may finish reading after the user opened an old case.
  if(tab===0&&$('#indEdit'))render()
 }
 function select(i){
  if(index===i)return
  index=i;startOver();IndustryBatch.reset();render()
 }
 function set(input,key){
  const v=key==='method'?input.value:Number(input.value)
  if(key==='method'?methods.includes(v):input.value!==''&&Number.isInteger(v)&&v>=0&&v<=maxima[key])settings()[key]=v
  else{input.reportValidity?.();input.value=settings()[key];return}
  render()
 }
 function control(k,name){
  return '<label>'+name+'<input required type="number" min="0" max="'+maxima[k]+'" step="1" value="'+settings()[k]+'" onchange="Industries.set(this,\''+k+'\')"></label>'
 }
 function form(r){
  const text=fields(),clock=index!==1,stamp=tr('当地时间','Local time')
  function input(k,label,type){
   return '<label>'+label+'<input name="'+k+'" type="'+type+'" required value="'+esc(r[k])+'" '+
    (type==='datetime-local'?'step="1"':type==='number'?'min="'+(k==='items'?1:0)+'" max="'+limits[k]+'" step="'+(k==='items'?1:'any')+'"':'')+'></label>'
  }
  function list(k,values){
   return '<label class="'+(index===2?'':'riskWide')+'">'+text[k]+'<select name="'+k+'">'+values.map(v=>'<option value="'+esc(v)+'" '+(v===r[k]?'selected':'')+'>'+esc(v==='__OTHER__'?tr('其他（无独立编码）','Other (unencoded)'):v)+'</option>').join('')+'</select></label>'
  }
  return '<form autocomplete="off" onsubmit="event.preventDefault();Industries.submit(this)" oninput="Industries.pending(this)"><div class="shipInputs">'+
   input('start',tr(['受理时间','发单日期','交运时间'],['Opened','PO sent','Dispatched'])[index],clock?'datetime-local':'date')+
   input('due',tr(['SLA 截止时间','计划交付日','承诺送达日'],['SLA target','Scheduled date','Promised date'])[index],index===0?'datetime-local':'date')+
   (index===2?Object.keys(limits).map(k=>input(k,text[k],'number')).join('')+list('dest',D.states)+list('origin',D.states):
    Object.entries(model().categories).map(([k,values])=>list(k,[...values,'__OTHER__'])).join(''))+
   '</div><div class="row"><small>'+stamp+' · '+tr('输入仅用于本次试算','Session only')+'</small><button type="submit" class="primary">'+tr('计算风险','Score case')+'</button></div><p role="status" id="indEdit">'+editNote()+'</p></form>'
 }
 function editNote(){
  if(!draft)return ''
  if(issue==='invalid')return tr('请检查日期先后、字段范围和类别，再计算风险。','Check dates, limits and categories before scoring.')
  if(issue==='export')return tr('尚未导出报告。请先计算修改后的风险。','Report not exported. Score the edited case first.')
  return tr('输入已变更，请重新计算风险。','Inputs changed. Score the case again.')
 }
 function waiting(){
  return '<p>'+tr('重新计算后，这里将显示最新风险、建议和 SHAP 解释。','Score the case to refresh its risk, recommendation and SHAP explanation.')+'</p>'
 }
 function pending(f,reason=''){
  draft=Object.fromEntries(new FormData(f));issue=reason
  $('#indEdit').textContent=editNote()
  $('#indOutcome').innerHTML=waiting()
 }
 function submit(f){
  const r=Object.fromEntries(new FormData(f))
  for(const k of ['start','due'])if(r[k].length===16)r[k]+=':00'
  if(index===2)for(const k in limits)r[k]=r[k]===''?NaN:+r[k]
  try{score(r)}catch{pending(f,'invalid');return}
  // A hypothetical edit must never inherit a real queue position.
  if(fromBatch&&row.id&&Object.keys(r).every(k=>r[k]===row[k]))r.id=row.id
  row=r;draft=null;issue='';global=false;render()
 }
 function groups(groupIndex=index){
  const f=fields(),days=tr('剩余天数','Days left'),week=tr('开始星期','Weekday')
  return [[days,week,f.subject,f.reason,f.source,tr('受理时刻','Start hour'),tr('时限小时数','Hours allowed')],
   [days,week,f.country,f.product,f.vendor],[days,f.hours,f.items,tr('跨州运输','Interstate'),f.price,f.freight,week,f.dest,f.origin]][groupIndex]
 }
 function bars(e){
  const a=global?(index===2?olistData.importance:model().importance):e.sums,names=groups()
  const max=Math.max(...a.map(Math.abs),1e-12)
  return '<div class="shipBars">'+a.map((v,i)=>({v,i})).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v)).map(({v,i})=>{
   const w=Math.abs(v)/max*(global?100:50)
   return '<div><span>'+names[i]+'</span><i style="--axis:'+(global?0:50)+'%"><b style="left:'+(global?0:v<0?50-w:50)+'%;width:'+w+'%;background:'+(global?'#43649f':v>0?'#c96630':'#008677')+'"></b></i><strong>'+(!global&&v>0?'+':'')+v.toFixed(3)+'</strong></div>'
  }).join('')+'</div>'
 }
 function single(){
  const r=row||example(),input='<div class="shipGrid"><section>'+head(fromBatch?tr('批次试算','From batch'):tr('案例输入','Case details'),'<div class="row">'+[0,1].map(i=>btn(tr('示例 ','Example ')+(i+1),'Industries.sample('+i+')','tiny')).join('')+'</div>')+
   (fromBatch?'<p>'+(r.id?esc(r.id)+' · ':'')+tr('试算不会修改原批次。','Scoring here leaves the batch unchanged.')+'</p>':'')+form(draft||r)+'</section><section id="indOutcome">'
  if(draft)return input+waiting()+'</section></div>'
  const e=score(r,true),s=settings(),high=e.risk>=s.threshold/100
  const status=fromBatch&&r.id?IndustryBatch.status(r.id):null
  const tips=tr(['建议核对工单归属与队列积压。','建议向供应商核实预计发运时间。','建议核对承运进度和预计到货时间。'],
   ['Check department routing and queue backlog.','Confirm the expected ship date with the vendor.','Check shipment progress and ETA.'])
  const hint=status==='overflow'?tr('当日名额已满，本笔未获分派。','Over cap. No review slot was assigned for this day.'):
   index===1?tr('仅供探索，请结合最新交期人工判断。','Exploratory only. Verify the latest delivery plan manually.'):
   !high?tr('低于阈值，按常规跟踪。','Below threshold. Track routinely.'):
   s.cap===0?tr('达到阈值，当前名额为零。','At threshold or above, with no capacity.'):
   (status==='review'?tr('已分配复核名额。','Review slot assigned. '):'')+tips[index]
  return input+
   '<div class="shipScore"><div><small>'+tr('预计逾期风险','Estimated late risk')+'</small><b>'+rate(e.risk)+'</b></div><div>'+tag(methodsLabel(s.method),high?'warm':'blue')+'　'+tr('原始','Raw')+' '+rate(e.raw)+'<p>'+hint+'</p></div></div>'+
   (e.other||e.outOfRange?'<p class="riskWarn">'+tr('存在未编码类别或超出训练期天数范围，请人工核实。','Unencoded category or date span outside training range. Verify manually.')+'</p>':'')+
   head(global?tr('全局重要性','Global importance'):tr('本笔 SHAP 贡献','Case SHAP'),btn(global?tr('查看本笔','This case'):tr('全局重要性','Global importance'),'Industries.toggle()','tiny'))+bars(e)+
   '<p>'+(global?tr('分组 SHAP 绝对值的均值，样本数 ','Mean absolute grouped SHAP, n = ')+fmt(index===2?52999:model().counts[3][0]):
    tr('橙色推高风险，绿色降低风险。原始对数几率从基线 ','Orange raises risk, teal lowers it. Raw log-odds from ')+e.expected.toFixed(3)+' → '+e.margin.toFixed(3))+'</p><p>'+
   tr('SHAP 解释校准前的预测，不能推断因果。','SHAP explains the raw score. Contributions do not establish causality.')+'</p></section></div>'
 }
 function sensitivity(){
  if(index!==0)return ''
  const a=risk_audit.closed_only,b=risk_audit.including_missing_closure
  return '<section>'+head(tr('缺少关闭时间的工单会影响结论吗？','How do missing closure times affect results?'),tag(tr('固定原始模型','Frozen raw model'),'blue'))+
   table(tr('统计范围|工单数|逾期占比|平均预测|AUC|Brier','Cohort|Cases|Overdue|Mean risk|AUC|Brier'),[a,b].map((r,i)=>[i?tr('含未记录关闭时间','Include missing closures'):tr('仅已关闭','Closed only'),fmt(r.n),rate(r.overdue_rate),rate(r.mean),r.auc.toFixed(4),r.brier.toFixed(4)]))+
   '<p>'+tr('另有 ','Another ')+fmt(b.n-a.n)+tr(' 条工单有有效时限但缺少关闭时间，其中 ',' requests have deadlines but no closure time. ')+fmt(b.overdue-a.overdue)+tr(' 条被数据源标为逾期。状态快照无法确认最终结案时间，主回放仍使用已关闭工单。',' were flagged overdue. These snapshot labels cannot establish final closure times. The main replay uses closed requests.')+'</p></section>'
 }
 function diagnostics(){
  const m=model(),s=settings(),p=m.test[s.method],v=m.validation[s.method],d=m.drift
  const [n,y]=m.counts[3],val=m.counts[2],fix=x=>x.toFixed(5)
  const rows=methods.map(k=>{
   const a=m.validation[k],b=m.test[k]
   return [methodsLabel(k)+(k===m.selected?' '+tag(tr('验证期最优','Validation pick'),'blue'):''),fix(a.brier),fix(b.brier),rate(b.ece),b.auc.toFixed(4),b.ap.toFixed(4),rate(b.mean)]
  })
  const bins=p.bins.map(([i,num,pred,observed])=>[i*10+'–'+(i+1)*10+'%',fmt(num),rate(pred),rate(observed),
   '<div class="riskGap"><i style="width:'+100*pred+'%"></i><i style="width:'+100*observed+'%"></i></div>'])
  return '<section>'+head(tr('校准检验','Calibration audit'),tag(tr('后期测试','Later test')+' · '+m.cuts[2]+' → '+m.end,'blue'))+
   stats([[tr('测试记录','Test cases'),fmt(n)],[tr('实际逾期','Observed late'),rate(y/n)],[tr('平均预测','Mean prediction'),rate(p.mean)],['ROC-AUC',p.auc.toFixed(4)]])+
   table(tr('评分方式|验证 Brier|测试 Brier|测试 ECE|测试 AUC|测试 AP|平均预测','Method|Validation Brier|Test Brier|Test ECE|Test AUC|Test AP|Mean risk'),rows)+
   '<p>'+tr('Brier 衡量概率均方误差，ECE 汇总分箱误差，越低越好。AUC 衡量排序，AP 为平均精确率。','Lower Brier and ECE indicate smaller probability and binned calibration errors. AUC measures ranking. AP is average precision.')+'</p>'+
   '<p class="riskWarn">'+tr('验证期按最低 Brier 选出 ','Validation chose the lowest Brier, ')+methodsLabel(m.selected)+
   tr('。该方案在后期的 Brier 高于原始概率，保留原始评分作为基线。','. Its later Brier exceeded the raw baseline. Raw scores remain the default.')+'</p></section>'+
   '<section>'+head(tr('后期结果的波动范围','Uncertainty on later outcomes'),tag(tr('按日重采样 1,000 次','1,000 day-level resamples'),'blue'))+
   '<p>'+tr('原始 AUC 的 95% 区间为 ','Raw AUC 95% interval ')+m.intervals.rawAuc95.map(x=>x.toFixed(3)).join(' – ')+
   tr('。验证期所选方案相对原始概率的 Brier 差值区间为 ','. 95% interval for Brier difference (validation pick minus raw) ')+'['+m.intervals.brierDelta95.map(fix).join(', ')+']'+
   (m.intervals.brierDelta95[0]<=0?tr('。区间跨过零，差异方向仍不确定。','. The interval spans zero. The direction is uncertain.'):tr('。正值表示所选方案误差更大。','. Positive values mean larger error for the selected method.'))+'</p></section>'+sensitivity()+
   '<div class="shipGrid"><section>'+head(tr('分数与实际逾期率','Predicted vs observed'),tag(methodsLabel(s.method)))+
   table(tr('风险区间|笔数|预测|实际|预测 / 实际','Range|Cases|Predicted|Observed|Pred. / obs.'),bins)+
   '<p>'+tr('上方蓝条为平均预测，下方绿条为实际逾期率。仅展示有样本的区间。','Blue shows predicted risk, teal shows observed rates. Empty bins are hidden.')+'</p></section>'+
   '<section>'+head(tr('验证期 → 后期测试','Validation → later test'))+
   table(tr('指标|验证期|后期测试','Measure|Validation|Later test'),[
    [tr('实际逾期率','Observed late'),rate(val[1]/val[0]),rate(y/n)],
    [tr('平均预测','Mean risk'),rate(v.mean),rate(p.mean)],['ECE',rate(v.ece),rate(p.ece)]])+
   '<p class="block">PSI '+d.psi.toFixed(4)+'　·　KS '+d.ks.toFixed(4)+'<br>'+tr('两者衡量原始评分分布的变化。即使分布稳定，也要跟踪真实逾期率。','These measure raw score shifts. Check observed outcomes even if the distribution looks stable.')+'</p>'+
   table(tr('阶段|起始边界|样本数|逾期数','Stage|Start|Cases|Late'),m.counts.map(([n,y],i)=>[tr(['训练','拟合校准','验证','测试'],['Training','Calibration','Validation','Test'])[i],i?m.cuts[i-1]:'—',fmt(n),fmt(y)]))+
   '<p>'+tr('边界筛除 ','Boundary exclusions ')+fmt(m.excluded)+tr(' 笔。校准和验证要求开始与截止时间都在窗口内。','. Calibration and validation require start and due dates in the same window.')+'</p></section></div>'
 }
 function decision(){
  const m=model(),s=settings(),trial=threshold=>E.replay(m.validationReplay,{...s,threshold})
  let best=null
  // Outcomes in the later period cannot affect the choice. A zero net favors no action.
  for(let t=100;t>=0;t-=5){
   const r=trial(t)
   if(r.net>(best?.net??0))best=r
  }
  const later=E.replay(m,s),candidate=E.replay(m,best?{...s,threshold:best.threshold}:{...s,cap:0})
  const comparison=[...new Set([0,5,10,15,20,25,30,40,50,75,100,s.threshold,...(best?[best.threshold]:[])])].sort((a,b)=>a-b)
   .map(t=>({...E.replay(m,{...s,threshold:t}),validationNet:trial(t).net,validationPick:t===best?.threshold,current:t===s.threshold}))
  return {best,later,candidate,comparison}
 }
 function policy(){
  const s=settings(),{best,later:r,candidate,comparison}=decision()
  const choice=best?best.threshold+'%':tr('暂停复核','No review')
  const cash=x=>'¥ '+fmt(x)
  return '<section>'+head(tr('人力与损失假设','Cost assumptions'),btn(tr('恢复默认','Restore defaults'),'Industries.resetPlan()','tiny'))+
   '<div class="shipInputs riskCosts">'+[['minutes',tr('单笔复核（分钟）','Minutes per case')],['wage',tr('时薪（元）','Hourly cost (¥)')],['loss',tr('单笔可避免损失（元）','Avoidable loss (¥)')],['success',tr('干预成功率（%）','Prevention (%)')]].map(([k,n])=>control(k,n)).join('')+'</div>'+
   '<p>'+tr('按当地开始时间分配每日名额。假设净收益 = 命中数 × 干预成功率 × 可避免损失 − 全部复核人工成本。未实测干预效果。','Slots follow local start time. Net = hits × prevention rate × avoidable loss − labor for all reviews. Intervention effects are hypothetical.')+'</p>'+
   stats([[tr('当前复核数','Reviews'),fmt(r.alerts)],[tr('命中逾期','Late cases found'),fmt(r.hits)],[tr('召回率','Recall'),rate(r.recall)],[tr('假设净收益','Scenario net'),cash(r.net)]])+
   table(tr('精确率|误报|漏报|超额未复核|其中逾期|工时|人工成本|保本成功率','Precision|False alarms|Misses|Over cap|Late over cap|Hours|Labor|Break-even rate'),
   [[rate(r.precision),fmt(r.wrong),fmt(r.misses),fmt(r.overflow),fmt(r.blockedLate),fmt(r.hours),cash(r.cost),rate(r.breakEven)]])+
   (r.alerts&&!r.hits?'<p class="riskWarn">'+tr('当前策略有复核成本，但未命中后期逾期记录。请暂缓采用。','The policy consumed review time without finding any late cases. Hold off on adoption.')+'</p>':'')+
   '<div class="decisionStrip"><div><b>'+tr('验证期建议 · ','Validation choice · ')+choice+'</b><p>'+
   tr('验证期净收益 ','Validation net ')+cash(best?.net??0)+'　→　'+tr('后期回放 ','Later replay ')+cash(candidate.net)+' · '+tr('后期命中 ','Later hits ')+fmt(candidate.hits)+'</p></div>'+
   btn(tr('采用该试算方案','Use scenario'),'Industries.apply()','secondary')+'</div><p>'+
   tr('只在验证期按 5 个百分点遍历 0–100% 的阈值，与不复核比较。反复参考后期表现调参后，需另取新样本验证。','Validation only, steps of 5 points from 0 to 100% against no review. Retuning on later results requires a fresh test.')+'</p></section>'+
   '<section>'+head(tr('阈值对比 · 后期回放','Thresholds · later replay'),btn(tr('导出对比 CSV','Export CSV'),'Industries.csv()','tiny'))+
   table(tr('阈值|复核|命中|误报|漏报|召回率|超额|验证净收益|后期净收益','Threshold|Reviews|Hits|False alarms|Misses|Recall|Over cap|Validation net|Later net'),comparison.map(x=>[
    (x.current?tag(x.threshold+'%'):x.threshold+'%')+(x.validationPick?' '+tag(tr('验证选择','Validation pick'),'blue'):''),fmt(x.alerts),fmt(x.hits),fmt(x.wrong),fmt(x.misses),rate(x.recall),fmt(x.overflow),cash(x.validationNet),cash(x.net)]))+'</section>'
 }
 function view(){
  const m=model(),s=settings(),buttons=tr(['单笔预测','批量分派','校准与漂移','决策回放'],['Score case','Batch','Calibration & drift','Decision replay'])
  const notes=tr(['工单受理时预测是否超过 SLA。主回测仅含已关闭工单，可能低估逾期风险。','采购发单时预测逾期。仅供探索，校准期仅 18 笔逾期，测试期仅 30 笔。','交运时预测能否按期送达。此处单独留出后期测试集，与「订单预警」全期样本不同。'],
   ['Predict SLA breaches at opening. The main replay covers closed requests and may understate risk.','Exploratory only. Predict late delivery at PO issue. Only 18 late cases for calibration and 30 for testing.','Predict late delivery at handoff. This later cohort differs from the full Delivery risk study.'])
  return '<div class="row"><div><h1>'+tr('行业预测','Industry risk')+'</h1><p>'+notes[index]+'</p></div>'+'<div class="row">'+tag(tr('本地推理','Local scoring'),'blue')+btn(tr('模型迭代','Model training'),"ModelDesk.select('"+m.id+"')",'tiny')+btn(tr('预警复核 →','Risk reviews →'),'go(21)','tiny')+'</div>'+'</div>'+
   '<section class="riskPanel"><div class="riskChoices">'+titles().map((n,i)=>btn(n,'Industries.select('+i+')',i===index?'primary':'')).join('')+'</div>'+
   '<div class="riskControls"><label>'+tr('评分方式','Scoring method')+'<select onchange="Industries.set(this,\'method\')">'+methods.map(k=>'<option value="'+k+'" '+(k===s.method?'selected':'')+'>'+methodsLabel(k)+'</option>').join('')+'</select></label>'+
   control('threshold',tr('预警阈值（%）','Threshold (%)'))+control('cap',tr('每日复核名额','Reviews per day'))+
   '<div><small>'+tr('后期测试','Later test')+' · '+fmt(m.counts[3][0])+'</small><b>AUC '+m.test[s.method].auc.toFixed(4)+'</b></div></div>'+
   (s.method==='raw'?'':'<p class="riskWarn">'+tr('当前为实验性校准，请先查看后期误差。','Experimental calibration. Check later errors before use.')+'</p>')+'</section>'+
   '<div class="riskTabs">'+buttons.map((n,i)=>btn(n,'Industries.show('+i+')',i===tab?'chosen':'')).join('')+'</div>'+
   [single,IndustryBatch.view,diagnostics,policy][tab]()+
   '<p class="riskFoot">'+tr('示例用于研究，使用前请用本地近期结果复核。切换行业会清空当前导入批次。','Research examples. Check against recent local outcomes. Switching industry clears the imported batch.')+
   '　<a href="https://github.com/plii05/ProcessLens/blob/main/docs/Industries.md" target="_blank" rel="noopener noreferrer">'+tr('数据来源与方法','Sources and methods')+' ↗</a></p>'
 }
 function report(){
  if(tab===0&&draft){
   issue='export';$('#indEdit').textContent=editNote()
   return
  }
  const {id,cuts,end,counts,excluded,validation,test,drift,intervals,selected}=model()
  save(id+'-audit.json',JSON.stringify({version:'2.9.1',id,cuts,end,counts,excluded,validation,test,drift,intervals,closureAudit:index===0?risk_audit:null,validationPick:selected,
   assumptions:settings(),decision:decision(),batch:tab===1?IndustryBatch.summary():null,
   batchStatus:tab===0&&fromBatch&&row?.id?IndustryBatch.status(row.id):null,
   explanation:tab===0?{...score(row||example(),true),groups:groups(),scale:'raw log-odds'}:null,
   notes:'Historical completed cases. Hypothetical benefits only. No uploaded rows or case IDs included.'},null,2))
 }
 return {view,report,model,settings,groups,example,score,select,set,submit,restore,decision,
  snapshot:()=>({index,tab,plans:plans.map(p=>({...p}))}),
  inspect(r){score(r);startOver();row=r;fromBatch=true;tab=0;render()},
  sample(i){startOver();row=example(i);render()},
  pending,dropBatch,
  show(i){tab=i;render()},toggle(){global=!global;render()},
  resetPlan(){plans[index]=defaults(index);render()},
  apply(){const {best}=decision();if(best)settings().threshold=best.threshold;else settings().cap=0;render()},
  csv(){exportRecords(model().id+'-thresholds.csv',decision().comparison.map(x=>({model:model().id,...x})))}
 }
})()
