// Local validation desk. Workspace snapshots persist only queue assumptions.
const ImpactDesk=(()=>{
 const {tr,number,rate,points,title,stats,note,section}=StudyUI
 const routes=['#impact','#impact-timer','#impact-cost','#impact-usage','#impact-abc']
 let current=0,epoch=0,parsed=null,cost=null,error='',loading=false
 const tab=()=>current
 function leave(){ImpactTimer.leave();ImpactABC.leave()}
 function open(i=0){
  if(!Number.isInteger(i)||!routes[i])return
  if(i!==current)leave()
  current=i
  go(27)
 }
 function route(hash){const i=routes.indexOf(hash);if(i>=0)open(i)}
 function snapshot(){return {replay:ImpactReplay.snapshot()}}
 function restore(s){
  epoch++;current=0;loading=false;parsed=cost=null;error=''
  ImpactReplay.restore(s?.replay);ImpactTimer.restore();ImpactABC.restore();ImpactUsage.reset()
 }
 const quality=k=>({
  pass:tr('满足预设质量界限','Meets the quality margin'),
  fail:tr('低于预设质量界限','Below the quality margin'),
  uncertain:tr('证据不足以判断','Inconclusive'),
  descriptive:tr('仅描述，不作判定','Descriptive only'),
  missing:tr('缺少正确数','Missing correct counts')
 })[k]
 const label=r=>r.synthetic?tr('模拟示例，不能用于业绩证明','Synthetic example, excluded from performance claims'):tr('本地导入，来源由使用者核对','Local import, provenance supplied by operator')
 function reasons(r){
  const messages={
   synthetic:label(r),
   dependent:tr('未确认各对独立，不计算区间','Independence unconfirmed. Intervals withheld'),
   unverified:tr('尚未确认按统一标准复核两组正确数','Consistent validation of both arms is unconfirmed'),
   small:tr('少于 10 对，仅作探索','Under 10 pairs, exploratory only'),
   qualityMissing:tr('缺少正确数，无法判断质量','Correct counts missing'),
   qualityNoInterval:tr('正确率差异区间不可用','No accuracy interval available'),
   minutesMissing:tr('工时记录不全','Time records incomplete'),
   costMissing:tr('实付费用不全，直接费用差未知','Charges incomplete, direct savings unknown'),
   reviewMissing:tr('复核量不全','Review counts incomplete'),
   tokensMissing:tr('Token 记录不全','Token counts incomplete'),
   unequalBatchSizes:tr('批量不同，逐对均值与全量结果权重不同','Unequal sizes. Pair means and pooled estimates weight tasks differently'),
   scenarioMissing:tr('填写时薪和一次性投入后才能估算净值','Enter hourly value and setup cost for a scenario')
  }
  return r.flags.map(k=>messages[k])
 }
 const dec=x=>number(x,6)
 const interval=(v,f=dec)=>v?v.map(f).join(' ～ '):'—'
 function lines(r){
  const names=[
   ['reviewed',tr('复核量','Reviewed')],['reviewRate',tr('复核比例','Review rate'),rate,points],
   ['correct',tr('正确数','Correct')],['accuracy',tr('正确率','Accuracy'),rate,points],
   ['minutes',tr('人工分钟','Labor minutes')],['input_tokens','Input tokens'],['output_tokens','Output tokens'],
   ['api_cost',tr('API 实付','API charges')],['other_cost',tr('其他变动支出','Other variable costs')],['direct',tr('直接费用合计','Direct charges')]
  ]
  return names.map(([k,name,fmt=dec,diff=fmt])=>[name,fmt(r.baseline[k]),fmt(r.assisted[k]),diff(r.delta[k])])
 }
 const direction=()=>tr('正确数与正确率按辅助组减基线组，其余按基线组减辅助组。正值表示正确更多或消耗更少。缺失值显示为 —。','Correctness is assisted minus baseline. Resource savings are baseline minus assisted. Positive means more correct or fewer resources. A dash denotes missing data.')
 const meanRows=r=>[['accuracy',tr('正确率变化','Accuracy change'),points],['minutes',tr('节省分钟','Minutes saved'),dec],['direct',tr('直接费用差','Charges saved'),dec]]
  .map(([k,name,f])=>[name,f(r.ci.mean[k]),interval(r.ci[k],f)])
 const guardText=r=>tr('每对等权。允许正确率最多下降 '+dec(r.settings.marginPP)+' 个百分点。至少 10 个独立配对且两组正确数已核验时，用双侧 95% 配对 t 区间判断，区间下限须高于负界限。','Each pair has equal weight. Maximum allowed loss is '+dec(r.settings.marginPP)+' pp. For at least 10 independent pairs with verified labels, the lower end of the paired two-sided 95% t interval must exceed the negative margin.')
 const scenarioText=()=>tr('情景净值 = 直接费用差 + 节省分钟 × 时薪 ÷ 60 − 一次性投入。节省工时不一定减少工资支出。','Modeled net = direct savings + minutes saved × hourly value ÷ 60 − setup cost. Released time may have no cash impact.')
 function controls(r){
  const cfg=r.settings
  const input=(k,t,max,step)=>`<label>${t}<input type="number" name="${k}" step="${step}" min="0" max="${max}" value="${cfg[k]??''}" ${k==='marginPP'?'required':''}></label>`
  const check=(k,t)=>`<label><input type="checkbox" name="${k}" ${cfg[k]?'checked':''}>${t}</label>`
  return `<form id="impactAdjust" onsubmit="event.preventDefault();ImpactDesk.apply(this)" oninput="this.querySelector('small').hidden=false">
   <div class="studyFields">${input('hourly',tr('时薪','Hourly value')+' · '+r.currency,1e9,.000001)}
    ${input('fixed',tr('一次性投入','Setup cost')+' · '+r.currency,1e9,.000001)}
    ${input('marginPP',tr('允许下降的百分点','Margin in pp'),100,.001)}</div>
   <div class="impactChecks">${check('independent',tr('各配对批次相互独立','Batch pairs are independent'))}
    ${check('verified',tr('两组正确数已按同一标准核验','Both arms scored to the same standard'))}
    <button type="submit" class="primary">${tr('应用并核算','Apply settings')}</button></div>
   <small hidden>${tr('设置尚未应用。下方结果与导出沿用已应用的设置。','Edits pending. Results and exports reflect the last applied settings.')}</small></form>`
 }
 function summary(r){
  return section(tr('核算条件','Analysis settings'),controls(r)+note(guardText(r)),tag(label(r),r.synthetic?'warm':'blue'))+
   stats([[tr('批次配对','Batch pairs'),number(r.n),number(r.total)+tr(' 项 / 组',' tasks per arm')],
    [tr('节省工时','Time saved'),number(r.delta.minutes,3),tr('分钟','minutes')],
    [tr('直接费用差','Direct savings'),dec(r.delta.direct),r.currency],
    [tr('情景净值','Modeled net'),dec(r.scenario.net),r.currency+tr(' · 估算',' · estimate')]])+
   section(tr('逐对质量判断','Pair-level quality')+' · '+quality(r.quality),
    table(tr('指标|每对平均|95% 区间','Metric|Mean per pair|95% interval'),meanRows(r))+
    note(reasons(r).join(english?'. ':'。'),true))+
   section(tr('全量对照','Pooled totals')+' · '+r.currency,
    table(tr('指标|基线组|辅助组|差值','Metric|Baseline|Assisted|Difference'),lines(r))+
    note(direction())+note(scenarioText()))
 }
 function costPanel(){
  const tools=btn(tr('下载空表','Blank CSV'),'ImpactDesk.template()','secondary')+
   btn(tr('示例 CSV','Example CSV'),'ImpactDesk.template(true)','secondary')+
   btn(tr('试用模拟数据','Load example'),'ImpactDesk.example()','secondary')+
   (cost||loading||error?btn(tr('清除','Clear'),'ImpactDesk.clear()','secondary'):'')
  const file=`<div class="impactFiles"><label>${tr('选择本地配对表','Select a local CSV')}<input type="file" accept=".csv,text/csv" onchange="ImpactDesk.file(this.files[0])"></label><div class="row">${tools}</div></div>`
  const intro=tr('每对使用同等工作量的两个批次，分别记录原流程与 ProcessLens 辅助流程。仅在本页内存中处理，刷新、切换工作区或恢复快照将清空。','Pair equal-sized batches processed with the original workflow and ProcessLens. Data stays in memory until reload, workspace change or snapshot restore.')
  const fields=tr('同一个 pair 填两行。arm 分别为 baseline、assisted。total、reviewed、correct 为任务总量、复核量、全量正确数。minutes 为总人工分钟。按相同币种填 API 账单金额及其他变动费用，剔除人工和一次性投入。已确认无支出填 0，缺失留空。','Use two rows per pair with arms baseline and assisted. Record total, reviewed and correct across all tasks, labor minutes, tokens, and invoiced API and other variable charges in one currency. Exclude labor and setup costs. Enter zero for confirmed none and leave unknown values empty.')
  const info=section(tr('对比两种工作方式','Compare workflows'),'<p>'+intro+'</p>'+file+
   '<details><summary>'+tr('填写说明','Column guide')+' · CSV / UTF-8 / 5 MB</summary><p>'+fields+'</p><code>'+ImpactCore.header+'</code></details>'+
   note(loading?tr('正在读取…','Reading…'):esc(error),!!error))
  return info+(cost?summary(cost):note(tr('先用示例熟悉核算口径，再导入脱敏记录。金额按账单填写，无法通过 Token 数反推实付。','Try the example before importing de-identified records. Enter billed charges. Token counts cannot establish actual spend.')))
 }
 function clear(){
  epoch++;loading=false;error='';parsed=cost=null
  if(page===27&&current===2)render()
 }
 function load(text){
  epoch++;loading=false;error='';parsed=cost=null
  try{
   const p=ImpactCore.parse(text,english)
   cost=ImpactCore.evaluate(p,{},english)
   parsed=p
  }catch(e){error=e.message}
  if(page===27&&current===2)render()
 }
 async function file(f){
  if(!f)return
  const id=++epoch
  loading=true;error='';parsed=cost=null;render()
  try{
   if(f.size>ImpactCore.limits.bytes)throw Error()
   const text=await f.text()
   if(id===epoch)load(text)
  }catch{
   if(id!==epoch)return
   loading=false
   error=tr('无法读取，请选择 5 MB 以内的 UTF-8 CSV 文件。','Cannot read file. Choose a UTF-8 CSV of up to 5 MB.')
   if(page===27&&current===2)render()
  }
 }
 function apply(f){
  if(!parsed)return
  const el=f.elements,val=k=>el[k].value===''?null:Number(el[k].value)
  try{
   cost=ImpactCore.evaluate(parsed,{hourly:val('hourly'),fixed:val('fixed'),marginPP:val('marginPP'),
    independent:el.independent.checked,verified:el.verified.checked},english)
   error='';render()
  }catch(e){popup(tr('请核对设置','Review settings'),esc(e.message))}
 }
 function template(demo=false){save(demo?'impact-example.csv':'impact-template.csv',demo?ImpactCore.example():ImpactCore.header+'\r\n')}
 function example(){load(ImpactCore.example())}
 const sourceName=id=>id==='assistant'?tr('助手','Assistant'):id==='routing'?tr('分派对照','Routing'):id
 function usage(){
  const {session:s,history:h,channels}=ImpactUsage.report()
  return section(tr('当前工作区 · 本次会话','This workspace session'),
   stats([[tr('模型请求','Requests'),number(s.requests),tr('成功 ','Successful ')+s.succeeded],
    [tr('返回用量','Metered'),s.metered,tr('进行中 ','Pending ')+s.pending],
    [tr('已知输入','Known input'),number(s.inputTokens),'tokens'],
    [tr('已知输出','Known output'),number(s.outputTokens),'tokens']])+
   table(tr('来源|请求|成功|有用量|输入 Token|输出 Token','Source|Requests|Successful|Metered|Input tokens|Output tokens'),
    channels.map(g=>[sourceName(g.channel),g.requests,g.succeeded,g.metered,number(g.inputTokens),number(g.outputTokens)]))+
   note(tr('失败 '+s.failed+' 次，缺少用量 '+s.missing+' 次。只统计本页发起的模型请求，不重复计入恢复的评测记录。刷新页面后清空。','Failed '+s.failed+', missing usage '+s.missing+'. Only new model requests in this tab count. Restored evaluations are excluded. Reload clears the counters.'),!!(s.failed||s.missing))+
   note(tr('这里只记录次数与 Token 数，不保存请求内容。实际收费以账单为准。','This meter keeps counts only. Use the provider invoice for billed costs.')),
   btn(tr('前往助手','Open assistant'),'go(11)','secondary')+btn(tr('更新统计','Refresh totals'),'render()','secondary'))+
   section(tr('历史记录 · PL100 v3','Earlier evaluation · PL100 v3'),
    table(tr('题组|请求数|输入 Token|输出 Token','Set|Requests|Input tokens|Output tokens'),h.groups.map(g=>[g.group,g.requests,number(g.inputTokens),number(g.outputTokens)]))+
    note(tr('来自仓库 docs/PL100-v3.md。两组均为模拟题上的真实请求，与当前会话及导入账单分开统计。','Source in repository, docs/PL100-v3.md. These are recorded model calls on synthetic tasks, separate from this session and uploaded charges.')),
    btn(tr('核对费用','Review charges'),'ImpactDesk.open(2)','secondary'))
 }
 function report(){
  return {version:'2.9.1',generatedAt:new Date().toISOString(),
   scope:'Independent evidence sources. Do not pool. No verified enterprise return.',
   replay:ImpactReplay.report(),timer:ImpactTimer.report(),abc:ImpactABC.report(),usage:ImpactUsage.report(),
   accounting:cost?JSON.parse(JSON.stringify(cost)):null,
   importStatus:loading?'pending':error?'invalid':cost?'loaded':'empty',realizedNet:null}
 }
 function exportJSON(){ImpactTimer.pause();ImpactABC.pause();save('processlens-impact.json',JSON.stringify(report(),null,2))}
 function markdown(){
  const r=report(),{replay:q,timer:t,accounting:a}=r,s=q.summary,u=r.usage.session
  const blocks=[],add=x=>blocks.push(x)
  const grid=(headers,rows)=>[headers,headers.map(()=>'---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')
  add('# ProcessLens · '+tr('业务验证','Impact validation')+' v'+r.version)
  add(r.generatedAt+' · '+tr('各项证据单独解读。尚未验证企业实际净收益。','Read each source separately. Enterprise net benefit remains unverified.'))
  add('## 1 · '+tr('历史工单回放','Historical queue replay'))
  add(tr('数据源','Source')+' · '+q.source+' · '+s.queued+tr(' 笔待审，每日上限 ',' queued, daily cap ')+q.settings.cap)
  add(grid(tr(['策略','复核','命中','可按时审完的命中','召回率','情景净值 CNY'],['Policy','Reviews','Hits','Feasible hits','Recall','Modeled net CNY']),
   q.policies.map((p,i)=>[tr(['先到先审','临近时限','风险模型'],['First in','Earliest due','Highest risk'])[i],p.reviews,p.hits,p.feasibleHits,rate(p.recall),dec(p.scenarioNet)])))
  add(tr('模型相对临期优先的命中差 ','Risk minus earliest due hits ')+s.difference+tr('。按开始日的 95% 区间为 ','. Start-day 95% interval ')+interval(s.interval95)+tr('，按决策日为 ','. Decision-day interval ')+interval(s.queueInterval95)+(english?'.':'。'))
  const p=q.settings
  add(tr('假设每笔复核 '+p.minutes+' 分钟、时薪 ¥'+p.wage+'、每避免一次超时价值 ¥'+p.value+'、干预成功率 '+p.prevention+'%。假设名额可并行复核，只有能按时审完的命中才计入情景收益。未观测实际干预。','Assumptions per review '+p.minutes+' min, ¥'+p.wage+'/h, ¥'+p.value+' per avoided breach, '+p.prevention+'% prevention. Only timely hits count toward value, assuming parallel review. No observed interventions.'))
  add('## 2 · '+tr('单人计时 · 模拟审批','Single-operator timing · synthetic tasks'))
  add(t.completed+'/'+t.planned+tr(' 题已完成，已中断 ',' completed, interruptions ')+t.interruptions)
  if(t.comparison){
   add(grid(tr(['方式','正确率','平均秒数','误归档','多余复核'],['Method','Accuracy','Mean seconds','False archives','Excess reviews']),[t.manual,t.assisted].map((arm,i)=>[i?tr('辅助','Assisted'):tr('人工','Manual'),rate(arm.accuracy),number(arm.meanMs/1000,3),arm.falseArchive,arm.unnecessaryReview])))
   add(tr('平均每题节省秒数 ','Seconds saved per task ')+number(t.comparison.savedMsPerTask/1000,3)+' · '+tr('正确率变化 ','Accuracy change ')+points(t.comparison.accuracyDelta))
  }else add(tr('本轮尚未完成，不推算节省。','No savings inferred from an incomplete run.'))
  if(r.abc.status!=='idle'){
   add('### '+tr('三组审核实验','ABC review')+' · '+r.abc.completed+'/24')
   if(r.abc.status==='complete')for(const k of ['single','batch']){
    add(k==='single'?tr('单笔','Single'):tr('批量','Batch'))
    add(grid(tr(['方式','秒 / 单','较 A 节时','正确率','误归档','多余复核'],['Arm','s / case','Savings vs A','Accuracy','False archive','Extra review']),
     r.abc[k].map(v=>[v.arm,number(v.msPerCase/1000,3),rate(v.reduction),rate(v.accuracy),v.falseArchive,v.unnecessaryReview])))
   }
  }
  add('## 3 · '+tr('配对批次','Paired batches'))
  if(a){
   add(label(a)+' · '+a.n+tr(' 对，每组 ',' pairs, tasks per arm ')+a.total+' · '+a.currency)
   add(grid(tr(['指标','基线','辅助','差值'],['Metric','Baseline','Assisted','Difference']),lines(a)))
   add(direction())
   add(grid(tr(['指标','逐对均值','95% 区间'],['Measure','Pair mean','95% interval']),meanRows(a)))
   add(quality(a.quality)+' · '+guardText(a))
   add(tr('时薪 ','Hourly value ')+dec(a.settings.hourly)+' · '+tr('投入 ','Setup ')+dec(a.settings.fixed)+' · '+tr('情景净值 ','Modeled net ')+dec(a.scenario.net))
   add(scenarioText())
   if(a.flags.length)add(reasons(a).join(english?'. ':'。'))
  }else add(tr('没有已核算的配对表。','No evaluated data.')+' ('+r.importStatus+')')
  add('## 4 · '+tr('模型请求 · 当前会话','Model requests · current session'))
  add(tr('共 '+u.requests+' 次请求，已计量 '+u.metered+' 次，失败 '+u.failed+' 次，等待 '+u.pending+' 次，缺少用量 '+u.missing+' 次。','Requests '+u.requests+', metered '+u.metered+', failed '+u.failed+', pending '+u.pending+', missing usage '+u.missing+'.'))
  if(u.requests)add(grid(tr(['来源','请求数','有用量','输入','输出'],['Source','Requests','Metered','Input','Output']),
   r.usage.channels.filter(g=>g.requests).map(g=>[sourceName(g.channel),g.requests,g.metered,number(g.inputTokens),number(g.outputTokens)])))
  add('Input tokens '+number(u.inputTokens)+' · Output tokens '+number(u.outputTokens)+' · '+tr('费用以账单为准。','Reconcile against invoices.'))
  return blocks.join('\n\n')+'\n'
 }
 function brief(){ImpactTimer.pause();ImpactABC.pause();save('processlens-impact.md',markdown())}
 function help(){
  popup(tr('如何验证','Validation guide'),'<p>'+tr('先在相同的复核名额下比较命中，再用计时任务检查操作速度与准确率。若要核算费用，在配对表中记录批次总工时、全量正确数和账单金额。','Compare hits at equal capacity, then run timed tasks to check speed and accuracy. For cost analysis use matched batch totals, correct counts and billed charges.')+'</p><p>'+
   tr('报告只包含已应用的设置。JSON 包含完整计时轮次的逐题记录和匿名汇总，不含上传表格、配对编号或助手文本。需要核对随机干预的实际回款时，请打开干预实验。','Reports use applied settings. JSON includes completed timing observations and aggregate counts. Uploaded rows, pair IDs and assistant text are excluded. Use the intervention ledger for randomized cash outcomes.')+'</p>')
 }
 function view(){
  const labels=tr(['等量回放','人工计时对照','费用与质量','API 用量','三组审核实验'],['Equal-capacity replay','Timed comparison','Cost & quality','API usage','ABC review'])
  const menu=labels.map((t,i)=>`<button aria-pressed="${current===i}" class="${current===i?'chosen':''}" onclick="ImpactDesk.open(${i})">${t}</button>`).join('')
  return '<div class="impactWrap">'+title(tr('业务验证','Impact validation'),
   tr('分别检验复核命中、人工耗时与直接费用。各项结果独立解读。','Test review yield, operator time and direct charges separately.'),
   btn(tr('干预实验','Interventions'),'go(23)','secondary')+btn(tr('导出简报','Export brief'),'ImpactDesk.brief()','secondary'))+
   '<div class="riskTabs">'+menu+'</div>'+[ImpactReplay.view,ImpactTimer.view,costPanel,usage,ImpactABC.view][current]()+'</div>'
 }
 return {view,open,route,tab,leave,snapshot,restore,report,exportJSON,markdown,brief,help,apply,file,load,example,template,clear}
})()
