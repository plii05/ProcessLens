// Human-facing labels and money ledgers for the public library and local CSV.
const FieldView=(()=>{
 const {tr,number,rate,title,note,original}=StudyUI
 const text=v=>esc(v[english?1:0])
 const pill=(s,warn)=>tag(s,warn?'warm':'blue')
 const delta=(v,digits=3)=>Number.isFinite(v)?(v>0?'+':'')+(100*v).toFixed(digits)+tr(' 个百分点',' pp'):'—'
 const cash=(v,d=2)=>Number.isFinite(v)?number(v,d):'—'
 const direction=d=>d==='higher'?tr('事件增加为改善','Higher is better'):d==='lower'?tr('事件减少为改善','Lower is better'):tr('仅比较金额','Money only')
 const count=g=>g.arms.reduce((n,a)=>n+a.n,0)
 const col=(k,v,h='')=>'<div><small>'+k+'</small><strong>'+v+'</strong>'+(h?'<small>'+h+'</small>':'')+'</div>'
 function picker(index,local,example){
  // Preserve original indices for workspace snapshots and existing deep links.
  const published=FieldData.map((s,i)=>[i,text(s.name),number(count(s.design))])
  const groups=[
   [tr('本期新增','New studies'),published.filter(([i])=>FieldData[i].added==='2.8.1')],
   [tr('往期实验','Earlier studies'),published.filter(([i])=>FieldData[i].added!=='2.8.1')]]
  if(local)groups.unshift([tr('本机','Local'),[[-1,tr('我的导入','My import'),example?tr('模拟','Synthetic'):number(count(local))]]])
  const list=groups.map(([title,cases])=>'<div class="row"><b>'+title+'</b><small>'+cases.length+'</small></div>'+
   cases.map(([i,k,n])=>'<button class="fieldItem" aria-pressed="'+(index===i)+'" onclick="FieldDesk.open('+i+')"><span>'+k+'</span><small>'+n+'</small></button>').join('')).join('')
  return '<section class="fieldMenu">'+list+
   btn(tr('＋ 导入实验','＋ Import CSV'),'FieldDesk.start()','fieldAdd')+'</section>'+
   '<select class="fieldSelect" aria-label="'+tr('切换实验','Choose experiment')+'" onchange="FieldDesk.open(+this.value)">'+
   groups.map(([title,cases])=>'<optgroup label="'+title+'">'+cases.map(([i,k,n])=>'<option value="'+i+'" '+(i===index?'selected':'')+'>'+k+' · '+n+'</option>').join('')+'</optgroup>').join('')+'</select>'
 }
 function check(all,label){
  const {status,p,expected}=all.srm
  const labels=tr({ok:'未发现比例异常',small:'期望人数不足',alert:'分组比例异常',unknown:'计划比例未知'},
   {ok:'No allocation alert',small:'Low expected count',alert:'Allocation mismatch',unknown:'No planned ratio'})
  let tip=tr('按原始各组的计划权重检验实际人数，p 小于 0.01 时提示异常。检验通过不能证明随机分组有效。',
    'Checks original group counts against planned weights. A p-value below 0.01 flags a mismatch. Passing cannot establish randomization.')
  if(status==='unknown')tip=tr('未提供明确的计划比例，不用实际人数推测分组方案。结果仅作描述。','No specified ratio. Observed counts are never used as design weights. Descriptive only.')
  if(status==='small')tip=tr('至少一组的期望人数小于 5，暂停比例检验。','At least one expected count is below 5. Allocation test withheld.')
  if(status==='alert')tip=tr('请核对漏记、重复入组和原始分配计划。当前差异仅作描述。','Check for omissions, duplicate enrollment or an incorrect allocation plan. Descriptive only.')
  const pv=p==null?'':p<.0001?'p < 0.0001':'p = '+p.toFixed(4)
  const ratio=expected?all.arms.map(g=>g.weight).join(' ∶ '):'—'
  return '<details class="fieldChecks"><summary>'+tr('分组检查','Allocation check')+'　'+pill(labels[status],status!=='ok')+'　'+pv+'</summary><p>'+tip+'</p>'+
   '<p>'+tr('原始计划比例','Original weights')+'　'+ratio+'</p>'+
   table(tr('原始分组|预期人数|实际人数|实际占比','Original arm|Expected|Observed|Share'),
    all.arms.map((g,i)=>[label(g.id),number(expected?.[i],1),number(g.n),rate(g.n/all.n)]))+'</details>'
 }
 function effects({shown:r,study,design},label){
  const money=r.direction==='money',metric=study?text(study.metric):money?tr('单笔收入','Revenue per unit'):tr('事件率','Event rate')
  const labels=tr({positive:'有改善',negative:'指标变差',uncertain:'区间含零',incomplete:'结果不全',descriptive:'仅描述',money:'金额比较'},
   {positive:'Improved',negative:'Worse',uncertain:'Inconclusive',incomplete:'Incomplete',descriptive:'Descriptive',money:'Amounts only'})
  const score=g=>money?(g.revenue===null?null:g.revenue/g.n):g.rate
  const max=Math.max(0,...r.arms.map(score))||1
  let body='<div class="row fieldSub"><h3>'+metric+(money?' · '+esc(design.currency||''):'')+'</h3><small>'+direction(r.direction)+'</small></div>'
  if(money||r.arms.every(g=>!g.missing)){
   body+=r.arms.map(g=>{
    const x=score(g)
    return '<div class="fieldBar"><span>'+label(g.id)+'</span><i><b class="'+(g.id===r.control?'base':'')+'" style="width:'+100*(x||0)/max+'%"></b></i><strong>'+(money?cash(x,3):rate(x,3))+'</strong></div>'
   }).join('')+'<small>'+tr('横条从零起，最长一条为本次最高值。','Bars start at zero and scale to this comparison’s maximum.')+'</small>'
  }
  if(!money){
   const width=rate(r.comparisons[0].level,2)
   const span=c=>{const a=c.ci||c.bounds;return a?(100*a[0]).toFixed(2)+' ~ '+(100*a[1]).toFixed(2):'—'}
   body+=table(tr('相对对照组|改善幅度|区间或界限（百分点）|判断','Vs control|Improvement|Interval or bounds (pp)|Finding'),
    r.comparisons.map(c=>[label(c.id),delta(c.delta),span(c),tag(labels[c.verdict],c.verdict==='positive'?'':c.verdict==='negative'||c.bounds?'warm':'blue')]))
   if(r.comparisons.some(c=>c.bounds))body+=note(tr('未知结果保留在原组。结果不全时仅列出最好和最坏情况下的界限，暂不估算该比较的净收益。',
    'Unknown outcomes stay in their original arms. Incomplete comparisons show best/worst bounds only and withhold net benefit.'),true)
   if(r.comparisons.some(c=>c.ci))body+='<p>'+(r.comparisons.length>1?tr('各策略分别与对照组比较。Bonferroni 校正后，单次区间为 ','Each strategy vs control. Bonferroni coverage per comparison is ')+width+tr('，目标整体置信水平为 95%。',' targeting 95% family coverage.'):tr('Newcombe 95% 置信区间，按独立样本近似。','Newcombe 95% interval assuming independent observations.'))+'</p>'
  }
  if(!r.randomized)body+=note(tr('未声明随机分组，差异可能来自人群构成。仅作描述。','Assignment was not declared randomized. Differences may reflect the population mix. Descriptive only.'),true)
  if(r.arms.some(g=>g.n<30))body+=note(tr('至少一组少于 30 笔，涉及该组的比较仅作描述。','An arm has fewer than 30 units. Comparisons involving it are descriptive.'),true)
  if(money)body+=table(tr('组别|样本|','Arm|Units|')+metric+tr('|相对对照组','|Vs control'),
   r.arms.map(g=>[label(g.id),number(g.n),cash(score(g),3),cash(r.comparisons.find(c=>c.id===g.id)?.revenue,3)]))
  else body+=table(tr('组别|入组|事件数|未知|事件率','Arm|Enrolled|Events|Unknown|Event rate'),
   r.arms.map(g=>[label(g.id),number(g.n),number(g.events),number(g.missing),rate(g.rate,3)]))
  return body
 }
 function evidence(study){
  if(!study?.evidence)return ''
  const {titles,rows}=study.evidence
  return table(text(titles),rows.map(row=>row.map(x=>Array.isArray(x)?text(x):typeof x==='number'?number(x,3):esc(x))))
 }
 const euros=x=>(x<0?'−':'')+'€'+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
 function storeResult(v){
  return '<div class="fieldStats">'+col(tr('情景净收益','Scenario net'),euros(v.net))+col('ROI',rate(v.roi,1))+
   col(tr('每店每月回本所需增量','Break-even lift per store-month'),euros(v.breakEven),rate(v.breakEvenLift))+'</div>'
 }
 function storeControls(v){
  const slide=(name,label,id,min,max,x,value)=>'<label>'+label+'　<b id="'+id+'">'+value+'</b>'+
   '<input type="range" name="'+name+'" min="'+min+'" max="'+max+'" step="1" value="'+x+'"></label>'
  const [lo,hi]=v.publishedSensitivity95
  return '<div class="row fieldSub"><h3>'+tr('调整盈亏假设','Test the break-even point')+'</h3>'+
   btn(tr('恢复研究假设','Reset assumptions'),'FieldDesk.resetStores()','tiny')+'</div>'+
   '<form class="fieldScenario" onsubmit="event.preventDefault()" oninput="FieldDesk.adjust(this)">'+
   slide('sales',tr('每店每月新增销售额','Additional sales per store-month'),'fieldSales',0,1800,v.extraSales,'€'+number(v.extraSales))+
   slide('share',tr('增加值占比','Value added share'),'fieldShare',5,90,v.sharePercent,v.sharePercent+'%')+'</form>'+
   '<div id="fieldEstimate" aria-live="polite">'+storeResult(v)+'</div>'+
   '<small>'+tr('保持总投入 €87,930 和每店月销售基准 €27,000 不变。情景随 JSON 导出，切换案例后恢复。','Holds expenses at €87,930 and baseline monthly sales at €27,000 per store. The scenario exports to JSON and resets on leaving.')+'</small>'+
   note(tr('按原论文假设换算的敏感性范围为 ','Sensitivity at the published assumptions ranges from ')+euros(lo)+' – '+euros(hi)+
    tr('。按销售回归系数 0.032 ± 1.96 × 0.014 换算，仅反映销售效应的不确定性。仍有亏损可能。',' using the log sales estimate 0.032 ± 1.96 × 0.014. This covers sales uncertainty only. A loss remains possible.'),true)
 }
 function finance({design,shown:r,study,scenario},label){
  const currency=esc(design.currency)
  let html=study?'<h3 class="fieldSub">'+text(study.moneyTitle)+'</h3><div class="fieldStats">'+study.highlights.map(h=>col(text(h.label),text(h.value))).join('')+'</div><p>'+text(study.moneyNote)+'</p>':''
  if(study?.evidenceOnly)return html+(scenario?storeControls(scenario):evidence(study))
  if(study?.receipts)return html+
   '<h3 class="fieldSub">'+tr('组内回款合计','Collections by arm')+' · '+currency+'</h3>'+
   table(tr('组别|样本|回款合计|单位均值','Arm|Units|Collections|Mean'),
    r.arms.map(a=>[label(a.id),number(a.n),cash(a.revenue),cash(a.revenue/a.n,3)]))+
   note(text(study.basis),false)
  if(study?.id==='rondeau')return html+evidence(study)
  if(study?.clustered)return html+table(tr('组别|应答户数|捐款 USD|奖品 USD','Arm|Answered|Donations USD|Prize USD'),
   r.arms.map((a,i)=>[label(a.id),number(study.inputs.answered[i]),cash(a.revenue),cash(a.fixed)]))+note(text(study.note))
  if(!currency)return html+note(tr('没有可用金额。导入财务字段后可复算。','No amounts. Import financial columns to calculate economics.'))
  const fields=['revenue','cogs','cost','loss','fixed']
  if(!r.arms.some(a=>fields.some(k=>a[k]!=null)))return html||note(tr('没有可用金额。导入财务字段后可复算。','No amounts. Import financial columns to calculate economics.'))
  html+='<h3 class="fieldSub">'+tr('各组金额合计','Arm totals')+' · '+currency+'</h3>'+
   table(tr('组别|收入|营业成本|干预费|额外损失|固定投入','Arm|Revenue|COGS|Intervention|Loss|Fixed'),
    r.arms.map(a=>[label(a.id),...fields.map(k=>cash(a[k]))]))
  html+='<h3 class="fieldSub">'+tr('每个策略相对对照组的增量','Increment vs control')+' · '+currency+'</h3>'+
   table(tr('策略|单笔收入差|单笔毛利差|单笔干预费差|单笔损失差|估计净收益|ROI','Strategy|Revenue/unit|Gross profit/unit|Expense/unit|Loss/unit|Est. net|ROI'),
    r.comparisons.map(c=>[label(c.id),...[c.revenue,c.profit,c.cost,c.loss].map(x=>cash(x,3)),cash(c.net),rate(c.roi,1)]))
  if(r.comparisons.some(c=>c.net===null))html+=note(tr('缺少金额或结果时，对应净收益和 ROI 留空。破折号代表无法计算。','Missing amounts or outcomes withhold the corresponding net and ROI. A dash means unavailable.'))
  if(!r.randomized||r.srm.status!=='ok'||r.arms.some(a=>a.n<30))html+=note(tr('仅展示收支差额，尚不足以将收益归因于干预。','Accounting comparison only. Attribution is not established.'),true)
  return html+'<p>'+tr('毛利为收入减营业成本。按各干预组样本量放大单笔毛利差，再减新增干预费、额外损失差和一次性固定投入差。新增干预费与固定投入差之和为正时才计算 ROI。金额点估计不代表实际利润。','Gross profit is revenue less COGS. Scale unit differences by treatment size and deduct incremental intervention expense, loss and fixed costs. ROI requires positive incremental intervention and fixed spend. Net is a point estimate.')+'</p>'
 }
 function render(ctx){
  const {index,local,study,all,shown:r,pooled,tab,example,design}=ctx
  const label=id=>id==='all-treated'&&pooled?tr('干预组合并','All treatments'):study?text(study.labels[id]):original(id)
  const name=study?text(study.name):tr('我的导入','My import')
  const kind=study?tr('公开实验','Published study'):example?tr('模拟模板','Synthetic template'):tr('本机汇总','Local summary')
  const desc=study?text(study.action):tr('按导入文件保留最初分组，仅保存统计汇总。','Original assignments retained. Only arm summaries are saved.')
  const model=study?.evidenceOnly
  const missing=model?0:sumMissing(r)
  const active=r?.comparisons[0]
  const stat=model||r.direction==='money'?col(tr('币种','Currency'),esc(design.currency)):missing?col(tr('结果缺失','Missing'),number(missing)):r.comparisons.length>1?
   col(tr('分别对照','Comparisons'),String(r.comparisons.length)):col(tr('改善幅度','Improvement'),delta(active.delta))
  const btnTab=(i,k)=>btn(k,'FieldDesk.show('+i+')',tab===i?'chosen':'')
  const variants=study?.pool?'<div class="fieldSwitch">'+[tr('合并干预组','Pooled'),tr('分策略比较','By strategy')].map((s,i)=>
   '<button aria-pressed="'+(i===0?pooled:!pooled)+'" onclick="FieldDesk.compare('+i+')">'+s+'</button>').join('')+'</div>':''
  const controls='<div class="row fieldControls"><div class="riskTabs">'+btnTab(0,tr('干预效果','Effects'))+btnTab(1,tr('收入与收益','Economics'))+'</div>'+variants+'</div>'
  const source=study?'<a href="'+esc(study.url)+'" target="_blank" rel="noopener noreferrer">'+esc(study.source)+' ↗</a>':btn(tr('移除本机汇总','Remove local summary'),'FieldDesk.clear()','tiny')
  return title(tr('真实实验','Field experiments'),tr('查看 '+FieldData.length+' 项独立研究，或导入已有分组。外部研究不能证明本工作台已实现同等收益。','Explore '+FieldData.length+' studies or import your own groups. External findings do not establish gains from using ProcessLens.'),
   btn(tr('决策案例','Decision cases'),'DecisionDesk.open(0)','secondary')+(study?.id==='retail'?btn(tr('投放回测','Targeting'),'DecisionDesk.open(1)','primary'):'')+btn(tr('设计新实验 →','Design a trial →'),'go(23)','secondary'))+
   '<div class="fieldGrid">'+picker(index,local,example)+'<section class="fieldPanel"><div class="row">'+
   '<h2>'+name+'</h2>'+pill(kind,!study&&example)+'</div><p>'+desc+'</p>'+
   '<div class="fieldStats">'+col(study?.unit?text(study.unit):tr('总样本','Units'),number(count(design)))+
   (model?col(tr('分组数','Groups'),String(design.arms.length)):col(tr('对照组','Control'),label(all.control)))+stat+'</div>'+
   controls+(tab===0?((model?'<h3 class="fieldSub">'+text(study.metric)+'</h3>':effects(ctx,label))+evidence(study)):finance(ctx,label))+
   (study&&tab===0?note(text(study.note)):'')+
   (model?'<small>'+tr('仅有公开估计与样本数。导出研究表用于核对，不能作为原始实验 CSV 导入。','Estimates and sample sizes only. The evidence CSV is for review and cannot be imported as arm data.')+'</small>':
     study?.clustered?'':check(all,id=>study?original(id)+' · '+label(id):label(id)))+
   (study&&!(study.receipts&&tab===1)?'<p>'+text(study.basis)+'</p>':'')+'<div class="row fieldFoot">'+source+
   (study?.dataURL?'<a href="'+esc(study.dataURL)+'" target="_blank" rel="noopener noreferrer">'+tr('公开明细','Source data')+' ↗</a>':'')+
   btn(model?tr('导出研究表 CSV','Evidence CSV'):tr('导出分组汇总 CSV','Arm summary CSV'),'FieldDesk.summary()','tiny')+'</div></section></div>'
 }
 const sumMissing=r=>r.arms.reduce((n,g)=>n+g.missing,0)
 return {render,storeResult}
})()
