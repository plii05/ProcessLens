// All user-entered IDs and notes are displayed as plain text. Actions use row indexes.
const OutcomeUI=(()=>{
 const tr=(zh,en)=>english?en:zh
 const fmt=n=>n.toLocaleString('en-US')
 const rate=p=>(p*100).toFixed(2)+'%'
 const stamp=s=>s.replace('T',' ').slice(0,19)
 const cls=k=>({pending:'warm',active:'blue',done:'',review:'blue',overflow:'warm',routine:'quiet'})[k]
 const label=k=>({
  pending:tr('待复核','Pending'),active:tr('处理中','In progress'),done:tr('已完成','Completed'),
  review:tr('已分派','Assigned'),overflow:tr('名额已满','Over cap'),routine:tr('常规跟踪','Routine'),
  late:tr('逾期','Late'),ontime:tr('按时','On time')
 })[k]||tr('未回填','Unknown')
 const mark=k=>tag(label(k),cls(k))
 const original=s=>'<span data-original>'+esc(s)+'</span>'
 const outcome=k=>k?tag(label(k),k==='late'?'warm':''):'<small>'+label(null)+'</small>'
 const sub=(t,u)=>'<div class="row"><div><h1>'+t+'</h1><p>'+u+'</p></div>'+btn(tr('导入新批次','New batch'),'RiskDesk.batchPage()','tiny')+'</div>'
 function empty(){
  return sub(tr('预警复核','Risk reviews'),tr('跟进预警，回填真实结果，检查哪些风险还没有被发现。','Review alerts, record outcomes and inspect missed cases.'))+
   '<section class="ocEmpty"><div>'+tag(tr('模拟练习 · Boston 311','Simulated · Boston 311'),'blue')+
   '<h2>'+tr('每天只能复核两笔，哪些工单会被漏掉？','Two checks a day. Which requests get missed?')+'</h2><p>'+
   tr('从 12 笔模拟工单开始。分配负责人、完成一次复核，再导入模拟结果，比较名额限制前后的召回率。','Use 12 simulated requests. Assign a reviewer, finish one task and import simulated outcomes to compare recall before and after capacity limits.')+
   '</p><div class="toolrow">'+btn(tr('体验模拟批次','Try demo batch'),'RiskDesk.example()','primary')+btn(tr('使用自己的 CSV','Use my CSV'),'RiskDesk.batchPage()','secondary')+'</div></div>'+
   '<div class="ocSteps">'+[tr('保留原始评分和分派规则','Freeze scores and rules'),tr('分配名额，记录处理措施','Assign slots and record actions'),tr('回填所有组的实际结果','Collect outcomes for every group'),tr('核对误报、漏报和概率误差','Inspect errors and calibration')].map((t,i)=>'<div><b>0'+(i+1)+'</b>'+t+'</div>').join('')+'</div></section>'+
   '<p>'+tr('普通导入只用于试算。确认创建复核批次后，跟踪记录才会写入本机工作区。','Ordinary imports are temporary. Only confirmed batches are saved in this browser.')+'</p>'
 }
 function summary(x){
  const b=x.current,p=b.policy,c=x.counts(b),n=b.rows.length
  const tile=(k,v,total)=>'<div><small>'+k+'</small><b>'+fmt(v)+(total!=null?' <small>/ '+fmt(total)+'</small>':'')+'</b>'+(total!=null?'<div class="bar"><i style="width:'+(total?100*v/total:0)+'%"></i></div>':'')+'</div>'
  const controls='<div class="row"><select aria-label="'+tr('查看批次','Select batch')+'" onchange="RiskDesk.choose(+this.value)">'+x.batches.map((a,i)=>'<option value="'+i+'" '+(b===a?'selected':'')+'>'+x.names[a.model]+' · '+esc(a.id)+'</option>').join('')+'</select>'+
   (x.simulated?tag(tr('模拟 · 本次会话','Demo · session only'),'warm'):tag(tr('本机跟踪','Local tracking'),'blue'))+'</div>'
  return '<section class="ocSummary"><div class="row">'+controls+'<div class="row">'+btn(tr('逐笔明细 CSV','Case CSV'),'RiskDesk.download()','tiny')+btn(tr('处理历史 CSV','History CSV'),'RiskDesk.audit()','tiny')+
   btn(x.simulated?tr('移除示例','Remove demo'):tr('移除批次','Remove batch'),'RiskDesk.remove()','tiny')+'</div></div>'+
   '<p>'+tr('创建于 ','Created ')+esc(stamp(b.created))+' UTC　·　v'+esc(b.version)+'　·　'+({raw:tr('原始概率','Raw score'),platt:'Platt',isotonic:tr('保序回归','Isotonic')})[p.method]+
   '　·　'+tr('阈值 ','Threshold ')+p.threshold+'%　·　'+tr('每日名额 ','Daily cap ')+p.cap+'</p>'+
   '<div class="ocTiles">'+tile(tr('跟踪记录','Cases'),n)+tile(tr('完成复核','Reviews completed'),c.done,c.tasks)+tile(tr('超额未分派','Over cap'),c.blocked)+tile(tr('回填结果','Known outcomes'),c.known,n)+'</div>'+
   (x.simulated?'<p>'+tr('示例数据与实际批次分开，刷新后清除。','This demo is separate from saved batches and clears on reload.')+'</p>':'')+
   (b.model==='scms'?'<p class="riskWarn">'+tr('医疗采购模型仅供探索，请结合最新交期人工判断。','Medical supplies model is exploratory. Verify dates manually.')+'</p>':'')+'</section>'
 }
 function preview(x){
  const p=x.preview
  if(!p)return ''
  const changes=p.changes.slice().sort((a,b)=>Number(!!b.from)-Number(!!a.from))
  return '<div class="ocPreview">'+head(tr('核对回填内容','Check outcomes'),tag(tr('待确认','Awaiting confirmation'),'warm'))+
   '<p>'+tr('新增 ','New ')+(changes.length-p.corrections)+' · '+tr('更正 ','Corrections ')+p.corrections+' · '+tr('不变 ','Unchanged ')+p.unchanged+' · '+tr('留空跳过 ','Skipped blanks ')+p.skipped+'</p>'+
   (changes.length?table(tr('编号|原结果|新结果','ID|Previous|New'),changes.slice(0,6).map(r=>[original(r.id),outcome(r.from),outcome(r.to)]))+
    '<div class="toolrow">'+btn(tr('确认更新 ','Confirm ')+changes.length+tr(' 笔',' updates'),'RiskDesk.apply()','primary')+
    '<small>'+tr('最多预览六条，优先显示更正。旧值保留在处理历史。','First six changes, corrections first. Previous values remain in history.')+'</small></div>':
    '<p>'+tr('没有需要更新的结果。','No changes to apply.')+'</p>')+btn(tr('取消预览','Dismiss preview'),'RiskDesk.show(1)')+'</div>'
 }
 function panel(x){
  const b=x.current
  return '<section>'+head(tr('批量回填','Import outcomes'),btn(tr('下载回填模板','Outcome template'),'RiskDesk.template()','tiny'))+
   '<p>'+tr('保留原批次与编号。在 outcome 列按时填 ontime，逾期填 late，暂时未知请留空。请包含未分派的记录。','Keep batch_id and id unchanged. Enter ontime or late in outcome. Leave unknowns blank. Include cases without a slot.')+'</p>'+
   '<div class="toolrow"><label class="shipUpload">'+tr('选择结果 CSV','Choose result CSV')+'<input type="file" id="actualFile" accept=".csv" onchange="RiskDesk.load(this)"></label>'+
   (x.simulated?btn(tr('预览模拟结果','Preview demo outcomes'),'RiskDesk.demoLabels()','primary'):'')+'<small>UTF-8 · 5,000 '+tr('行以内','rows max')+' · 2 MB</small></div>'+
   preview(x)+'</section>'
 }
 function queue(x){
  const work=x.tab===0,b=x.current
  const filters=work?[['all',tr('全部任务','All tasks')],...['pending','active','done'].map(k=>[k,label(k)])]:
   [['all',tr('全部记录','All cases')],['missing',label(null)],...['late','ontime','review','overflow','routine'].map(k=>[k,label(k)])]
  const visible=b.rows.map((r,i)=>({r,i})).filter(({r})=>{
   if(work&&!r.task)return false
   if(x.term&&![r.id,r.task?.owner||''].some(t=>t.toLowerCase().includes(x.term.toLowerCase())))return false
   if(x.filter==='all')return true
   return work?r.task.state===x.filter:x.filter==='missing'?!r.outcome:r.outcome===x.filter||r.status===x.filter
  })
  if(work)visible.sort((a,b)=>Number(a.r.task.state==='done')-Number(b.r.task.state==='done')||a.r.due.localeCompare(b.r.due)||b.r.risk-a.r.risk)
  const total=visible.length,start=Math.min(x.offset,Math.max(0,Math.ceil(total/15)-1)*15)
  const form='<form class="ocSearch" onsubmit="event.preventDefault();RiskDesk.search(this)"><select name="scope" aria-label="'+tr('筛选范围','Scope')+'" onchange="RiskDesk.search(this.form)">'+
   filters.map(([k,v])=>'<option value="'+k+'" '+(x.filter===k?'selected':'')+'>'+v+'</option>').join('')+'</select><input name="searchText" maxlength="80" value="'+esc(x.term)+'" placeholder="'+tr('编号或负责人','ID or owner')+'"><button class="tiny" type="submit">'+tr('搜索','Search')+'</button></form>'
  const rows=visible.slice(start,start+15).map(({r,i})=>[original(r.id),esc(stamp(r.due)),rate(r.risk),
   ...(work?[original(r.task.owner||'—'),mark(r.task.state)]:[mark(r.status),r.task?mark(r.task.state):'—']),outcome(r.outcome),
   btn(work?tr('处理','Review'):r.outcome?tr('查看 / 更正','View / correct'):tr('回填','Record'),'RiskDesk.open('+i+')','tiny')])
  const header=work?tr('编号|截止时间|风险|负责人|状态|实际结果|操作','ID|Due|Risk|Owner|State|Outcome|Action'):
   tr('编号|截止时间|风险|分派|复核|实际结果|操作','ID|Due|Risk|Routing|Review|Outcome|Action')
  const empty=work&&!b.rows.some(r=>r.task)?tr('本批次没有获得复核名额的记录。仍可回填全部实际结果。','No review slots were allocated. Outcomes can still be recorded for every case.'):tr('没有符合条件的记录。','No matching cases.')
  return '<section class="ocList">'+head(work?tr('复核任务','Review tasks'):tr('逐笔回填','Case outcomes'),form)+
   (work?'<p>'+tr('未完成的任务优先，按截止时间排序。完成复核后，实际结果仍需单独回填。','Unfinished tasks first, then by due date. Record actual outcomes separately.')+'</p>':'')+
   (rows.length?table(header,rows):'<p class="block">'+empty+'</p>')+
   '<div class="row ocPager"><div class="row"><small>'+(total?start+1:0)+'–'+Math.min(start+15,total)+' / '+total+'</small>'+
   (start?btn(tr('上一页','Previous'),'RiskDesk.move(-15)','tiny'):'')+(start+15<total?btn(tr('下一页','Next'),'RiskDesk.move(15)','tiny'):'')+'</div>'+
   btn(work?tr('回填实际结果 →','Record outcomes →'):tr('查看评估 →','See evaluation →'),'RiskDesk.show('+(work?1:2)+')')+'</div></section>'
 }
 function view(x){
  if(!x.current)return empty()
  const tabs=tr(['复核任务','结果回填','效果评估'],['Review tasks','Outcomes','Evaluation'])
  return sub(tr('预警复核','Risk reviews'),tr('使用创建批次时的分派结果。后续调整阈值不会改写已跟踪的记录。','Decisions are frozen at creation. Threshold edits do not rewrite tracked cases.'))+
   summary(x)+(x.current.trial?'<p class="riskWarn">'+tr('此批次包含随机干预。结果可能受干预影响，已排除在模型重训之外。','This batch includes a randomized intervention. It is excluded from retraining because outcomes can be affected.')+'</p>':'')+(x.simulated?'':'<div class="row studyActions"><small>'+
    (x.current.parallel?esc(x.current.parallel.id)+tr(' · 已保留并行评分',' · Parallel scores saved'):tr('模型与实验','Models and trials'))+'</small><div class="row">'+
    btn(tr('模型迭代','Model training'),"ModelDesk.select('"+x.current.model+"')",'tiny')+
    btn(x.current.trial?tr('查看干预实验','Open trial'):tr('设计干预实验','Design trial'),'TrialDesk.openCurrent()','tiny')+'</div></div>')+'<div class="riskTabs">'+tabs.map((n,i)=>btn(n,'RiskDesk.show('+i+')',i===x.tab?'chosen':'')).join('')+'</div>'+
   (x.notice?'<p role="status" class="'+(x.tab===2?'block':'riskWarn')+'">'+esc(x.notice)+'</p>':'')+
   (x.tab===2?OutcomeMetrics.view(x.current,x.models[x.current.model])+ModelDesk.evidence(x.current):(x.tab===1?panel(x):'')+queue(x))+
   '<p class="riskFoot">'+tr('导出评估仅含统计信息与批次标识。明细和历史 CSV 包含原编号及处理记录。','Evaluation exports include aggregate metrics and batch references. Case and history CSVs contain IDs and notes.')+
   (x.simulated?'':'　'+btn(tr('体验模拟批次','Try demo batch'),'RiskDesk.example()'))+'</p>'
 }
 function detail(b,r,demo,work){
  const t=r.task,e=r.explanation
  const history=[...(t?.history||[]).map(h=>({at:h.at,text:label(h.to)+' · '+h.owner+' · '+h.action})),
   ...r.outcomeHistory.map(h=>({at:h.at,text:label(h.from)+' → '+label(h.to)+' · '+h.source}))].sort((a,b)=>b.at.localeCompare(a.at))
  const source=demo?tag(tr('模拟','Demo'),'warm'):mark(r.status)
  let html='<div class="row"><b>'+original(r.id)+'</b>'+source+'</div><p>'+esc(stamp(r.start))+' → '+esc(stamp(r.due))+'</p><div class="block">'+
   tr('原始概率 ','Raw ')+rate(r.raw)+'　·　'+tr('分派风险 ','Risk ')+rate(r.risk)+'　·　'+tr('阈值 ','Threshold ')+b.policy.threshold+'%</div>'
  if(b.parallel)html+='<p>'+esc(b.parallel.id)+' · '+tr('并行评分 ','Parallel risk ')+rate(r.parallel)+'</p>'
  if(b.trial)html+='<p>'+tag(tr('实验组别 ','Trial arm ')+r.arm,'blue')+' '+(r.arm==='B'?original(b.trial.action):tr('维持常规流程','Usual process'))+'</p>'
  if(e){
   const labels=Industries.groups(['boston311','scms','olist'].indexOf(b.model))
   html+='<details class="ocEvidence"><summary>'+tr('查看评分依据 · SHAP','Score evidence · SHAP')+'</summary>'+
    e.sums.map((v,i)=>[labels[i],v]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(([name,v])=>'<div class="row"><span>'+name+'</span><b style="color:'+(v>0?'#b25319':'#007969')+'">'+(v>0?'+':'')+v.toFixed(3)+'</b></div>').join('')+
    '<p>'+tr('基线 ','Baseline ')+e.expected.toFixed(3)+' · '+tr('原始对数几率，贡献值不表示因果。','Raw log-odds. Contributions are not causal.')+'</p>'+
    (e.other||e.outOfRange?'<p class="riskWarn">'+tr('存在训练范围外的输入，请核查。','Some inputs fall outside training support.')+'</p>':'')+'</details>'
  }
  if(work&&t){
   html+='<div class="row">'+mark(t.state)+outcome(r.outcome)+'</div>'+
    '<label>'+tr('负责人或组名','Owner or team')+'<input id="riskOwner" maxlength="80" autocomplete="off" value="'+esc(t.owner)+'"></label>'+
    '<label>'+tr('处理说明','Action taken')+'<textarea id="riskAction" maxlength="500" style="height:94px" placeholder="'+tr('完成或重开时必填，请勿填写个人信息。','Required on completion or reopening. Omit personal details.')+'"></textarea></label>'+
    '<p role="alert" id="taskIssue" class="ocError"></p><div class="toolrow">'+
    btn(t.state==='done'?tr('重新打开','Reopen'):t.state==='active'?tr('保存跟进','Update review'):tr('开始复核','Start review'),"RiskDesk.update('active')",t.state==='done'?'primary':'secondary')+
    (t.state==='done'?'':btn(tr('完成复核','Complete review'),"RiskDesk.update('done')",'primary'))+'</div>'
  }else{
   html+='<label>'+tr('实际结果','Observed outcome')+'<select id="actualLabel">'+[['',tr('请选择结果','Choose outcome')],['ontime',label('ontime')],['late',label('late')]].map(([key,v])=>'<option value="'+key+'" '+((r.outcome||'')===key?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
    '<p role="alert" id="outcomeIssue" class="ocError"></p><div class="toolrow">'+btn(tr('保存结果','Save outcome'),'RiskDesk.record()','primary')+'</div>'
  }
  return html+(history.length?'<details><summary>'+tr('处理历史','History')+' · '+history.length+'</summary>'+history.map(h=>'<div class="step"><small>'+esc(stamp(h.at))+' UTC</small><p data-original>'+esc(h.text)+'</p></div>').join('')+'</details>':'')
 }
 return {view,detail}
})()
