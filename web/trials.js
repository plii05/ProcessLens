// Trials live on their source batch, so workspace copies retain one outcome per
// case and no separate join or second editable copy is needed.
const TrialDesk=(()=>{
 const {tr,number,fixed,rate,points,money,domains,stamp,title,stats,note,box,original,section}=StudyUI
 const C=TrialCore,L=TrialLog,X=ActionDesk
 let currentId=null,demo=null,notice='',preview=null,generation=0,tab=0
 const tracked=()=>RiskDesk.tracked()
 const selected=()=>demo||tracked().find(b=>b.id===currentId)||tracked().find(b=>b.trial)||tracked().find(L.pristine)||tracked()[0]
 const editable=()=>!!selected()?.trial&&!demo
 const action=b=>b.practice?tr('超时前主动联系','Contact before the deadline'):b.demo?tr('提前核对工单与时限','Check cases and deadlines early'):original(b.trial.action)
 const span=(ci,fmt)=>ci?fmt(ci[0])+' ～ '+fmt(ci[1]):'—'
 function leave(){generation++;preview=null;notice=''}
 function restore(ref=null){
  leave();demo=null;X.reset()
  currentId=tracked().find(b=>b.id===ref?.id)?.id||null
  tab=currentId&&[0,1,2,3].includes(ref.tab)?ref.tab:0
 }
 function snapshot(){
  const b=selected()
  return b&&!demo?{id:b.id,tab}:null
 }
 function choose(i){
  restore()
  const b=tracked()[i]
  currentId=b?.id||null
  tab=b?.trial&&b.rows.every(r=>r.outcome)?1:0
  go(23)
 }
 function openCurrent(){choose(tracked().indexOf(RiskDesk.active()))}
 function example(){restore();demo=X.decorate(TrialDemo.make());tab=1;go(23)}
 function returnsDemo(){
  restore()
  demo=X.decorate(TrialDemo.make())
  ValueDesk.seedDemo(demo)
  tab=2;go(23)
 }
 function practice(){
  if(demo?.practice&&!confirmUI(tr('重置本次演练？','Reset this rehearsal?')))return
  restore();demo=X.sandbox();tab=3;go(23)
 }
 function missing(){
  if(!demo||demo.practice)return
  leave()
  const drop=!demo.masked
  demo=X.decorate(TrialDemo.make())
  if(drop){
   let count=0
   for(const row of demo.rows)if(row.arm==='B'&&count++<100){row.outcome=null;row.damage=null}
   demo.masked=true
  }
  tab=1;render()
 }
 function show(i){leave();tab=i;render()}
 function controls(b){
  const options=tracked().map((v,i)=>'<option value="'+i+'" '+(v===b?'selected':'')+'>'+domains[v.model]+' · '+esc(v.id)+' · '+(v.trial?tr('已分组','Allocated'):L.pristine(v)?tr('待分组','New'):tr('不可分组','Ineligible'))+'</option>').join('')
  return '<section class="studyCard studyPick"><div class="row">'+
   (options?'<select aria-label="'+tr('选择实验批次','Trial batch')+'" onchange="TrialDesk.choose(+this.value)">'+(demo?'<option selected disabled>'+tr('模拟干预实验','Simulated trial')+'</option>':'')+options+'</select>':
    '<b>'+tr('尚无本机跟踪批次','No tracked batches yet')+'</b>')+
   '<div class="row">'+(demo?btn(tr('退出模拟','Exit demo'),'TrialDesk.choose(-1)','secondary'):btn(tr('体验模拟实验','Try simulated trial'),'TrialDesk.example()',b?'tiny':'primary'))+
   btn(labLabel(),'TrialDesk.practice()',demo?'tiny':'secondary')+btn(tr('模拟收益对账','Try settlement'),'TrialDesk.returnsDemo()','tiny')+btn(tr('导入新批次','New batch'),'RiskDesk.batchPage()','tiny')+'</div></div></section>'
 }
 function labLabel(){return demo?.practice?tr('重新演练','Reset rehearsal'):tr('试跑 1,000 笔工单','Rehearse 1,000 tickets')}
 function design(b){
  const eligible=L.pristine(b)
  const field=(k,t,d,min,max,step='0.01')=>'<label>'+t+'<input required name="'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+d+'"></label>'
  const info=eligible?tr('分组覆盖所选批次的全部记录。常规流程对两组保持一致，B 组额外执行预先指定的措施。','Allocation covers the entire batch. Both arms follow standard care. Only B receives the specified additional action.'):
   b?tr('当前批次数据不足，或已开始复核、回填。请选至少两笔未处理的记录组成的新批次。','This batch is too small or already processed. Select at least two fresh cases without reviews or outcomes.'):
    tr('先估算样本量，再从「行业预测」导入 CSV 并确认跟踪。请在首次复核、干预和获知结果之前完成分组。','Estimate sample size, then track a CSV from Industry risk. Allocate before review, intervention and learning outcomes.')
  return section(tr('设计两组对照实验','Design a two-arm trial'),note(info,!!b&&!eligible)+
   '<form id="trialDesign" oninput="TrialDesk.estimate(this)" onsubmit="event.preventDefault();TrialDesk.lock(this)">'+
   '<div class="studyFields">'+field('baseline',tr('基准逾期率（%）','Baseline late rate (%)'),20,.01,99.99)+
   field('mde',tr('最小检测降幅（百分点）','Minimum reduction (pp)'),8,.01,99.98)+
   field('seed',tr('随机种子','Random seed'),20261223,1,4294967295,1)+'</div>'+
   '<div id="trialEstimate" class="studyNote" role="status">'+sizeText(.2,.08,b)+'</div>'+
   '<div class="studyFields">'+field('loss',tr('假设每笔逾期损失（元）','Assumed loss per late case (¥)'),200,0,1e9)+
   field('fixed',tr('推广固定投入（元）','Rollout fixed cost (¥)'),500,0,1e9)+
   '<label>'+tr('B 组额外措施','Additional action for B')+'<input name="action" required maxlength="100" placeholder="'+tr('提前复查交期，勿填个人信息','Check ETA early. Omit private details.')+'"></label></div>'+
   '<p>'+tr('按原始风险每 20 个百分点分层，层内按 1∶1 随机分配。每笔只入组一次。目标样本量按独立个体、双侧 5% 显著性水平、80% 把握度估算。','Randomize 1:1 within 20-point risk bands. Enroll each case once. Sample size assumes independent units, two-sided 5% significance and 80% power.')+'</p>'+
   (eligible?X.fields()+'<label class="toggle"><input type="checkbox" name="fresh" required>'+tr('确认尚未干预或获知结果，组间独立，额外措施已获授权。','No intervention or outcome yet. Units are independent and the extra action is authorized.')+'</label><button class="primary" type="submit">'+tr('锁定方案并随机分组','Lock plan and randomize')+'</button>':'')+
   '<p id="trialError" role="alert" class="ocError"></p></form>',tag(tr('事前设计','Prospective'),'blue'))
 }
 function sizeText(base,mde,b){
  try{
   const plan=C.design(base,mde)
   return tr('每组约需 ','Per arm ')+number(plan.perArm)+tr(' 笔，共 ',' · Total ')+number(plan.total)+
    (b?tr(' 笔。当前批次 ',' · Current ')+number(b.rows.length)+(b.rows.length<plan.total?
     tr(' 笔，少 ',' · Short by ')+number(plan.total-b.rows.length)+tr(' 笔，结果仅供探索。',' cases. Exploratory only.'):tr(' 笔，达到计划数量。',' cases. Target met.')):'')+
    (plan.total>5000?tr(' 超出单批 5,000 笔上限，请另行组织更大样本的实验。',' Larger than the 5,000-case batch limit. Plan a larger study separately.'):'')
  }catch(e){return e.message}
 }
 function estimate(f){$('#trialEstimate').textContent=sizeText(+f.elements.baseline.value/100,+f.elements.mde.value/100,selected());if(L.pristine(selected()))X.estimate(selected(),f.elements)}
 function lock(f){
  const b=selected(),x=f.elements
  try{
   if(!x.fresh.checked)throw Error(tr('请先确认实验条件。','Confirm eligibility first.'))
   const plan=L.plan(b,{baseline:+x.baseline.value/100,mde:+x.mde.value/100,loss:x.loss.valueAsNumber,fixed:x.fixed.valueAsNumber,seed:x.seed.valueAsNumber,action:x.action.value})
   const n=b.rows.length,execution=X.setup(b,f,plan.seed)
   if(!confirmUI(tr('将在本机固定 ','Lock allocation for ')+n+tr(' 笔记录的分组。本批次内分组固定，请勿通过删除或恢复快照重抽。不会向外发送任务。',' cases locally? Do not re-enroll via snapshot or deletion. No external dispatch.')+(n<plan.planned?tr(' 当前样本不足，仅作探索。',' Under target. Exploratory only.'):'')))return
   // Publish the plan and its task list together, or leave the batch untouched.
   const staged=structuredClone(b)
   L.lock(staged,plan);Intervention.init(staged,execution)
   Object.assign(b,staged)
   currentId=b.id;leave();tab=3;render();persist()
  }catch(e){$('#trialError').textContent=e.message}
 }
 function template(){
  const b=selected()
  if(b?.trial)csvOut(b.trial.id+'-allocation.csv',L.template(b))
 }
 function audit(){
  const b=selected()
  if(editable())csvOut(b.trial.id+'-history.csv',L.audit(b))
 }
 function review(){
  if(demo||!selected())return RiskDesk.openBatch(null)
  RiskDesk.openBatch(selected().id)
 }
 function upload(){
  if(!editable())return review()
  show(0);$('#trialFile')?.click()
 }
 async function load(input){
  const file=input.files?.[0],b=selected()
  if(!file||!editable())return
  input.value='';leave()
  const token=generation
  try{
   if(file.size>2000000)throw Error(tr('文件超过 2 MB。','File exceeds 2 MB.'))
   const text=await file.text()
   if(token!==generation||page!==23||selected()!==b)return
   preview=L.preview(b,text)
  }catch(e){if(token!==generation||selected()!==b)return;notice=e.message}
  render()
 }
 function apply(){
  if(!editable()||!preview)return
  try{
   const n=L.apply(selected(),preview)
   leave();notice=tr('已更新 '+n+' 笔实验记录。','Updated '+n+' trial cases.');tab=1
   render();persist()
  }catch(e){leave();notice=e.message;render()}
 }
 function previewPanel(){
  if(!preview)return ''
  const {changes,corrections,skipped}=preview
  const rows=changes.slice().sort((a,b)=>Number(b.correction)-Number(a.correction)).slice(0,6)
  return '<div class="ocPreview">'+head(tr('回填预览','Import preview'),tag(tr('待确认','Review first'),'warm'))+'<p>'+
   tr('变动 ','Changed ')+changes.length+tr(' 笔，含更正 ',' · Corrections ')+corrections+tr(' 笔，未变 ',' · Unchanged ')+skipped+
   tr(' 笔。最多显示六笔，更正优先。',' cases. Up to six rows, corrections first.')+'</p>'+
   (rows.length?table(tr('编号|组别|字段变动','ID|Arm|Changes'),rows.map(r=>[original(r.id),r.arm,r.diff.map(k=>k+'　'+(r.before[k]??'—')+' → '+(r.next[k]??'—')).join('<br>')]))+
    btn(tr('确认写入实验结果','Confirm trial updates'),'TrialDesk.apply()','primary'):'')+btn(tr('取消预览','Dismiss preview'),'TrialDesk.show(0)')+'</div>'
 }
 function operations(b){
  const columns=tr('编号|组别|原始风险|结果|接受额外干预|成本|损失','ID|Arm|Raw risk|Outcome|Received|Cost|Loss')
  return section(tr('分组与回填','Allocation and outcomes'),
   '<div class="toolrow">'+btn(tr('下载分组与回填清单','Download allocation CSV'),'TrialDesk.template()','secondary')+
   (demo?'':'<label class="shipUpload">'+tr('导入实验 CSV','Import trial CSV')+'<input type="file" id="trialFile" accept=".csv" onchange="TrialDesk.load(this)"></label>'+btn(tr('变更历史 CSV','Change log CSV'),'TrialDesk.audit()','tiny'))+'</div>'+
   (demo?note(tr('演示已生成两组结果。下载可查看模拟数据，真实实验请使用新批次。','Demo outcomes are simulated and read-only. Use a fresh batch for a real trial.')):
   '<p>'+tr('保留 trial_id、id 和 arm。outcome 填 late 或 ontime。received 填 1 或 0，表示是否实际接受额外干预。cost 填每笔实际处理成本，damage 填实际逾期损失，按时填 0。金额单位为元，勿重复计入固定投入。','Keep trial_id, id and arm. Enter late or ontime for outcome, 1 or 0 for receiving the extra action, cost for processing expense, damage for late loss (0 if on time). Use yuan and exclude rollout fixed costs.')+'</p>'+
   '<p>'+tr('留空保留原值。更正结果时请核对清单中预填的损失。保留原金额表示确认，清空该格会移除旧损失。结果与预警复核同步。','Blanks preserve values. When correcting outcomes, verify the prefilled loss. Keeping it confirms it. Clear it to drop the old loss. Outcomes are shared with Risk reviews.')+'</p>')+
   previewPanel()+
   '<p>'+tr('前 10 笔预览，完整分组见清单。','First ten records. Download the CSV for all assignments.')+'</p>'+
   table(columns,b.rows.slice(0,10).map(r=>[original(r.id),tag(r.arm,r.arm==='A'?'blue':''),rate(r.raw),r.outcome||'—',r.received??'—',money(r.cost),money(r.damage)])))
 }
 function runSummary(b,m){
  const t=b.trial
  return section((b.practice?tr('工单超时前主动联系','Contact before breach'):demo?tr('模拟批次','Simulation'):domains[b.model])+' · '+esc(b.id),
   '<p>'+tr('A 组维持常规流程。B 组在相同流程上增加一项措施。','A follows the usual process. B receives one additional action.')+' <b>'+action(b)+'</b></p>'+
   '<div class="studyConditions"><span>'+tr('计划样本 ','Planned ')+number(t.planned)+'</span><span>'+tr('实际分组 ','Allocated ')+number(m.n)+'</span><span>'+tr('基准 ','Baseline ')+rate(t.baseline,1)+'</span><span>MDE '+points(t.mde)+'</span><span>'+tr('随机种子 ','Seed ')+t.seed+'</span></div>'+
   (b.practice?'<div class="row ixExercise">'+note(tr('演练数据 · 同日 1,000 笔，风险 30%，复核阈值 25%。本次修改仅在演练中生效，无对外联系。','Practice only · 1,000 same-day tickets, risk 30%, review threshold 25%. Changes stay in this rehearsal. No external contact.'))+
    (!b.simulated?btn(tr('模拟剩余执行与结果','Simulate remaining cases'),'ActionDesk.simulate()','primary'):btn(tr('查看本次收支','View trial finances'),'TrialDesk.show(2)','secondary'))+'</div>':
    demo?'<div class="row studyDemo">'+note(tr('1,000 笔均为合成数据。干预接受率和降险幅度由模拟器预设，金额只用于演示。','All 1,000 records are synthetic. Uptake and risk reduction are programmed. Money is illustrative.'),true)+
    btn(b.masked?tr('恢复全部结果','Restore all outcomes'):tr('模拟 B 组缺失 100 笔','Hide 100 B outcomes'),'TrialDesk.missing()','tiny')+'</div>':'<p>'+stamp(t.created)+' · '+tr('分组已锁定。在「干预执行」核对任务和成本，另行回填结果。','Assignment locked. Track tasks and costs in Execution. Verify outcomes separately.')+'</p>'),
   tag(demo?tr('模拟实验','Simulated trial'):tr('分组已固定','Locked'),demo?'warm':'blue'))
 }
 function diagnostics(m){
  const messages=tr({
   missing:'两组结果未齐，暂不计算完整效果或净收益。',underpowered:'未达到预定样本量，结果仅供探索。',small:'至少一组不足 30 笔，估计可能不稳定。',allocation:'分配与分层随机规则不符，请核对原始清单。',imbalance:'基线风险存在不平衡或无法比较，请核查。',receipt:'实际执行记录不完整。',crossover:'存在未按分组执行的记录，仍按最初分组估计分派效果。',cost:'处理成本未齐，未计算收益。',damage:'损失未齐，不能按记录损失估算收益。'
  },{
   missing:'Outcomes incomplete. Full effect and net benefit are withheld.',underpowered:'Below target sample size. Exploratory only.',small:'At least one arm has fewer than 30 cases.',allocation:'Allocation does not match the stratified design. Verify original assignments.',imbalance:'Baseline risk imbalance or undefined comparison. Investigate.',receipt:'Exposure records are incomplete.',crossover:'Some cases crossed over. Estimates still use original assignment.',cost:'Missing costs. No net benefit calculated.',damage:'Missing losses. Net based on recorded losses is withheld.'
  })
  return section(tr('分组与执行检查','Balance and implementation'),
   table(tr('组别|基线风险|已记录执行|实际接受干预|执行一致率|成本齐全|损失齐全','Arm|Baseline risk|Exposure logged|Received|Adherence|Costs logged|Losses logged'),
    [m.a,m.b].map((g,i)=>[i?'B':'A',rate(g.meanRisk),g.receivedN+' / '+g.n,rate(g.receiptRate),rate(g.adherence),g.costN+' / '+g.n,g.damageN+' / '+g.n]))+
   '<p>'+tr('基线风险标准化差异 ','Baseline risk SMD ')+fixed(m.smd,3)+' · '+tr('分组比例检验参考值 ','Nominal allocation ')+ 'p = '+fixed(m.srm)+tr('。按随机种子逐笔核对分层分配。执行率仅使用已记录的样本。','. Assignment verified from the seed within risk bands. Exposure rates use known records.')+'</p>'+
   note(m.flags.map(k=>messages[k]).join(' '),true))
 }
 function result(m,trial){
  const ci=m.ci
  const label=!m.ready?tr('仅供探索','Exploratory'):ci[0]>0?tr('B 组逾期率较低','Lower late rate in B'):ci[1]<0?tr('B 组逾期率较高','Higher late rate in B'):tr('差异不确定','Inconclusive')
  const arms=[m.a,m.b]
  return section(tr('额外干预是否降低逾期率？','Does the additional action reduce lateness?'),
   stats([[tr('对照组 A','Control A'),rate(m.a.rate,1),m.a.late+' / '+m.a.known],[tr('干预组 B','Treatment B'),rate(m.b.rate,1),m.b.late+' / '+m.b.known],
    [tr('逾期率降幅','Rate reduction'),points(m.delta),'A − B'],[tr('结果覆盖率','Outcome coverage'),rate((m.a.known+m.b.known)/m.n,1),number(m.n)+tr(' 笔',' cases')]])+
   '<div class="studySplit"><div class="studyBars">'+arms.map((g,i)=>'<div><small>'+tr('组别 ','Arm ')+(i?'B':'A')+'</small><i><b style="width:'+100*(g.rate||0)+'%"></b></i><strong>'+rate(g.rate,1)+'</strong></div>').join('')+'</div>'+
   box(m.complete?tr('降幅的 95% 置信区间','95% confidence interval'):tr('缺失结果下的降幅范围','Range under missing outcomes'),span(ci||m.bounds,points)+(m.complete?'':'<br>'+tr('按缺失记录的最好、最坏情况计算。','Best and worst possible completions.')))+'</div>'+
   (ci&&ci[0]>0&&ci[0]<trial.mde?note(tr('区间下限低于设计时的最小检测降幅。样本量规划值不代表已证实的最低效果。','The lower bound is below the planning MDE. The MDE is not a guaranteed minimum effect.')):'')+
   table(tr('初始分组|入组|已知结果|缺失|逾期|已知逾期率','Assignment|Enrolled|Known|Missing|Late|Observed rate'),arms.map((g,i)=>[i?'B':'A',g.n,g.known,g.missing,g.late,rate(g.rate)]))+
   '<p>'+tr('按最初分组分析（ITT），即使实际执行不同也保留原组别。正值表示 B 组逾期率更低。区间采用 Newcombe 方法，假定记录相互独立。','Intention-to-treat (ITT) retains original groups regardless of actual uptake. Positive values favor B. Newcombe intervals assume independent units.')+'</p>',tag(label,m.ready&&ci[0]>0?'':'warm'))+diagnostics(m)
 }
 function finance(m){
  const e=m.economics,o=e.observed,n=m.n,spend=e.incrementalCost==null?null:e.incrementalCost*n+e.fixed
  const roi=x=>spend>0&&x!=null?rate(x/spend,1):'—'
  const scenario=tr('假设逾期损失','Assumed losses'),logged=tr('回填逾期损失','Recorded losses')
  const label=!m.ready||!o?.ci?tr('证据不足','Not enough evidence'):o.ci[0]>0?tr('净收益区间为正','Positive interval'):o.ci[1]<0?tr('净收益区间为负','Negative interval'):tr('区间包含零','Interval spans zero')
  return section(tr('推广成本与净收益','Rollout costs and net benefit'),
   note(tr('按同等规模的 '+number(n)+' 笔业务估算全部采用 B 相对全部采用 A 的差额。此处为推广估算，不代表已实现利润。','Projected difference for '+number(n)+' cases under all B versus all A. This is a projection, not realized profit.'))+
   stats([[tr('新增单笔处理成本','Extra cost per case'),money(e.incrementalCost)],[tr('固定投入','Fixed cost'),money(e.fixed)],[tr('新增总投入','Incremental spend'),money(spend)],[tr('保本所需单笔损失','Break-even loss'),money(e.breakEven)]])+
   table(tr('损失依据|每笔净收益|推广净收益|95% 区间|ROI','Loss basis|Net per case|Projected net|95% interval|ROI'),[
    [scenario+' · '+money(e.loss),money(e.meanNet),money(e.totalNet),span(e.ci,money),roi(e.totalNet)],
    [logged,money(o?.meanNet),money(o?.totalNet),span(o?.ci,money),roi(o?.totalNet)]])+
   '<p>'+tr('假设口径只传播逾期率差异的不确定性。回填口径对逐笔损失和处理成本之和使用 Welch 区间。净收益已扣除固定投入，ROI 仅在新增总投入为正时展示。','Assumed losses vary only the rate difference. Recorded losses use a Welch interval for combined loss and expense. Net deducts fixed cost. ROI requires positive incremental spend.')+'</p>'+
   (o?'':note(tr('请补齐所有结果、实际处理成本和逾期损失。缺失金额不会默认为零。','Complete outcomes, costs and losses. Missing amounts are never treated as zero.'),true))+
   table(tr('组别|平均处理成本|平均逾期损失|记录处理成本合计|记录损失合计','Arm|Mean expense|Mean loss|Recorded expenses|Recorded losses'),
    [m.a,m.b].map((g,i)=>[i?'B':'A',money(g.meanCost),money(g.meanDamage),money(g.sumCost),money(g.sumDamage)]))+
   '<p>'+tr('上表仅汇总已记录金额。','The arm totals use logged amounts only.')+'</p>',tag(label,'blue'))+diagnostics(m)
 }
 function view(){
  const b=selected()
  let html=title(tr('干预实验','Intervention trial'),tr('先固定分组，再跟踪实际执行、逾期结果与成本。','Freeze assignment before tracking exposure, outcomes and costs.'),btn(tr('查看真实实验','View field experiments'),'go(24)','secondary')+btn(tr('预警复核 →','Risk reviews →'),'TrialDesk.review()','tiny'))+controls(b)
  if(!b?.trial)return html+design(b)
  const m=C.evaluate(b.rows,b.trial)
  return html+runSummary(b,m)+'<div class="riskTabs">'+[0,3,1,2].map(i=>btn(tr(['分组与回填','效果评估','收益验证','干预执行'],['Allocation and outcomes','Effect','Economics','Execution'])[i],'TrialDesk.show('+i+')',tab===i?'chosen':'')).join('')+'</div>'+
    note(esc(notice),tab===0)+(tab!==3&&b.trial.execution?.link?note(tr('按本机已取回的数据计算。最后取回时间 ','Based on the local copy. Last team pull ')+X.time(b.trial.execution.link.syncedAt)+tr('。结算前请在团队队列刷新并取回最新进度。','. Refresh and pull the team queue before settling costs.'),true):'')+(tab===0?operations(b):tab===3?X.view(b):tab===1?result(m,b.trial):ValueDesk.view(b,m)+Benefits.view(b,m)+X.settlement(b)+finance(m))
 }
 function report(){
  const b=selected()
  if(!b?.trial)return
  const t=b.trial,m=C.evaluate(b.rows,t)
  const spend=m.economics.incrementalCost==null?null:m.economics.incrementalCost*m.n+t.fixed
  save(t.id+'-report.json',JSON.stringify({version:'2.9.1',model:b.model,simulated:!!demo,maskedOutcomes:demo?.masked?100:0,
   execution:{...X.summary(b),shared:!!t.execution?.link,lastTeamPull:t.execution?.link?.syncedAt??null},trialFinances:Benefits.summarize(b,m),valueAnalysis:ValueDesk.report(b,m),
   capacity:t.execution?{cap:t.execution.cap,minutes:t.execution.minutes,hours:t.execution.hours}:null,
   design:{id:t.id,action:t.action,planned:t.planned,seed:t.seed,loss:t.loss,fixed:t.fixed,baseline:t.baseline,mde:t.mde,created:t.created,allocation:'1:1 within five raw-risk bands',endpoint:'ITT A minus B late rate',alpha:.05,power:.8},
   evaluation:m,addedSpend:spend,roiAssumed:spend>0&&m.economics.totalNet!==null?m.economics.totalNet/spend:null,
   roiRecorded:spend>0&&m.economics.observed?m.economics.observed.totalNet/spend:null,
   interpretation:demo?'Synthetic simulation only. No measured real-world intervention.':'Projected rollout at the same volume. Check eligibility, independence and completeness before interpreting.'},null,2))
 }
 return {view,review,returnsDemo,practice,snapshot,missing,restore,leave,selected,editable,openCurrent,choose,example,show,estimate,lock,template,audit,upload,load,apply,report}
})()
