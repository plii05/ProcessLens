// In-memory routing comparison. Never load expected labels or workspace data.
const RouteTrial=(()=>{
 let mode='support',batch=[],busy=false,stop=false,note=''
 function parse(input){
  const lines=input.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  if(!lines.length||lines.length>100||lines.some(x=>x.length>3500))throw Error('请提供 1–100 行非空文本，每行最多 3500 个字符。')
  return lines.map((text,i)=>({i:i+1,text}))
 }
 function open(){
  if(batch.length)return view()
  popup('材料分派对照','<p>仅粘贴有权使用的脱敏公开文本，每行一条。不含标签、订单号或个人信息。最多 100 条。</p><label>分派方式<select id="routeMode"><option value="support">多语言售后</option><option value="document">原材料核验（对照）</option></select></label><textarea aria-label="脱敏文本" id="routeText" maxlength="350100"></textarea><div id="routeError" role="alert"></div>'+btn('核对发送内容','RouteTrial.preview()'))
 }
 function preview(){
  if(busy||batch.length)return
  mode=$('#routeMode').value
  try{batch=parse($('#routeText').value)}catch(e){$('#routeError').textContent=e.message;return}
  note='';view()
 }
 function view(){
  popup(mode==='support'?'多语言售后':'原材料核验','<p>每条仅发送下方原文至 OpenAI，按用量计费。仅提供建议，复核标记表示需要额外检查。不会应用分派。结果仅在当前页面内存中保留。</p><details><summary>查看原文</summary><pre>'+esc(batch.map(x=>x.text).join('\n'))+'</pre></details><div id="routeTrial"></div>')
  draw()
 }
 function draw(){
  const el=$('#routeTrial')
  if(!el)return
  const done=batch.filter(r=>r.status)
  el.innerHTML='<p role="status">'+done.length+' / '+batch.length+' · '+esc(note)+' · '+done.reduce((s,x)=>s+x.tokens,0)+' tokens</p>'+
   (busy?btn('暂停新请求','RouteTrial.pause()'):(done.length<batch.length?btn('确认发送剩余 '+(batch.length-done.length)+' 条','RouteTrial.run()','primary'):'')+
   (done.length?btn('导出分派结果','RouteTrial.exportData()'):'')+btn('清空本轮','RouteTrial.clear()'))+
   table('序号|规则|纯模型|协同建议|协办|复核|状态|理由',done.map(r=>[r.i,...[r.local,r.raw,r.final,r.secondary,r.review,r.status,r.reason].map(x=>esc(x||'—'))]))
 }
 async function run(){
  if(busy||!batch.length)return
  busy=true;stop=false;note='正在评测';draw()
  let index=0
  async function lane(){
   while(!stop&&index<batch.length){
    const r=batch[index++]
    if(r.status)continue
    const row={task:mode,input:{text:r.text}},base=mode==='support'?Grounding.support(r.text):PL100.local(row)
    r.mode=mode
    r.local=base.team;r.tokens=0
    const ticket=typeof ImpactUsage!=='undefined'?ImpactUsage.begin('routing'):null
    try{
     const reply=await fetch('/api/assist',{method:'POST',redirect:'error',signal:AbortSignal.timeout(75000),
      headers:{'Content-Type':'application/json','X-ProcessLens':'1','X-ProcessLens-Eval':'routing'},body:JSON.stringify(row)})
     const data=await reply.json()
     if(ticket)ImpactUsage.finish(ticket,reply.ok&&!!data?.result,data)
     r.tokens=data.tokens||0;r.raw=data.prediction?.team
     const out=reply.ok?(mode==='support'?data.result:PL100.hybrid(row,data,base)):null
     r.secondary=out?.secondary;r.reason=mode==='support'?out?.summary:''
     r.final=out?.team;r.review=out&&!out.risk?'否':'是'
     r.status=out?'OK':data.code||'HTTP_'+reply.status
     if(!data.prediction)stop=true
    }catch{if(ticket)ImpactUsage.finish(ticket,false,null);r.status='NETWORK';stop=true}
    draw()
   }
  }
  try{await Promise.all([lane(),lane(),lane()])}finally{busy=false;note=batch.every(x=>x.status)?'已完成':'已暂停';draw()}
 }
 return {open,preview,parse,run,pause(){stop=true},clear(){if(!busy){batch=[];open()}},
  exportData(){save('routing.json',JSON.stringify(batch.filter(x=>x.status).map(({text,reason,...x})=>x),null,2))}}
})()
