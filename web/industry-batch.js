// Imported rows stay in this tab and are excluded from workspace snapshots.
const IndustryBatch=(()=>{
 const tr=(zh,en)=>english?en:zh
 const schema={
  olist:['hours','items','price','freight','dest','origin'],
  scms:['country','product','vendor'],
  boston311:['subject','reason','source']
 }
 const names={olist:'Olist',scms:'SCMS',boston311:'Boston 311'}
 const columns=id=>['id','start','due',...schema[id]]
 let rows=[],offset=0,error='',domain='',generation=0
 function reset(){
  rows=[];offset=0;error='';domain='';generation++
  Industries.dropBatch?.()
 }
 // Reject incomplete quoting or silently shifted columns before scoring any row.
 function decode(text){
  const records=[]
  const malformed=tr('CSV 引号或列格式有误。','Malformed CSV quoting or columns.')
  if(typeof text!=='string'||text.length>2000000||/[\x00\uFFFD]/.test(text))throw Error(tr('请使用 UTF-8 CSV，最大 2 MB。','Use UTF-8 CSV up to 2 MB.'))
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n'
  let line=[],field='',quoted=false,ended=false
  for(let i=0;i<text.length;i++){
   const c=text[i]
   if(quoted){
    if(c!=='"')field+=c
    else if(text[i+1]==='"'){field+='"';i++}
    else{quoted=false;ended=true}
   }else if(c===','||c==='\n'){
    line.push(field.trim());field='';ended=false
    if(line.length>100)throw Error(malformed)
    if(c==='\n'){
     if(line.length>1||line[0])records.push(line)
     if(records.length>5001)throw Error(tr('每批最多 5,000 行。','Limit 5,000 records.'))
     line=[]
    }
   }else if(c==='"'&&!field&&!ended)quoted=true
   else if(c==='"'||ended)throw Error(malformed)
   else field+=c
  }
  if(quoted)throw Error(malformed)
  return records
 }
 function parse(text){
  const model=Industries.model(),fields=columns(model.id),records=decode(text)
  const headers=(records.shift()||[]).map(h=>h.toLowerCase()),seen=new Set()
  if(new Set(headers).size!==headers.length||headers.includes(''))throw Error(tr('表头重复或为空。','Duplicate or empty column names.'))
  const matches=Object.keys(schema).filter(id=>columns(id).every(k=>headers.includes(k)))
  if(matches.length>1)throw Error(tr('请勿混合多个行业的字段。','Split mixed industry schemas into separate CSV files.'))
  if(matches.length&&matches[0]!==model.id)throw Error(tr('表头匹配 '+names[matches[0]]+'，请先切换行业。','These columns match '+names[matches[0]]+'. Switch industry first.'))
  const missing=fields.filter(k=>!headers.includes(k))
  if(missing.length)throw Error(tr('缺少字段 ','Missing fields ')+missing.join(', '))
  if(!records.length)throw Error(tr('没有数据行。','No records.'))
  const ix=fields.map(k=>headers.indexOf(k))
  return records.map((line,index)=>{
   const fail=k=>{throw Error(tr('请检查数据行 ','Check record ')+(index+1)+' · '+k)}
   if(line.length!==headers.length)fail(tr('列数不符','Column count'))
   const row=Object.fromEntries(fields.map((k,i)=>[k,line[ix[i]]]))
   if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(row.id)||seen.has(row.id))fail(tr('编号为空、重复或不合规','ID format or duplicate'))
   seen.add(row.id)
   if(model.id==='olist'){
    for(const field of ['hours','items','price','freight']){
     if(!/^\d+(?:\.\d+)?$/.test(row[field])||!Number.isFinite(+row[field]))fail(field)
     row[field]=+row[field]
    }
    if(!Number.isInteger(row.items)||row.items<1)fail('items')
    for(const field of ['dest','origin'])if(!Delivery.states.includes(row[field]))fail(field)
   }else{
    for(const key of schema[model.id])if(row[key]!=='__OTHER__'&&!model.categories[key].includes(row[key]))fail(key)
   }
   let raw
   try{raw=Industries.score(row).raw}catch{fail(tr('时间、范围或类别','Dates, ranges or categories'))}
   if(!Number.isFinite(raw)||raw<0||raw>1)fail(tr('评分失败','Invalid score'))
   return {row,raw}
  }).sort((a,b)=>a.row.start<b.row.start?-1:a.row.start>b.row.start?1:0)
 }
 function queue(records=rows){
  const model=Industries.model(),{method,threshold,cap}=Industries.settings()
  let day='',used=0
  return records.map(({row,raw})=>{
   const key=row.start.slice(0,10),risk=IndustryEngine.calibrate(model,raw,method)
   if(day!==key){day=key;used=0}
   const status=risk<threshold/100?'routine':used>=cap?'overflow':'review'
   if(status==='review')used++
   return {row,raw,risk,status}
  })
 }
 function psi(records,reference){
  const counts=Array(10).fill(0),total=reference.reduce((s,n)=>s+n,0)
  for(const {raw} of records)counts[Math.min(9,Math.floor(raw*10))]++
  return counts.reduce((sum,n,i)=>{
   const p=(n+.5)/(records.length+5),q=(reference[i]+.5)/(total+5)
   return sum+(p-q)*Math.log(p/q)
  },0)
 }
 function summary(q=queue()){
  const model=Industries.model()
  if(!q.length||domain!==model.id)return null
  const counts={total:q.length,review:0,overflow:0,routine:0}
  for(const {status} of q)counts[status]++
  return {...counts,psi:psi(q,model.drift.reference)}
 }
 function redraw(){
  const el=document.querySelector('#industryBatch')
  if(el)el.outerHTML=view()
 }
 async function load(input){
  const file=input.files[0]
  if(!file)return
  const token=++generation,id=Industries.model().id
  try{
   if(file.size>2000000)throw Error(tr('文件超过 2 MB。','File over 2 MB.'))
   const text=await file.text()
   if(token!==generation||id!==Industries.model().id)return
   const parsed=parse(text)
   generation++;rows=parsed;domain=id;offset=0;error=''
   Industries.dropBatch?.()
  }catch(e){
   if(token!==generation||id!==Industries.model().id)return
   error=tr('未导入。','Import cancelled. ')+(rows.length?tr('仍显示上批结果。','Previous results retained. '):'')+e.message
  }
  redraw()
 }
 function template(){
  const id=Industries.model().id,keys=columns(id)
  csvOut(id+'-template.csv',[keys,...[0,1].map(i=>{
   const r=Industries.example(i)
   return keys.map(k=>k==='id'?'CASE-'+(i+1):r[k])
  })])
 }
 function download(){
  const {method,threshold,cap}=Industries.settings()
  if(!rows.length||domain!==Industries.model().id)return
  exportRecords(domain+'-queue.csv',queue().map(({row,raw,risk,status})=>({
   id:row.id,start:row.start,due:row.due,model:domain,method,raw_risk:raw,risk,threshold_pct:threshold,daily_cap:cap,status
  })))
 }
 function view(){
  const m=Industries.model(),{threshold,cap}=Industries.settings()
  if(domain&&domain!==m.id)reset()
  const q=queue(),n=q.length,totals=summary(q)
  const tracking=typeof RiskDesk==='undefined'?'':'<div class="decisionStrip"><div><b>'+tr('从预警到复核','From alert to review')+'</b><p>'+
   (n?tr('下方为单个文件的试算。确认跟踪时会扣除本行业当天已用名额，锁定评分和策略，为所有记录保留回填入口。','This preview covers one file. Tracking deducts prior daily allocations in this industry, freezes scores and keeps all cases for follow-up.'):
    tr('先选择本行业 CSV，或用模拟批次体验复核和回填。','Choose an industry CSV or try a simulated batch.'))+'</p></div>'+
    (n?btn(tr('创建复核批次','Create review batch'),'RiskDesk.request()','primary'):btn(tr('体验模拟批次','Try demo batch'),'RiskDesk.example()','secondary'))+'</div>'
  const labels=tr({review:'优先复核',overflow:'名额已满',routine:'常规跟踪'},{review:'Review',overflow:'Over cap',routine:'Routine'})
  const date='YYYY-MM-DD',stamp=date+'THH:mm:ss'
  return '<section id="industryBatch">'+head(tr('批量预测','Batch scoring'),'<div class="row">'+btn(tr('下载模板','Template'),'IndustryBatch.template()','tiny')+
   '<label class="shipUpload">'+tr('选择 CSV','Choose CSV')+'<input type="file" accept=".csv" onchange="IndustryBatch.load(this)"></label></div>')+
   '<p>'+tr('仅本机处理。使用匿名编号，最多 5,000 行、2 MB。按当地开始时间先后分配，阈值 ','Local only. Use anonymous IDs, up to 5,000 rows and 2 MB. In local start order, threshold ')+threshold+'% · '+tr('每日名额 ','daily cap ')+cap+'</p>'+
   '<details><summary>'+tr('查看字段与允许值','Columns and accepted values')+'</summary><p>'+columns(m.id).join(', ')+'</p>'+
   '<p>'+tr('请使用 UTF-8。id 必须唯一，限 1–80 个英文字母、数字、下划线、点或短横线，不能以点或短横线开头。导出时保留原编号。','Use UTF-8. Each ID must be unique with 1–80 letters (A–Z, a–z), digits, underscores, dots or hyphens. No leading dot or hyphen. IDs are preserved on export.')+'</p>'+
   '<p>start · '+(m.id==='scms'?date:stamp)+'　due · '+(m.id==='boston311'?stamp:date)+'</p>'+
   (m.id==='olist'?'<p>'+tr('交运前小时数、商品行数、商品总价和运费（BRL）、收货州与发货州。','Hours before dispatch, item count, price and freight (BRL), destination and seller state.')+'</p><p>'+Delivery.states.join(' · ')+'</p>':
    '<p>'+tr('按原文大小写填写，列表外的类别请明确填 __OTHER__。','Use exact case. Enter __OTHER__ for unlisted categories.')+'</p>'+
    Object.entries(m.categories).map(([k,v])=>'<p><b>'+esc(k)+'</b>　'+esc(v.join(' · '))+'</p>').join(''))+'</details>'+
   (error?'<p role="alert">'+esc(error)+'</p>':'')+tracking+
   (n?'<div class="reviewStats">'+[[tr('总数','Records'),n],[labels.review,totals.review],[labels.overflow,totals.overflow],[labels.routine,totals.routine]].map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
    '<p>PSI '+totals.psi.toFixed(3)+' · n = '+n+' · '+tr('原始风险与参考分布对比，10 个等宽区间。','Raw scores vs reference, 10 equal bins. ')+(n<100?tr('样本不足 100 条，漂移值仅供参考。','Small sample under 100. Interpret with caution.'):'')+'</p>'+
    '<div class="row"><div>'+btn(tr('导出全部','Export all'),'IndustryBatch.download()')+btn(tr('清空批次','Clear batch'),'IndustryBatch.clear()')+'</div><div>'+
    (offset?btn(tr('上一页','Previous'),'IndustryBatch.move(-20)'):'')+(offset+1)+'–'+Math.min(offset+20,n)+' / '+n+
    (offset+20<n?btn(tr('下一页','Next'),'IndustryBatch.move(20)'):'')+'</div></div>'+
    table(tr('匿名编号|开始时间|原始分数|所选风险|建议|解释','ID|Start|Raw|Selected risk|Action|Explanation'),q.slice(offset,offset+20).map(({row,raw,risk,status},i)=>
     [esc(row.id),esc(row.start.replace('T',' ')),(100*raw).toFixed(2)+'%',(100*risk).toFixed(2)+'%',labels[status],btn('SHAP','IndustryBatch.inspect('+(offset+i)+')','tiny')])):'')+'</section>'
 }
 return {view,load,template,download,reset,parse,queue,psi,summary,revision:()=>generation,clear(){reset();redraw()},
  status(id){return domain===Industries.model().id?queue().find(r=>r.row.id===id)?.status:null},
  move(n){if(offset+n>=0&&offset+n<rows.length)offset+=n;redraw()},
  inspect(i){if(rows[i]&&domain===Industries.model().id)Industries.inspect({...rows[i].row})}}
})()
