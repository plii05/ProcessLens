// This module is bundled in the Worker and the client. Only validate() runs
// on the server. Never serialize a full workspace, source label, seed, or row.
const TeamAssets=(()=>{
 const refs=()=>typeof FieldCore==='undefined'?teamAssetImports:{FieldCore,FieldData,TargetingCore}
 const fields=['revenue','cogs','cost','loss','fixed']
 const code=i=>String.fromCharCode(65+i)
 const check=ok=>{if(!ok)throw Error('INVALID')}
 const count=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max
 const amount=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max
 const precise=(v,d=2)=>Number.isFinite(v)&&Number(v.toFixed(d))===v
 function exact(p,keys){
  check(p&&typeof p==='object'&&!Array.isArray(p)&&Reflect.ownKeys(p).length===keys.length&&
   keys.every(k=>Object.hasOwn(p,k)&&Object.getOwnPropertyDescriptor(p,k).enumerable))
 }
 const list=(x,min,max)=>check(Array.isArray(x)&&x.length>=min&&x.length<=max&&
  Reflect.ownKeys(x).length===x.length+1&&Array.from(x,(_,i)=>Object.hasOwn(x,i)).every(Boolean))
 const same=(x,y)=>x===y||!!(x&&y&&typeof x==='object'&&typeof y==='object'&&
  Object.keys(x).length===Object.keys(y).length&&Object.keys(y).every(k=>Object.hasOwn(x,k)&&same(x[k],y[k])))
 function template(arms){
  const patterns=[[600,120,7200,3600,0,0,0],[300,96,5760,2880,300,0,50],[300,30,1800,900,600,0,20]]
  return arms.length===3&&patterns.every(row=>arms.some(a=>['n','events',...fields].every((k,i)=>a[k]===row[i])))
 }
 function field(p){
  exact(p,['kind','source','study','design'])
  const d=p.design
  exact(d,['currency','direction','arms','control','randomized'])
  check(typeof d.currency==='string'&&/^(?:[A-Z]{3})?$/.test(d.currency))
  list(d.arms,2,12)
  let hasMoney=false
  d.arms.forEach((a,i)=>{
   exact(a,['id','n','events','missing','weight',...fields])
   check(a.id===code(i)&&a.weight!==undefined&&(a.weight==null)===(d.arms[0].weight==null))
   check(d.direction==='money'?a.missing===0&&a.events===null:a.events!=null)
   for(const k of fields)if(a[k]!==null){check(precise(a[k]));hasMoney=true}
  })
  check((!hasMoney||d.currency)&&(d.direction!=='money'||hasMoney))
  const {FieldData,FieldCore}=refs()
  FieldCore.evaluate(d)
  if(p.source==='published'){
   const study=FieldData.find(s=>s.id===p.study)
   check(study&&!study.evidenceOnly&&same(d,study.design))
  }else check(p.study===null&&p.source===(template(d.arms)?'synthetic':'self'))
 }
 // Both reproducible versions of the built-in trial. Regression tests check
 // these totals against TrialDemo, including the optional 100 masked outcomes.
 function demoTrial(masked){
  return {kind:'trial',source:'synthetic',model:'boston311',baseline:.2,mde:.08,planned:658,
   fixed:500,loss:200,allocation:false,imbalance:false,arms:[
    {n:500,missing:0,late:112,costN:500,cost:1605,damageN:500,damage:22960,receivedN:500,received:15},
    {n:500,missing:masked?100:0,late:masked?41:57,costN:500,cost:5179,damageN:masked?400:500,damage:masked?8577:11939,receivedN:500,received:459}
   ]}
 }
 function trial(p){
  exact(p,['kind','source','model','baseline','mde','planned','fixed','loss','allocation','imbalance','arms'])
  check(['boston311','olist','scms'].includes(p.model)&&amount(p.baseline,1)&&p.baseline<1&&
   amount(p.mde,p.baseline)&&p.mde>0&&p.mde<p.baseline&&amount(p.fixed,1e9)&&amount(p.loss,1e9)&&
   Number.isSafeInteger(p.planned)&&p.planned>=2&&typeof p.imbalance==='boolean'&&typeof p.allocation==='boolean')
  list(p.arms,2,2)
  const [a,b]=p.arms
  for(const g of p.arms){
   exact(g,['n','missing','late','costN','cost','damageN','damage','receivedN','received'])
   check(count(g.n,5000)&&g.n>0&&count(g.missing,g.n)&&count(g.late,g.n-g.missing)&&
    count(g.receivedN,g.n)&&count(g.received,g.receivedN)&&count(g.costN,g.n)&&count(g.damageN,g.n-g.missing))
   for(const k of ['cost','damage']){
    const n=g[k+'N']
    check(!n?g[k]===null:precise(g[k])&&amount(g[k],1e9*(k==='damage'?Math.min(n,g.late):n)))
   }
  }
  check(a.n+b.n<=5000&&a.n+b.n>a.missing+b.missing&&(Math.abs(a.n-b.n)<=1||p.allocation))
  check(p.source==='synthetic'?same(p,demoTrial(b.missing>0)):
   p.source==='self'&&!same(p.arms,demoTrial(false).arms)&&!same(p.arms,demoTrial(true).arms))
 }
 function validate(p){
  try{
   if(p?.kind==='field')field(p)
   else if(p?.kind==='trial')trial(p)
   else{
    exact(p,['kind','settings'])
    check(p.kind==='targeting')
    exact(p.settings,['coverage','margin','cost','fixed','offer'])
    refs().TargetingCore.parameters(p.settings)
    check(precise(p.settings.margin,1)&&precise(p.settings.cost,3)&&precise(p.settings.fixed))
   }
   // All admitted string fields above have bounded ASCII vocabularies.
   const body=JSON.stringify(p)
   check(body.length<=8192)
   return JSON.parse(body)
  }catch{throw Error('INVALID')}
 }

 // Client-only preparation. Replace even harmless imported labels with letters.
 function candidates(){
  const result=[]
  const add=raw=>{
   const payload=validate(raw)
   result.push({label:describe(payload),payload})
  }
  const {index,local}=FieldDesk.snapshot()
  const current=FieldData[index]
  if(current&&!current.evidenceOnly)add({kind:'field',source:'published',study:current.id,design:current.design})
  if(local){
   const {direction,currency,control,randomized}=local
   const arms=local.arms.map(({n,events,missing,weight,revenue,cogs,cost,loss,fixed},i)=>
    ({id:code(i),n,events,missing,weight,revenue,cogs,cost,loss,fixed}))
   add({kind:'field',source:template(arms)?'synthetic':'self',study:null,
    design:{arms,direction,currency,control:code(local.arms.findIndex(a=>a.id===control)),randomized}})
  }
  add({kind:'targeting',settings:DecisionDesk.snapshot().options})
  const b=TrialDesk.selected()
  if(b?.trial&&!b.practice&&b.rows.some(g=>g.outcome!=null)){
   const m=TrialCore.evaluate(b.rows,b.trial)
   const {baseline,mde,planned,fixed,loss}=b.trial
   const cents=v=>v==null?null:Number(v.toFixed(2))
   const arms=[m.a,m.b].map(g=>({n:g.n,missing:g.missing,late:g.late,costN:g.costN,cost:cents(g.sumCost),
    damageN:g.damageN,damage:cents(g.sumDamage),receivedN:g.receivedN,received:g.received}))
   add({kind:'trial',source:b.demo?'synthetic':'self',model:b.model,baseline,mde,planned,fixed,loss,
    allocation:m.flags.includes('allocation'),imbalance:m.flags.includes('imbalance'),arms})
  }
  return result
 }
 const studyFor=p=>FieldData.find(s=>s.id===p.study)
 const text=x=>x[english?1:0]
 function describe(input){
  const p=validate(input),{tr,number}=StudyUI
  if(p.kind==='targeting')return tr('零售投放回测 · 覆盖 ','Retail replay · Reach ')+p.settings.coverage+'%'
  const type=p.kind==='trial'?tr('干预实验','Trial'):tr('导入实验','Imported study')
  const name=p.source==='published'?text(studyFor(p).name)+' · '+tr('公开实验','Published study'):
   type+' · '+(p.source==='synthetic'?tr('模拟数据','Synthetic'):tr('自报汇总','Self-reported'))
  const arms=p.kind==='trial'?p.arms:p.design.arms
  return name+' · n = '+number(arms.reduce((s,a)=>s+a.n,0))
 }
 function report(input){
  const p=validate(input),{tr,number,rate,points,domains}=StudyUI
  const yes=v=>v?tr('是','Yes'):tr('否','No')
  const cash=x=>number(x,2)
  const summary=[[tr('来源','Source'),describe(p)]],tables=[]
  const spans=c=>(c.ci||c.bounds)?.map(points).join(' – ')||'—'
  let note
  if(p.kind==='targeting'){
   const s=p.settings,r=TargetingCore.evaluate(TargetingData,s)
   const offers={learned:tr('训练集选择','Learned'),B:tr('男装','Menswear'),C:tr('女装','Womenswear')}
   summary.push([tr('覆盖比例','Reach'),s.coverage+'%'],[tr('邮件','Offer'),offers[s.offer]],
    [tr('毛利率','Margin'),s.margin+'%'],[tr('单封费用 USD','USD per email'),s.cost],
    [tr('固定费用 USD','Fixed USD'),s.fixed],[tr('名额','Slots'),number(r.slots)],
    [tr('总投入 USD','Spend USD'),cash(r.spend)],[tr('盈利口径','Basis'),tr('相对不发邮件','Versus no email')])
   const strategies=tr(['增量优先','购买倾向优先','随机选择'],['Uplift','Propensity','Random'])
   tables.push([tr('策略|新增购买人数|增量销售额 USD|情景净收益 USD','Policy|Additional buyers|Sales lift USD|Modeled net USD'),
    r.policies.map((g,i)=>[strategies[i],number(g.buyers.value,2),cash(g.sales.value),cash(g.net.value)])])
   note=tr('历史回测。毛利率和成本是假设，不能据此认定已实现收益。','Historical replay. Costs and margin are assumptions. Realized returns remain unknown.')
  }else if(p.kind==='field'){
   const d=p.design,r=FieldCore.evaluate(d),study=studyFor(p)
   const direction={higher:tr('越高越好','Higher is better'),lower:tr('越低越好','Lower is better'),money:tr('仅金额','Amounts only')}
   summary.push([tr('指标方向','Direction'),direction[d.direction]],[tr('对照组','Control'),d.control],
    [tr('声明随机','Reported randomization'),yes(d.randomized)],[tr('币种','Currency'),d.currency||'—'])
   tables.push([tr('原始组别|入组|事件|未知|计划权重','Original arm|Units|Events|Missing|Weight'),d.arms.map(a=>
    [a.id+(study?' · '+text(study.labels[a.id]):''),a.n,a.events,a.missing,a.weight])])
   if(d.currency)tables.push([study?.receipts?tr('组别|回款|营业成本|干预费|损失|固定投入','Arm|Collections|COGS|Expense|Loss|Fixed'):tr('组别|收入|营业成本|干预费|损失|固定投入','Arm|Revenue|COGS|Expense|Loss|Fixed'),
    d.arms.map(a=>[a.id,...fields.map(k=>a[k])])])
   tables.push([tr('相对对照|改善幅度|区间或缺失界限|估计净收益','Vs control|Improvement|Interval or bounds|Est. net'),
    r.comparisons.map(c=>[c.id,points(c.delta),study?.clustered?'—':spans(c),cash(c.net)])])
   note=(study?text(study.note)+' ':tr('组名按导入顺序匿名编号。','Arm labels follow import order. '))+
    tr('保留各原始组。结果缺失时显示极端界限。金额或结果不全时不计净收益。','Original arms retained. Incomplete outcomes yield extreme bounds. Net requires complete outcomes and financials.')
  }else{
   const [a,b]=p.arms,n=a.n+b.n
   const r=FieldCore.evaluate({control:'A',randomized:false,direction:'lower',arms:p.arms.map((g,i)=>
    ({id:code(i),n:g.n,events:g.late,missing:g.missing,weight:1}))}).comparisons[0]
   const costs=a.costN+b.costN===n
   const extra=costs?b.cost/b.n-a.cost/a.n:null
   const projected=x=>r.delta===null||!costs||x===null?null:(x-extra)*n-p.fixed
   summary.push([tr('模型','Model'),domains[p.model]],[tr('基准','Baseline'),p.baseline],[tr('最小检测降幅','Absolute MDE'),p.mde],
    [tr('计划样本量','Planned n'),p.planned],[tr('固定投入 ¥','Fixed ¥'),p.fixed],[tr('假设损失 ¥','Assumed loss ¥'),p.loss],
    [tr('分配异常','Allocation alert'),yes(p.allocation)],[tr('风险失衡','Risk imbalance'),yes(p.imbalance)],
    [tr('逾期率降幅','Late rate reduction'),points(r.delta)],[r.ci?tr('95% 区间','95% CI'):tr('缺失界限','Bounds'),spans(r)],
    [tr('假设损失下推广净收益 ¥','Projected net, assumed ¥'),cash(projected(r.delta*p.loss))],
    [tr('回填损失下推广净收益 ¥','Projected net, logged ¥'),cash(projected(a.damageN+b.damageN===n?a.damage/a.n-b.damage/b.n:null))])
   tables.push([tr('组别|入组|逾期|未知|执行记录|接受干预|成本记录|成本 ¥|损失记录|损失 ¥','Arm|Units|Late|Missing|Exposure logs|Received|Cost logs|Cost ¥|Loss logs|Loss ¥'),
    p.arms.map((g,i)=>[code(i),g.n,g.late,g.missing,g.receivedN,g.received,g.costN,g.cost,g.damageN,g.damage])])
   note=tr('仅按汇总估计全部使用 B 相对 A 的结果。团队端无法核验原始分组和明细。','Aggregate projection of all B versus all A. Original assignments and unit records are unavailable for verification.')
  }
  return {summary,tables,note}
 }
 const safe=rows=>rows.map(row=>row.map(v=>esc(v??'—')))
 function inspect(p){
  const {summary,tables,note}=report(p)
  return table(StudyUI.tr('项目|汇总值','Measure|Summary'),safe(summary))+
   tables.map(([header,rows])=>table(header,safe(rows))).join('')+'<p>'+esc(note)+'</p>'
 }
 function flatten(p){
  const {summary,tables}=report(p),raw=new Map(summary)
  for(const [header,rows] of tables){
   const names=header.split('|')
   for(const row of rows)for(let i=1;i<row.length;i++)raw.set(row[0]+' · '+names[i],row[i])
  }
  return raw
 }
 function diff(before,after){
  const a=flatten(before),b=flatten(after),{tr}=StudyUI
  const changes=[...new Set([...a.keys(),...b.keys()])].filter(k=>a.get(k)!==b.get(k)).map(k=>[k,a.get(k),b.get(k)])
  if(!changes.length)return '<p>'+tr('汇总与参数相同。','No change in parameters or summaries.')+'</p>'
  return table(tr('变更项目|之前|之后','Change|Before|After'),safe(changes))
 }
 return {validate,candidates,describe,inspect,diff}
})()
if(typeof module!=='undefined'){
 var teamAssetImports={FieldCore:require('./field-core.js'),FieldData:require('./field-data.js'),TargetingCore:require('./targeting-core.js')}
 module.exports=TeamAssets
}
