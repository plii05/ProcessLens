// External trials keep their original assignments. Only aggregate data can
// cross the preview boundary or be included in a workspace snapshot.
const FieldDesk=(()=>{
 const {tr,number,rate,note,original}=StudyUI
 const amounts=['revenue','cogs','cost','loss','fixed']
 const sum=(a,k)=>a.some(g=>g[k]==null)?null:a.reduce((s,g)=>s+g[k],0)
 const poolId='all-treated'
 let index=0,split=false,tab=0,local=null,editing=false,pending=null,error='',generation=0
 let scenario=null
 const isLocal=()=>index===-1&&!!local
 function leave(){scenario=null;generation++;editing=false;pending=null;error=''}
 function snapshot(){return {index,split,tab,local}}
 function restore(state){
  leave();local=null
  if(state?.local){
   try{
    const {arms,direction,currency,control,randomized,mode}=state.local
    if(!['rows','summary'].includes(mode)||typeof currency!=='string'||!/^([A-Z]{3})?$/.test(currency))throw Error()
    const r=FieldCore.evaluate({arms,direction,control,randomized})
    local={arms:r.arms.map(({rate,...g})=>g),control,direction,randomized,currency,mode}
   }catch{local=null}
  }
  index=state?.index===-1&&local?-1:Number.isInteger(state?.index)&&FieldData[state.index]?state.index:0
  split=!!state?.split;tab=state?.tab===1?1:0
 }
 function route(hash){
  if(hash==='#field-import')return start()
  const i=FieldData.findIndex(o=>hash==='#field-'+o.id)
  open(i<0?0:i)
 }
 function open(i){
  if(!FieldData[i]&&!(i===-1&&local))return
  leave();index=i;split=false;tab=0
  if(page!==24)go(24);else render()
 }
 function clear(){
  if(!local||!confirmUI(tr('移除本工作区的外部实验汇总？已保存的快照仍保留原数据。','Remove the imported summary from this workspace? Existing snapshots keep their data.')))return
  local=null;open(0);persist()
 }
 const current=()=>isLocal()?null:FieldData[index]
 // Slider overrides are local scenarios. Do not put them in the published arms.
 function stores(){
  const s=current()
  if(s?.id!=='stores')return null
  const p=s.inputs
  const {extraSales,sharePercent}=scenario||p
  const volume=s.design.arms[1].n*p.months
  const expenses=p.bonus+p.supervisors+p.managers+p.setup
  const breakEven=expenses*100/(sharePercent*volume)
  const net=extraSales*volume*sharePercent/100-expenses
  const range=[-1,1].map(sign=>Math.expm1(p.logEffect+sign*1.96*p.clusterSE)*p.monthlyBase*volume*p.sharePercent/100-expenses)
  return {type:'scenario',extraSales,sharePercent,volume,expenses,net,roi:net/expenses,
   breakEven,breakEvenLift:breakEven/p.monthlyBase,publishedSensitivity95:range}
 }
 function adjust(form){
  if(current()?.id!=='stores'||tab!==1||editing)return
  const extraSales=+form.elements.sales.value,sharePercent=+form.elements.share.value
  if(!Number.isInteger(extraSales)||extraSales<0||extraSales>1800||!Number.isInteger(sharePercent)||sharePercent<5||sharePercent>90)return
  scenario={extraSales,sharePercent}
  $('#fieldSales').textContent='€'+number(extraSales)
  $('#fieldShare').textContent=sharePercent+'%'
  $('#fieldEstimate').innerHTML=FieldView.storeResult(stores())
 }
 function resetStores(){scenario=null;render()}
 function analysis(){
  const study=current(),design=study?study.design:local
  if(study?.evidenceOnly)return {design,all:null,shown:null,pooled:false}
  const all=FieldCore.evaluate(design)
  // Assignment by solicitor invalidates independent-door intervals.
  if(study?.clustered)for(const c of all.comparisons){c.ci=null;c.level=null;c.verdict='descriptive'}
  if(!study?.pool||split)return {design,all,shown:all,pooled:false}
  const parts=all.arms.filter(g=>study.pool.includes(g.id))
  const pooled={id:poolId}
  for(const k of ['n','weight','events','missing'])pooled[k]=sum(parts,k)
  for(const k of amounts)pooled[k]=parts.some(g=>g[k]==null)?null:parts.reduce((s,g)=>s+Math.round(100*g[k]),0)/100
  const shown=FieldCore.evaluate({...design,arms:[all.arms.find(g=>g.id===all.control),pooled]})
  // A pooled split cannot detect allocation errors between two treatments.
  if(all.srm.status!=='ok'&&['positive','negative','uncertain'].includes(shown.comparisons[0].verdict))
   shown.comparisons[0].verdict='descriptive'
  return {design,all,shown,pooled:true}
 }
 function show(i){tab=i;render()}
 function compare(i){split=!!i;render()}
 function start(){leave();editing=true;go(24)}
 function cancel(){leave();render()}
 function template(mode){save('processlens-'+mode+'-synthetic.csv','\ufeff'+FieldImport.example(mode))}
 function preview(text){
  pending=null;error=''
  try{
   const p=FieldImport.parse(text,english)
   FieldCore.evaluate(p)
   pending=p
  }catch(e){error=e.message}
  render()
 }
 function sample(){generation++;preview(FieldImport.example('summary'))}
 function paste(){generation++;preview($('#fieldPaste').value)}
 async function read(input){
  const f=input.files?.[0]
  if(!f||!editing)return
  input.value=''
  const v=++generation
  pending=null;error='';render()
  try{
   if(f.size>20000000)throw Error()
   const text=await f.text()
   if(v===generation&&page===24&&editing)preview(text)
  }catch{
   if(v!==generation||page!==24||!editing)return
   error=tr('无法读取，请选择 20 MB 以内的 UTF-8 CSV。','Could not read file. Use a UTF-8 CSV up to 20 MB.')
   render()
  }
 }
 function apply(form){
  if(!editing||!pending||page!==24)return
  try{
   const {elements:x}=form
   const arms=pending.arms.map((a,i)=>{
    const w=x['weight'+i].value.trim()
    if(w&&!/^(?:\d+|\d*\.\d+)$/.test(w))throw Error(tr('权重请用十进制正数。','Use positive decimal weights.'))
    return {...a,weight:w?Number(w):null}
   })
   const design={...pending,control:arms[+x.reference.value].id,arms,
    direction:x.metric.value,randomized:x.randomized.checked}
   FieldCore.evaluate(design)
   if(local&&!confirmUI(tr('将替换本工作区上一份导入汇总。继续吗？','Replace this workspace’s previous import?')))return
   local=design;open(-1);persist()
  }catch(e){$('#fieldError').textContent=e.message}
 }
 function isExample(p){
  // Also identify a downloaded template when imported from disk.
  const ex=FieldImport.parse(FieldImport.example('summary'))
  return p.arms.length===3&&p.arms.every(g=>ex.arms.some(b=>b.id===g.id&&
   ['n','events',...amounts].every(k=>g[k]===b[k])))
 }
 function info(){
  return '<div class="fieldInfo">'+
   '<p>'+tr('明细表每笔一行。id 必须唯一，arm 为原始组名，outcome 填 1 或 0，未知留空。','One record per row with a unique id, original arm and outcome of 1, 0 or blank for unknown.')+'</p>'+
   '<p>'+tr('汇总表每组一行。arm 为组名，n 为入组总数，events 为已知事件数，missing 为未知结果数。','One summary per arm. n includes everyone, events counts known events and missing counts unknown outcomes.')+'</p>'+
   '<p>'+tr('control=1 指定对照组，默认首组。weight 填原方案的相对权重。randomized=1 声明确实随机分组。','control=1 selects the reference, defaulting to the first arm. Supply planned weight and use randomized=1 only for randomized trials.')+'</p>'+
   '<p>'+tr('direction 可填 higher（事件越多越好）、lower（越少越好）或 money（仅金额，结果列留空，汇总 missing 填 0）。','direction accepts higher, lower or money. For money leave outcome or events empty and set summary missing to 0.')+'</p>'+
   '<p>'+tr('金额按同一三字母币种 currency 填写。revenue 为收入，cogs 为营业成本，cost 为另计干预费，loss 为额外损失。各项不能重复计费。','Use a single three-letter currency. Enter revenue, cogs, extra intervention cost and additional loss separately. Never double count.')+'</p>'+
   '<p>'+tr('明细填单笔金额，汇总填组内合计。fixed 为每组一次性投入，可只填一行或重复同一值。未知金额留空，确认无费用填 0。','Use unit amounts on rows and totals in summaries. Enter fixed once per arm or repeat an identical value. Leave unknowns blank and enter 0 for confirmed zero.')+'</p></div>'
 }
 function help(){popup(tr('真实实验使用说明','Field experiment guide'),info())}
 function importer(){
  const top='<div class="row"><h1>'+tr('导入已有实验','Import an existing experiment')+'</h1>'+btn(tr('返回实验','Back to experiments'),'FieldDesk.cancel()','secondary')+'</div>'+
   '<p>'+tr('沿用最初分组。仅在浏览器内解析，确认后只保存组名及统计汇总。请勿在组名中填写个人信息。','Preserves original assignments. Parsed in your browser. Only arm labels and aggregates are saved on confirmation. Keep labels anonymous.')+'</p>'
  const input='<section><div class="row"><h2>'+tr('选择 CSV 文件','Select a CSV')+'</h2><div class="row">'+
   btn(tr('明细模板','Row template'),"FieldDesk.template('rows')",'tiny')+btn(tr('汇总模板','Summary template'),"FieldDesk.template('summary')",'tiny')+
   btn(tr('试用三组模拟数据','Try synthetic data'),'FieldDesk.sample()','tiny')+'</div></div><label>'+
   tr('支持 2 至 12 组，明细最多 15 万行。文件不超过 20 MB。','2–12 arms, up to 150,000 records and 20 MB.')+
   '<input type="file" accept=".csv,text/csv" onchange="FieldDesk.read(this)"></label>'+
   '<details><summary>'+tr('粘贴 CSV 内容','Paste CSV text')+'</summary><textarea id="fieldPaste" aria-label="CSV" placeholder="arm,n,events,missing"></textarea>'+
   btn(tr('检查并预览','Check and preview'),'FieldDesk.paste()','secondary')+'</details>'+
   '<details><summary>'+tr('字段与计算口径','Column guide')+'</summary>'+info()+'</details>'+note(esc(error),true)+'</section>'
  if(!pending)return top+input
  const p=pending
  const option=(v,t,active)=>'<option value="'+v+'" '+(active?'selected':'')+'>'+esc(t)+'</option>'
  const direction=p.direction==='money'?option('money',tr('仅金额','Money only'),true):
   option('higher',tr('事件增加为改善','Higher is better'),p.direction==='higher')+
   option('lower',tr('事件减少为改善','Lower is better'),p.direction==='lower')
  return top+input+'<form onsubmit="event.preventDefault();FieldDesk.apply(this)"><section class="fieldPreview">'+
   head(tr('核对原始分组','Review original assignment'),tag(isExample(p)?tr('模拟数据','Synthetic'):number(sum(p.arms,'n'))+' · '+(p.currency||tr('无金额','No money')),'blue'))+
   '<div class="row"><label>'+tr('对照组','Control')+'<select name="reference">'+p.arms.map((g,i)=>option(i,g.id,g.id===p.control)).join('')+
   '</select></label><label>'+tr('指标方向','Direction')+'<select name="metric">'+direction+'</select></label>'+
   '<label class="toggle"><input type="checkbox" name="randomized" '+(p.randomized?'checked':'')+'>'+tr('原实验随机分组','Randomized design')+'</label></div>'+
   table(tr('分组|样本|事件|缺失|计划权重|收入|营业成本|干预费|损失|固定投入','Arm|Units|Events|Missing|Planned weight|Revenue|COGS|Intervention|Loss|Fixed'),
    p.arms.map((g,i)=>[original(g.id),number(g.n),number(g.events),p.direction==='money'?'—':number(g.missing),
     '<input name="weight'+i+'" aria-label="'+tr('计划权重','Planned weight')+' '+(i+1)+'" inputmode="decimal" value="'+(g.weight==null?'':decimal(g.weight))+'">',
     ...amounts.map(k=>number(g[k],2))]))+
   '<p>'+tr('计划权重请按实验开始前的方案填写，例如 2、1、1。若未知请全部留空，系统会保留描述性比较。','Enter weights from the original plan, e.g. 2, 1, 1. Leave all blank for descriptive comparisons when unknown.')+'</p>'+
   '<p class="ocError" role="alert" id="fieldError"></p><button class="primary" type="submit">'+tr('确认汇总并分析','Confirm and analyze')+'</button></section></form>'
 }
 function decimal(v){return v<1e-6?v.toFixed(15).replace(/0+$/,''):String(v)}
 function summary(){
  const {design:p,all:r}=analysis()
  const study=current()
  if(study?.evidenceOnly){
   const {titles,rows}=study.evidence,lang=english?1:0
   return csvOut('field-'+study.id+'-evidence.csv',[
    [...titles[lang].split('|'),'study','source_url','scope'],
    ...rows.map(row=>[...row.map(x=>Array.isArray(x)?x[lang]:x),study.id,study.url,'published_estimates'])])
  }
  const labels=['arm','n','events','missing','control','weight','direction','randomized','currency',...amounts,...(study?['arm_label','study','source_url','basis','unit','limitation']:[])]
  csvOut('field-'+(current()?.id||'local')+'-summary.csv',[labels,...r.arms.map(g=>[
   g.id,g.n,g.events??'',g.missing,+(g.id===r.control),g.weight==null?'':decimal(g.weight),r.direction,+r.randomized,p.currency,
   ...amounts.map(k=>g[k]===null?'':g[k].toFixed(2)),...(study?[study.labels[g.id][english?1:0],study.id,study.url,
    study.basis[english?1:0],study.unit?.[english?1:0]||'',study.note[english?1:0]]:[])])])
 }
 function report(){
  if(editing)return
  const study=current(),{all,design,shown,pooled}=analysis()
  const source=study?{...study,design:undefined}:null
  save('field-'+(study?.id||'local')+'.json',JSON.stringify({version:'2.9.0',
   origin:study?'published':isExample(local)?'synthetic':'local',source,design,scenario:stores()||undefined,view:study?.evidenceOnly?'published-estimates':pooled?'pooled':'separate',
   original:all,pooled:pooled?shown:null,unit:'Rates as fractions. Positive delta favors treatment. Money in original currency.',
   method:study?.evidenceOnly?'Published effects and assigned counts only. No observed arm totals or independent reconstruction of the original regression.':
    study?.clustered?'Randomized by solicitor. Door-level differences are descriptive. No individual confidence intervals.':
    design.direction==='money'?'Original group means and contrasts. See study notes for rounding, adjusted estimates and choice of monetary measure.':
    'Newcombe interval with Bonferroni correction per control family. Original allocation check uses planned weights only. Bounds are not confidence intervals. Net is an estimate over treatment volume. No currency conversion.'},null,2))
 }
 function view(){
  if(editing)return importer()
  const study=current()
  return FieldView.render({index,local,study,tab,scenario:stores(),example:!!local&&isExample(local),...analysis()})
 }
 return {adjust,resetStores,route,open,clear,view,restore,snapshot,leave,show,compare,start,read,cancel,apply,paste,template,sample,summary,report,help,importing:()=>editing}
})()
