// Published evidence and an independent, fixed-volume retail replay.
const DecisionDesk=(()=>{
 const {tr,number,rate,note,title}=StudyUI
 const msg=pair=>esc(pair[english?1:0])
 const names={lift:['增量优先','Uplift'],propensity:['购买倾向优先','Propensity'],random:['随机选择','Random']}
 const offerName=j=>j===1?tr('男装邮件','Menswear'):tr('女装邮件','Womenswear')
 const signed=(v,d=1)=>(v>0?'+':'')+number(v,d)
 const usd=(v,d=2)=>(v<0?'−':'')+'$'+number(Math.abs(v),d)
 const interval=(x,format=v=>number(v,1))=>format(x.low)+' – '+format(x.high)
 const sectors=[...new Set(Object.values(CaseNotes).map(c=>c.sector[0]))]
 const rows=()=>FieldData.map((s,i)=>({...s,i,...CaseNotes[s.id]})).sort((a,b)=>Number(b.i>=7)-Number(a.i>=7)).filter(c=>!filterId||sectors[filterId-1]===c.sector[0])
 let mode=0,filterId=0,options={...TargetingCore.defaults},invalid=false
 const calc=()=>TargetingCore.evaluate(TargetingData,options)
 const snapshot=()=>({mode,filterId,options:{...options}})
 function restore(s){
  mode=s?.mode===1?1:0
  filterId=Number.isInteger(s?.filterId)&&s.filterId>=0&&s.filterId<=sectors.length?s.filterId:0
  try{options=TargetingCore.parameters(s?.options)}catch{options={...TargetingCore.defaults}}
  invalid=false
 }
 function open(i=0){mode=i===1?1:0;invalid=false;go(25)}
 function filter(i){filterId=i;render()}
 function reset(){options={...TargetingCore.defaults};invalid=false;render()}
 function demo(){options={...TargetingCore.defaults};open(1)}
 function route(hash){
  if(hash==='#targeting')open(1)
  if(hash==='#decisions'){filterId=0;open(0)}
 }
 function showcase(){
  const controls=[tr('全部','All'),...sectors.map(v=>msg(Object.values(CaseNotes).find(c=>c.sector[0]===v).sector))]
  const chips=controls.map((s,i)=>`<button aria-pressed="${filterId===i}" onclick="DecisionDesk.filter(${i})">${s}</button>`).join('')
  const catalog=rows().map(c=>{
   const n=c.design.arms.reduce((s,g)=>s+g.n,0)
   return `<section class="dcCard"><div class="dcEyebrow">${msg(c.sector)}<span>·</span>${msg(c.name)}<small>n = ${number(n)}</small></div>
    <h2>${msg(c.question)}</h2><p>${msg(c.finding)}</p>
    <div class="dcNext"><b>${tr('建议','Next step')}</b>${msg(c.decision)}</div>
    <div class="dcAction"><details><summary>${tr('证据局限','Limitations')}</summary><p>${msg(c.caution)}</p>
    <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.source)} ↗</a></details>
    ${btn(tr('查看实验 →','View trial →'),'FieldDesk.open('+c.i+')')}</div></section>`
  }).join('')
  return `<section class="dcFeature"><div><small>${tr('零售邮件　/　互动案例','RETAIL EMAIL　/　INTERACTIVE')}</small>
   <h2>${tr('如果只能发 8,000 封邮件，应该发给谁？','Who should get the 8,000 emails?')}</h2>
   <p>${tr('用同一批 32,000 名验证客户，比较按增量、按购买倾向和随机选择的结果。','Compare uplift, purchase propensity and random selection on the same 32,000 held-out customers.')}</p></div>
   ${btn(tr('调整投放方案 →','Explore targeting →'),'DecisionDesk.demo()','primary')}</section>
   <div class="dcFilters">${chips}</div><div class="dcGrid">${catalog}</div>
   <p>${tr('各项研究独立开展，观察单位、追踪周期和币种各不相同。建议用于设计下一轮实验。','These independent studies use different units, follow-up periods and currencies. Use the suggested actions to design follow-up trials.')}</p>`
 }
 function inputs(){
  const choice=(v,s)=>`<option value="${v}" ${options.offer===v?'selected':''}>${s}</option>`
  const field=(name,label,max,step)=>`<label>${label}<input type="number" min="0" max="${max}" step="${step}" value="${options[name]}" name="${name}" required></label>`
  return `<section class="tgControl"><div class="row"><h2>${tr('投放设置','Campaign settings')}</h2>
   ${btn(tr('恢复默认','Reset'),'DecisionDesk.reset()','tiny')}</div>
   <form oninput="DecisionDesk.update(this)" onsubmit="event.preventDefault()">
   <div class="tgInputs"><label><span>${tr('覆盖比例','Reach')} <b id="tgPct">${options.coverage}%</b></span>
   <input type="range" name="coverage" min="0" max="100" step="1" value="${options.coverage}"></label>
   <label>${tr('邮件内容','Offer')}<select name="offer">${choice('learned',tr('由训练集选择','Learned'))}${choice('B',offerName(1))}${choice('C',offerName(2))}</select></label>
   ${field('margin',tr('毛利率 (%)','Margin (%)'),100,'0.1')}
   ${field('cost',tr('单封费用 ($)','Cost per email ($)'),1000,'0.001')}
   ${field('fixed',tr('固定费用 ($)','Fixed spend ($)'),10000000,'0.01')}</div></form>
   <small>${tr('费用及毛利率为情景假设。只在浏览器中回测，不会发送邮件。','Hypothetical costs and margin. Local analysis only. No emails are sent.')}</small></section>`
 }
 function update(form){
  const x=form.elements
  const p={offer:x.offer.value}
  invalid=false
  for(const k of ['coverage','margin','cost','fixed']){
   if(x[k].value===''||x[k].validity?.valid===false)invalid=true
   p[k]=Number(x[k].value)
  }
  if(!invalid)try{options=TargetingCore.parameters(p)}catch{invalid=true}
  $('#exp').disabled=invalid
  $('.dcBottom button').disabled=invalid
  $('#tgPct').textContent=p.coverage+'%'
  $('#tgResult').innerHTML=invalid?note(tr('请补全设置并检查输入范围。毛利率为 0 至 100%，单封费用最多 1,000 美元，固定费用最多 1,000 万美元。','Complete all inputs. Margin must be 0–100%, unit cost $0–1,000 and fixed spend $0–10 million.'),true):result(calc())
  if(!invalid)dirty()
 }
 const groupName=k=>{
  const category=k.startsWith('11')?tr('两类均购','Both categories'):k.startsWith('10')?tr('仅购男装','Menswear only'):tr('仅购女装','Womenswear only')
  return category+' · '+(k.endsWith('R')?tr('近 6 个月','1–6 months'):tr('7–12 个月','7–12 months'))
 }
 function conclusion(r){
  if(r.slots===r.n&&r.comparisons.every(c=>Math.abs(c.buyers.value)<1e-10&&Math.abs(c.sales.value)<1e-10))return tr('覆盖全员且邮件内容相同，三种选人方式得到相同结果。','At full coverage with identical offers, all three policies coincide.')
  if(!r.slots)return tr('未分配邮件，投放费用和增量均为零。','No emails allocated. Spend and lift are zero.')
  const c=r.comparisons[0],other=r.comparisons[1]
  const outcome=x=>x.low>0?tr('更高','higher'):x.high<0?tr('更低','lower'):tr('未见明确差异','inconclusive')
  return tr('与随机选择相比，增量优先的购买人数'+(c.buyers.low>0?'更多':c.buyers.high<0?'更少':'未见明确差异')+'，销售额'+outcome(c.sales)+'。与购买倾向优先相比，购买人数'+(other.buyers.low>0?'更多':other.buyers.high<0?'更少':'未见明确差异')+'。','Uplift vs random selection • buyers '+outcome(c.buyers)+', sales '+outcome(c.sales)+'. Uplift vs propensity • buyers '+outcome(other.buyers)+'.')
 }
 function plot(r){
  const values=r.policies.map(p=>p.buyers)
  const lo=Math.min(0,...values.map(v=>v.low)),hi=Math.max(0,...values.map(v=>v.high))
  const pos=x=>100*(x-lo)/(hi-lo||1)
  return `<div class="tgPlot">${r.policies.map((p,i)=>{
   const b=p.buyers
   return `<div class="tgLine"><span>${msg(names[p.id])}</span><div class="tgTrack" aria-hidden="true">
    <i style="left:${pos(0)}%"></i><em style="left:${pos(b.low)}%;width:${pos(b.high)-pos(b.low)}%"></em><b style="left:${pos(b.value)}%"></b>
    </div><strong>${signed(b.value)}</strong><small>${interval(b)}</small></div>`
  }).join('')}</div>`
 }
 function result(r){
  const a=r.policies[0],vs=r.comparisons[0]
  const tile=(label,value,sub)=>`<div><small>${label}</small><strong>${value}</strong><small>${sub}</small></div>`
  const cmp=table(tr('增量优先对比|多购买人数|95% 区间|销售额差|95% 区间','Uplift vs|Extra buyers|95% CI|Sales difference|95% CI'),
   r.comparisons.map(c=>[msg(names[c.against]),signed(c.buyers.value),interval(c.buyers),usd(c.sales.value),interval(c.sales,v=>usd(v,0))]))
  const money=table(tr('策略|增量销售额|情景净收益|净收益 95% 区间|单封保本上限|情景 ROI','Strategy|Sales lift|Modeled net|Net 95% CI|Break-even per email|Modeled ROI'),
   r.policies.map(p=>[msg(names[p.id]),usd(p.sales.value),usd(p.net.value),interval(p.net,v=>usd(v,0)),p.breakEven==null?'—':p.breakEven<0?tr('免费也亏损','Loss even if free'):usd(p.breakEven,3),rate(p.roi,1)]))
  const alloc=table(tr('历史购买 · 距上次购买|候选人数|预计增量（百分点）|邮件|分配名额','History · Recency|Eligible|Training lift (pp)|Email|Allocated'),
   a.allocations.map(g=>[groupName(g.id),number(g.size),signed(g.gain*100,3),offerName(g.send),'<b>'+number(g.units)+'</b>']))
  const label=r.reference?tr('默认比较','Reference'):tr('探索性比较','Exploratory')
  return `<section class="tgPanel"><div class="row"><h2>${tr('同样的名额，谁带来更多购买？','Which policy adds more buyers?')}</h2>${tag(label,'blue')}</div>
   <div class="tgTiles">
   ${tile(tr('投放名额','Email slots'),number(r.slots),tr('验证集 ','Test pool ')+number(r.n))}
   ${tile(tr('购买人数差 · 对比随机','Buyers vs random'),signed(vs.buyers.value),'95% '+tr('区间 ','CI ')+interval(vs.buyers))}
   ${tile(tr('销售额差 · 对比随机','Sales vs random'),usd(vs.sales.value,0),'95% '+tr('区间 ','CI ')+interval(vs.sales,v=>usd(v,0)))}
   </div><p class="tgConclusion" role="status">${conclusion(r)}</p>
   <h3>${tr('各策略相比不发邮件的新增购买人数','Expected additional buyers vs no email')}</h3>
   ${plot(r)}<small>${tr('圆点为估计值，横线为近似 95% 区间，竖线为零。人数表示期望值。','Dots show expected buyers. Lines show approximate 95% intervals. The vertical mark indicates zero.')}</small>
   ${cmp}
   <p>${tr('增量优先按邮件带来的购买率提升选人。购买倾向优先选原本就容易购买的人。随机选择在所有人中等概率抽取。','Uplift targets the largest predicted change. Propensity prioritizes likely buyers in the absence of email. Random gives every customer an equal chance.')}</p>
   <p>${tr('区间按固定方案计算。反复调整名额和邮件后只宜用于探索。','Intervals assume fixed policies. Treat repeated changes to reach or offer as exploratory.')}</p></section>
   <section class="tgPanel"><div class="row"><h2>${tr('按假设成本测算收益','Scenario economics')}</h2>${tag(tr('总投入 ','Spend ')+usd(r.spend),'blue')}</div>
   ${money}<p>${tr('相对不发邮件，情景净收益等于增量销售额乘毛利率，再扣单封费用和固定费用。保本上限已扣除固定费用。ROI 只在总投入为正时计算。','Net vs no email equals sales lift times margin less all email and fixed costs. Break-even accounts for fixed spend. ROI requires positive spend.')}</p>
   ${note(tr('实际费用和毛利率未公开。区间仅反映销售额的抽样误差，未计退款或成本变化。','Actual costs and margin are unknown. Intervals reflect sales sampling error only, excluding changes in costs or returns.'))}</section>
   <section class="tgPanel"><h2>${tr('增量优先如何分配名额？','How uplift allocates the available emails')}</h2>
   <p>${tr('按历史品类及距上次购买月数分组。只用训练集选择邮件和排序，名额不足的最后一组内随机选取。两项基线统一发送','Group by past categories and recency. Choose offers and rank using training data only. Sample randomly in the last partially covered group. Both baselines send ')}${offerName(r.common)}${tr('。','.')} </p>
   ${alloc}<details><summary>${tr('数据来源与验证方法','Source and validation method')}</summary>${method()}</details></section>`
 }
 function method(){
  const src=FieldData[0]
  return '<p>'+tr('Hillstrom 零售邮件随机实验记录 64,000 位客户的两周购买结果。按固定行序哈希分为训练和验证各 32,000 人。线上只保存六类客群的分组统计。','Hillstrom’s randomized email trial followed 64,000 customers for two weeks. A fixed row hash splits training and evaluation equally. Only summaries for six strata are shipped.')+'</p><p>'+
   tr('每层各邮件组购买率向该组训练均值平滑，权重相当于 500 人。增量优先按最优邮件与不发邮件的预测购买率差排序。两个基线共用训练集整体最优邮件。固定邮件时三种策略使用相同邮件。','Rates shrink toward each arm’s training mean with 500 pseudo-observations. Uplift ranks the best offer against no email in each stratum. Both baselines use the best overall training offer. Fix an offer to use it for all policies.')+'</p><p>'+
   tr('用验证集中各层邮件组与对照组的均值差乘分配人数。比较两个策略时对相同组的权重先相减，再计算均值方差。区间为逐项正态近似，未覆盖重新训练、多个方案择优或未来客群变化。','Multiply held-out arm differences by allocations. Subtract policy weights before computing variance for shared cells. Pointwise normal intervals omit refitting, scenario selection and future population shifts.')+'</p>'+
   '<a href="'+esc(src.url)+'" target="_blank" rel="noopener noreferrer">'+esc(src.source)+' ↗</a>　'+btn(tr('查看原始实验','Original trial'),'FieldDesk.open(0)')
 }
 function help(){popup(tr('决策案例与投放回测','Decisions and targeting'),method())}
 function view(){
  invalid=false
  const tabs='<div class="dcTabs">'+[tr('案例库','Cases'),tr('零售投放回测','Targeting')].map((label,i)=>'<button aria-pressed="'+(i===mode)+'" onclick="DecisionDesk.open('+i+')">'+label+'</button>').join('')+'</div>'
  const download='<div class="dcBottom">'+btn(tr('导出计算数据 JSON','Export data JSON'),'DecisionDesk.report()','secondary')+'</div>'
  return title(tr('决策案例','Decision cases'),mode?
   tr('零售邮件随机实验 · 32,000 人训练，32,000 人验证。','Retail email trial · 32,000 training and 32,000 held-out customers.'):
   tr('从 15 项公开实验中查看业务结果、行动建议和证据局限。','Explore results, next steps and limitations from 15 public trials.'),tabs)+
   (mode?inputs()+'<div id="tgResult">'+result(calc())+'</div>':showcase())+download
 }
 function report(){
  if(invalid)return
  const r=mode?{type:'retail-targeting',study:FieldData[0].url,aggregates:TargetingData,...calc(),
   currency:'USD',basis:'Offline two-week estimates vs no email. Contrasts are uplift minus each baseline. Scenario costs are assumptions.',
   legend:'arm 0 no email, 1 menswear, 2 womenswear. History mens/womens flags, R 1-6 months, L 7-12. Test tuples [n,buyers,sum cents,sum squared cents].',
   limits:'Pointwise normal 95% intervals conditional on fixed policy, test strata and scenario. No adjustment for repeated choices.'}:
   {type:'casebook',cases:rows().map(({id,question,finding,decision,caution,source,url})=>({id,question,finding,decision,caution,source,url}))}
  save('processlens-'+r.type+'.json',JSON.stringify({version:'2.9.0',...r},null,2))
 }
 function brief(){
  if(invalid)return
  const lines=['# ProcessLens · '+tr('决策简报','Decision brief'),'']
  if(!mode){
   for(const c of rows())lines.push('## '+msg(c.question),'',msg(c.finding),'','**'+tr('下一步','Next step')+'**  '+msg(c.decision),'',
    '**'+tr('局限','Caution')+'**  '+msg(c.caution),'','['+c.source+']('+c.url+')','')
  }else{
   const r=calc()
   lines.push('## '+tr('零售邮件投放回测','Retail targeting'),'',
    tr('训练集与验证集各 32,000 人，投放名额 ','32,000 each for training and evaluation. Email slots ')+number(r.slots)+' · '+(options.offer==='learned'?tr('由训练集选邮件','Learned offer'):offerName(options.offer==='B'?1:2)),'',conclusion(r),'',
    tr('与不发邮件相比，预计新增购买人数、销售额与情景净收益','Expected additional buyers, sales lift and modeled net vs no email'),'')
   const range=(x,f)=>f(x.value)+' ['+interval(x,f)+']'
   for(const p of r.policies)lines.push('- '+msg(names[p.id])+' · '+range(p.buyers,v=>number(v,1))+' · '+range(p.sales,v=>usd(v))+' · '+range(p.net,v=>usd(v)))
   lines.push('',tr('增量优先相比其他策略的购买人数差与销售额差','Uplift differences in buyers and sales vs each baseline'),'')
   for(const p of r.comparisons)lines.push('- '+msg(names[p.against])+' · '+range(p.buyers,v=>number(v,1))+' · '+range(p.sales,v=>usd(v)))
   lines.push('',tr('假设毛利率、单封费用、固定费用','Assumed margin, per-email and fixed costs')+' · '+options.margin+'% · '+usd(options.cost,3)+' · '+usd(options.fixed),'',
    tr('括号内为固定策略下的近似 95% 区间。调整覆盖率或邮件后仅作探索。销售额观察期为两周，净收益依赖假设。','Bracketed values are approximate 95% intervals for fixed policies. Changing reach or offer is exploratory. Two-week sales and hypothetical net returns.'),'',
    '['+FieldData[0].source+']('+FieldData[0].url+')')
  }
  save('processlens-'+(mode?'targeting':'cases')+'.md',lines.join('\n')+'\n')
 }
 return {view,open,demo,route,filter,help,update,reset,snapshot,restore,brief,report}
})()
