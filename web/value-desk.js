// The supplement is local to the tracked trial. Live scenario controls never
// modify the settlement, allocation, subsequent rollout budget or decision.
const ValueDesk=(()=>{
 const V=ValueCore
 const {tr,rate,money,number,note,section,stats}=StudyUI
 const t=p=>tr(...p)
 const fields={
  revenue:['销售收入','Sales'],
  cogs:['销售成本','Cost of sales'],
  repayment:['本金回款','Principal collected'],
  refund:['退款','Refunds'],
  reversal:['其他冲销','Other reversals'],
  statement:['账单净销售额','Statement net sales']
 }
 const states={
  none:['待录入','Not entered'],incomplete:['缺少金额','Missing amounts'],mismatch:['账单不符','Statement mismatch'],
  pending:['待确认结算','Pending confirmation'],matched:['已核对','Matched'],invalid:['格式异常','Invalid'],
  stale:['记录已变更','Records changed']
 }
 const choices={expand:['小范围扩大','Expand gradually'],monitor:['继续观察','Monitor'],stop:['暂停推广','Pause rollout'],reconcile:['先核对数据','Reconcile first']}
 const reasons={
  execution:['干预组的实际接受率没有高于对照组，先排查未执行和交叉执行。','Uptake did not exceed control. Check missed actions and crossovers.'],
  records:['先补齐执行回执、结果、处理成本、损失和本次固定投入，并处理分组冲突。','Resolve assignment conflicts and complete receipts, outcomes, expenses, losses and trial fixed spend.'],
  settlement:['请核对 A、B 两组的结算表，确认后再评估完整收益。','Reconcile and confirm both arms before evaluating the combined return.'],
  sample:['样本量或基线平衡尚不满足要求，先查看效果评估。','Review sample size and baseline balance in the effect tab.'],
  interval:['数据不足以估计区间，继续收集独立样本。','More independent observations are needed to estimate an interval.'],
  crossing:['两种收益口径未能一致确认方向。继续跟踪成本和结算结果。','The two net intervals do not establish the same direction. Continue tracking costs and settlement.'],
  positive:['逾期率下降且两种净收益区间下限均为正。扩大前复核产能与新增费用。','Lateness improved and both net intervals are positive. Check capacity and additional costs before expanding.'],
  negative:['两种净收益区间的上限均低于零。先减少执行成本或调整策略。','Both net intervals are below zero. Review costs or revise the intervention.'],
  demo:['演示采用模拟数据，无法据此决定真实投放。','This simulation cannot justify a real rollout.']
 }
 const current=()=>TrialDesk.selected()
 const canEdit=b=>b?.trial?.execution&&(!b.demo||b.practice||b.financeDemo)
 const metrics=(b,m)=>V.evaluate(b,m,Benefits.summarize(b,m))
 function seedDemo(b){
  if(!b.demo)throw Error('Simulation only')
  b.financeDemo=true
  b.trial.execution.finance=V.normalize({
   A:{revenue:42000,cogs:28000,repayment:12000,refund:1100,reversal:200,statement:40700},
   B:{revenue:46000,cogs:30000,repayment:15000,refund:900,reversal:100,statement:45000},
   settled:true,basis:V.evidenceKey(b)
  })
 }
 const range=(ci,fn)=>ci?ci.map(fn).join(' ～ '):'—'
 const pct=x=>rate(x,1)
 const decision=v=>v.reason==='quality'?(v.decision==='stop'?
   tr('逾期率显著上升，请暂停扩大并核查流程。','Late outcomes increased. Pause and investigate the workflow.'):
   tr('尚不能确认逾期率下降，请继续跟踪服务质量。','A decrease in late outcomes is not established. Monitor service quality.')):t(reasons[v.reason])
 function renderDecision(v){
  const q=v.adjusted
  const evidence=q?
   stats([[tr('结算后净收益估计','Adjusted net estimate'),money(q.totalNet),tr('按 B 组分派量','At B volume')+' · '+number(q.volume)],
    [tr('其中销售贡献增量','Added contribution'),money(q.contribution),tr('已扣销售成本及退款冲销','After cost of sales and returns')],
    [tr('本金回款增量','Additional collections'),money(q.repayment),tr('仅列现金流，不计利润','Cash flow only')],
    [tr('试验回报率','Trial ROI'),pct(q.roi),tr('含一次性投入','Includes fixed spend')]])+
   '<details><summary>'+tr('查看收益构成','Review value components')+'</summary>'+
   table(tr('增量项目|金额（元）','Incremental component|Amount (¥)'),[
    [tr('减少的逾期损失','Loss avoided'),money(q.avoidedLoss)],[tr('新增销售收入','Additional sales'),money(q.revenue)],
    [tr('减去销售成本变化','Less change in cost of sales'),money(q.cogs)],[tr('减去退款变化','Less change in refunds'),money(q.refund)],
    [tr('减去其他冲销变化','Less change in reversals'),money(q.reversal)],[tr('减去处理费用变化','Less change in operating expense'),money(q.incrementalCost)],
    [tr('减去一次性支出','Less fixed spend'),money(q.fixed)],[tr('净收益估计','Net estimate'),money(q.totalNet)]])+
   '<p>'+tr('按 B 组实际分派数，将 A 组折算为同等规模。每项变化均保留正负号。减少损失与销售贡献相加后，扣除新增处理费及一次固定投入。','Scale A to the size of assigned B. Changes retain their signs. Add avoided loss and contribution, then deduct extra processing and fixed spend once.')+'</p></details>':''
  return section(tr('收益与推广建议','Value and rollout'),
   '<div class="vdAdvice '+v.decision+'"><b>'+t(choices[v.decision])+'</b><span>'+decision(v)+'</span></div>'+
   evidence+'<small>'+tr('采用原分组。建议仅供人工复核，不会自动扩大干预。','Uses original assignments. Guidance only, with no automatic rollout.')+'</small>',
   tag((v.simulated?tr('模拟 · ','Simulation · '):'')+t(states[v.state]),v.state==='matched'&&!v.simulated?'':'warm'))
 }
 function controls(b,v){
  if(!canEdit(b))return b.demo?section(tr('财务对账','Reconciliation'),
    btn(tr('试用模拟对账','Try simulated settlement'),'TrialDesk.returnsDemo()','secondary')):''
  const x=v.finance
  const grid=V.fields.map(k=>'<div class="vdRow"><span>'+t(fields[k])+'</span>'+['A','B'].map(a=>
    '<input type="number" step="0.01" min="0" max="1000000000000" name="'+a+'_'+k+'" value="'+(x?.[a][k]??'')+'" aria-label="'+a+' '+t(fields[k])+'" placeholder="—">').join('')+'</div>').join('')
  const isOpen=v.state!=='matched'||b.financeDemo
  return '<section class="studyCard vdBook"><details'+(isOpen?' open':'')+'><summary>'+tr('财务对账','Reconciliation')+' · '+t(states[v.state])+'</summary>'+
   '<p>'+tr('填写同一期间的整组金额（元）。未知留空，确定没有才填 0。账单净销售额取自独立结算单，应等于销售收入减退款和其他冲销。','Use whole-arm amounts in ¥ for one period. Leave unknowns blank and enter 0 only for confirmed zero. Statement net sales must equal sales less refunds and other reversals.')+'</p>'+
   (v.state==='stale'?note(tr('上次确认后，执行或成本数据已更改。请核查原始凭证并重新确认。','Execution or costs changed since confirmation. Review and reconfirm.'),true):'')+
   '<form id="vdForm" data-basis="'+V.evidenceKey(b)+'" onsubmit="event.preventDefault();ValueDesk.submit(this)" oninput="ValueDesk.changed(this,event.target)">'+
   '<div class="vdColumns"><div><div class="vdRow vdHeading"><b>'+tr('核对项目','Item')+'</b><b>'+tr('A 对照','A Control')+'</b><b>'+tr('B 干预','B Treatment')+'</b></div>'+grid+
   '<div class="vdRow vdGap" aria-live="polite"><b>'+tr('账单差额','Difference')+'</b>'+['A','B'].map(k=>'<strong id="vdGap'+k+'">'+money(v.gaps[k])+'</strong>').join('')+'</div></div>'+
   '<div class="vdExplain"><b>'+tr('避免重复计算','Avoid double counting')+'</b><p>'+tr('退款和冲销按正数分别填报，不要重复录入已记为逾期损失的金额。销售成本不含执行台账中的处理费。','Enter distinct refunds and reversals as positive amounts. Exclude losses or operating expenses already logged.')+'</p><p>'+
   tr('本金回款反映现金流，单独列示。账单差额按净销售额减账单数计算。','Principal is separate cash flow. Difference is calculated net sales less the statement amount.')+'</p>'+
   '<small>'+tr('仅在本机保存。导出的 JSON 含两组结算汇总。模拟数据退出即清除。','Stored locally only. JSON includes settlement totals. Simulations are discarded on exit.')+'</small></div></div>'+
   '<label class="vdConfirm"><input name="settled" type="checkbox" '+(v.state==='matched'?'checked':'')+'> '+tr('已核对两组凭证、退款和冲销，观察期已结束','I checked both arms, refunds and reversals after the observation window closed')+'</label>'+
   '<div class="row"><button class="primary" type="submit">'+tr('保存并复算','Save and calculate')+'</button><button type="button" onclick="ValueDesk.zeros(this.form)">'+tr('无销售与回款，空项填 0','No sales or collections, fill blanks with 0')+'</button>'+
   (x?'<button type="button" onclick="ValueDesk.clear()">'+tr('清除对账表','Clear supplement')+'</button>':'')+'</div>'+
   '<div id="vdError" role="status">'+(v.state==='mismatch'?tr('差额不为零，请核对两组账单。','Review nonzero differences.'):v.state==='incomplete'?tr('草稿中有 ','Draft has ')+v.missing.length+tr(' 个金额待填。',' missing amounts.'):'')+'</div></form></details></section>'
 }
 function changed(form,target){
  if(target!==form.elements.settled)form.elements.settled.checked=false
  for(const a of ['A','B']){
   const vals=['revenue','refund','reversal','statement'].map(k=>form.elements[a+'_'+k])
   const [gross,refund,reversal,statement]=vals.map(f=>Math.round(Number(f.value)*100))
   const diff=vals.every(f=>f.value!==''&&f.validity?.valid!==false)?(gross-refund-reversal-statement)/100:null
   const item=$('#vdGap'+a)
   item.textContent=money(diff)
   item.className=diff?'vdAlert':''
  }
  $('#vdError').textContent=tr('尚未保存。当前建议和导出仍使用上次保存的数据。','Unsaved changes. The decision and export still use the last saved values.')
 }
 function zeros(f){
  if(!confirmUI(tr('确认两组所有空项金额均为零？','Confirm zero for every blank amount in both arms?')))return
  for(const a of ['A','B'])for(const k of V.fields){
   const field=f.elements[a+'_'+k]
   if(field.value===''&&!field.validity?.badInput)field.value='0'
  }
  changed(f)
 }
 function refresh(b){
  if(!b.demo)persist()
  render()
  $('#vdTop')?.scrollIntoView?.({block:'start'})
 }
 function submit(form){
  const b=current()
  if(!canEdit(b)||page!==23||form!==$('#vdForm'))return
  try{
   const x=form.elements,settled=x.settled.checked,basis=V.evidenceKey(b)
   if(basis!==form.dataset.basis)throw Error(tr('数据已变化，请重新打开收益页。','Records changed. Reopen the economics tab.'))
   const entry={settled,basis}
   for(const a of ['A','B']){
    entry[a]={}
    for(const k of V.fields){
     const f=x[a+'_'+k]
     if(f.validity?.valid===false||f.value!==''&&!/^\d+(?:\.\d{1,2})?$/.test(f.value))
      throw Error(tr('金额须为非负数，最多两位小数。','Use nonnegative amounts with at most two decimals.'))
     entry[a][k]=f.value===''?null:Number(f.value)
    }
   }
   const clean=V.normalize(entry)
   const m=TrialCore.evaluate(b.rows,b.trial)
   const computed=V.evaluate(b,m,Benefits.summarize(b,m),clean)
   if(settled&&(computed.state!=='matched'||!computed.base))
    throw Error(computed.state!=='matched'?tr('请补齐两组金额并确保两组差额为零。取消勾选可保存草稿。','Complete both arms and balance the statements. Uncheck to save a draft.'):
     tr('请先补齐执行和成本记录。取消勾选可保存草稿。','Complete execution and cost records. Uncheck to save a draft.'))
   b.trial.execution.finance=clean
   refresh(b)
  }catch(e){$('#vdError').textContent=e.message}
 }
 function clear(){
  const b=current()
  if(page===23&&canEdit(b)&&confirmUI(tr('仅清除本批对账表，保留执行及成本记录？','Clear this supplement and retain execution records and costs?'))){
   delete b.trial.execution.finance
   refresh(b)
  }
 }
 const sensitivity=(q,a,c)=>{
  const s=V.scenario(q,{valuePct:a,costPct:c})
  return '<b>'+money(s.totalNet)+'</b><span>ROI '+pct(s.roi)+'</span>'
 }
 function sandbox(v){
  const q=v.adjusted||v.base
  if(!q)return ''
  const label=v.adjusted?tr('结算后估计','Adjusted estimate'):tr('仅损失与处理费','Loss and expense only')
  const slider=(k,title)=>'<label>'+title+' <output id="vd'+k+'">100%</output>'+
   '<input type="range" min="0" max="200" step="5" name="'+k+'" value="100"></label>'
  return section(tr('保本与敏感性分析','Break-even and sensitivity'),
   stats([[tr('每笔保本需减少损失','Loss to avoid per case'),money(Math.ceil(q.breakEvenPer*100-1e-8)/100)],
    [tr('保本所需分派量','Break-even volume'),q.breakEvenVolume===null?tr('无法回本','Unattainable'):number(q.breakEvenVolume)],
    [tr('净收益 95% 区间','95% net interval'),range(q.ci,money)],
    [tr('ROI 95% 条件区间','Conditional 95% ROI interval'),range(q.roiCi,pct)]])+
   '<p>'+tr('保本量按当前单笔贡献和固定投入估算。净收益区间固定补充结算总额，仅反映逐笔损失与处理成本的波动。ROI 区间还固定本次新增投入，投入不为正时不计算 ROI。','Break-even assumes constant unit economics and fixed costs. The net interval fixes supplemental totals and varies case losses and costs. ROI also fixes incremental spend and requires positive spend.')+'</p>'+
   '<form id="vdScenario" class="vdScenario" oninput="ValueDesk.adjust(this)" onsubmit="event.preventDefault()">'+
    slider('valuePct',tr('新增价值比例','Incremental value'))+slider('costPct',tr('新增处理费用比例','Extra processing cost'))+
    '<div aria-live="polite"><small>'+tr('情景净收益','Scenario net')+'</small><div id="vdResult">'+sensitivity(q,100,100)+'</div></div>'+
    '<button type="button" onclick="this.form.reset();ValueDesk.adjust(this.form)">'+tr('重置','Reset')+'</button></form>'+
    '<small>'+tr('100% 为原估计。调整新增价值和变动费用，固定投入不变。情景不改变结算值或推广建议。','100% restores the estimate. Fixed spend stays unchanged. Scenarios do not affect settlement or advice.')+'</small>',tag(label,'blue'))
 }
 function adjust(f){
  const b=current(),m=TrialCore.evaluate(b.rows,b.trial),v=metrics(b,m)
  const a=Number(f.elements.valuePct.value),c=Number(f.elements.costPct.value)
  $('#vdvaluePct').textContent=a+'%'
  $('#vdcostPct').textContent=c+'%'
  $('#vdResult').innerHTML=sensitivity(v.adjusted||v.base,a,c)
 }
 function view(b,m){
  const v=metrics(b,m)
  return '<div id="vdTop">'+renderDecision(v)+sandbox(v)+controls(b,v)+'</div>'
 }
 function report(b,m){
  const v=metrics(b,m)
  if(v.finance)delete v.finance.basis
  return {...v,currency:'CNY',scope:'Assigned B volume. Only matched supplements affect adjusted net. Repayment is cash flow, excluded from profit.',
   uncertainty:'Conditional on supplemental totals and, for ROI, observed incremental spend. No case-level variance for added sales.',
   advice:decision(v),scenarioIncluded:false}
 }
 return {view,submit,changed,zeros,adjust,clear,report,seedDemo}
})()
