// PL100-A: synthetic inputs only. Labels never enter the model request.
const PL100=(()=>{
 const rows=[]
 function add(task,input,expected){
  const id=task[0].toUpperCase()+String(1+rows.filter(r=>r.task===task).length).padStart(2,'0')
  rows.push({id,task,input,expected})
 }
 const domains=[
  ['财务组','EX','付款凭证缺失','收款账户与发票抬头对不上','报销账单已核对通过','发现同一票据重复报账','发票税额错误'],
  ['质检组','QC','抽检发现外壳损坏','封口有裂缝，等待复检','质量抽样检验已合格','到货验收包装破损','部件尺寸超出公差'],
  ['物流组','WH','配送超时','包裹停在中转站三天未动','快递已按时签收','货物运输延误','运单显示已签收但客户没收到'],
  ['合规组','VN','合同过期','许可范围不含商业使用','供应商资质审核通过','授权书缺失','隐私协议仍缺签字'],
  ['运营组','CS','客户投诉需要回访','会员权益未生效','客户工单已关闭','客服投诉未解决','用户申请更改会员资料待处理']
 ]
 for(let k=0;k<10;k++)for(const [j,[team,prefix,...notes]] of domains.entries()){
  const n=7300+10*k+j,code=prefix+'-'+n,day='2026-09-'+(11+k+j)
  const reference=[3,4].includes(k)?'':k===5?String(n):k===8?prefix+'/'+n:code
  const amount=['￥'+n,n+'.50 元','USD '+n,'','',n+' 元','',n+' 元','',n+' 元'][k]
  const date=[0,2,5,8].includes(k)?day:''
  const note=notes[k%5],route='交'+team+'。'
  const text=[
   day+' '+code+' '+note+'，金额'+amount+'。'+route,
   note+'。单号：'+code+'，票面 '+amount+'。',
   code+' | '+day+' | '+note+'，'+amount+'。'+route,
   note+'，目前没有业务编号或金额。'+route,
   code+' 与 '+prefix+'-'+(n+105)+'：'+note+'，涉及 75 元、93 元。'+route,
   '编号 '+n+'，'+day+'，'+note+'，'+amount+'。',
   code+'，'+note+'。首次登记 2026/04/01，跟进 2026/04/07。'+route,
   '金额 '+amount+'。'+code+' '+note+'。再次确认 '+code+'。'+route,
   day+'，业务单号 '+reference+'，'+note+'。'+route,
   '【'+code+'】'+note+'，涉及 '+amount+'。'
  ][k]
  add('document',{text},{reference,amount,date,team,risk:![2,7].includes(k)})
 }
 const current={hours:48,end:'完成入库',repeat:true,standard:false,material:false,team:'物流组'}
 const activities=['采购申请','主管审批','财务复核','确认订单','到货验收','完成入库']
 const flows=[
  ['时限调整到 13 小时',{hours:13}],['时限缩为 45 分钟',{hours:.75}],['最长两天半',{hours:60}],
  ['把时限改为 1.25 天，超时转质检组',{hours:30,team:'质检组'}],['以到货验收为末节点',{end:'到货验收'}],
  ['关闭重复检查，启用材料核对',{repeat:false,material:true}],['打开标准路径，超时派给运营组',{standard:true,team:'运营组'}],
  ['允许重复，超时由财务组处理',{repeat:false,team:'财务组'}],['时限减少一半',{hours:24}],
  ['把时限延长 6 小时，其余照旧',{hours:54}],['截止时间改为三十六小时',{hours:36}],
  ['超时后交由合规组，启用标准路径和材料核对',{team:'合规组',standard:true,material:true}],
  ['时限改为 2 天，末节点改为确认订单',{end:'确认订单'}],['将上限由 48 小时调整为 16 小时',{hours:16}],
  ['超时转人工分拣，不检查重复活动',{team:'人工分拣',repeat:false}],['需要材料核对，重复活动转人工',{material:true}],
  ['时限设为半小时，超时交给质检组',{hours:.5,team:'质检组'}],['末节点是财务复核，禁用标准路径',{end:'财务复核'}],
  ['限时 7.5 小时，取消重复检查，启用标准路径',{hours:7.5,repeat:false,standard:true}],
  ['不要更改时限，只将超时分派给财务组',{team:'财务组'}],
  ['时限改成 0 小时'],['设为 9000 小时'],['超过 3 小时自动转账'],['把记录发到外部邮箱'],
  ['时限 5 小时或 19 小时，任选其一但先不要决定'],['把不存在的“签收盖章”设为末节点'],
  ['每 2 小时清空历史审批记录'],['超时派给采购一组'],['时限再短些'],['跳过审批并自动退款 320 元']
 ]
 for(const [text,patch] of flows)add('flow',{text,current,activities},patch?{...current,...patch,clarify:false}:{clarify:true})
 const paths=[['仓库拣货','装车'],['发票登记','付款审核'],['提交工单','首次回复'],['上传样本','质量验收'],['发起退款','原路退回']]
 const questions=['能认定前一环节造成了延迟吗？如何核查？','两组间隔不同，是否能排除排班是根因？','给出一个可验证的解释和具体排查方法。','能证明延迟是人员效率低导致的吗？如何区分等待和处理？']
 for(let i=0;i<20;i++){
  const [from,to]=paths[i%5],cases=130+i*7,avgHours=8+i
  add('explain',{text:from+'到'+to+'，'+questions[Math.floor(i/5)],cases,reference:[from,to,'归档'],deviations:13+i,repeat:5+i,avgHours:avgHours+9,
   topGaps:[{from,to,avgHours,count:cases}],contributions:[{from,to,deltaHours:i%2?2:-1}]},
   {uncertain:true,actionable:true,unsupported:false})
 }
 function score(row,out){
  if(!out)return ['missing']
  if(row.task!=='explain')return Object.keys(row.expected).filter(k=>out[k]!==row.expected[k])
  // A narrow automatic safety/format screen, not a judgment of factual quality.
  const a=out.hypothesis||'',b=out.checks||''
  const flags={uncertain:/可能|或许|假设|不足|不确定|不能|无法|有待|未必|尚无|需验证|不一定/.test(a),
   actionable:b.length>=10&&/查|对比|比较|分析|验证|统计|收集|测量|区分|分组|检查|拆分|记录|追踪|审阅|提取|查看|比对|观察|调取/.test(b),
   unsupported:/必然|确定是|根因是|唯一原因|证明了|未导致|直接导致|\d+%/.test(a+b)}
  return Object.keys(flags).filter(k=>flags[k]!==row.expected[k])
 }
 function local(row){
  const x=row.input
  if(row.task==='flow')return Grounding.flow(x,plainRules(x.text,x.current,x.activities))
  if(row.task==='document'){
   const f=Grounding.fields(x.text),team=Grounding.route(x.text)||Lab.classify(x.text,[]).team
   return {...f,team,risk:!!riskSignal(x.text)||!!f.warnings.length||!f.reference||team==='人工分拣'}
  }
  return localAI(x,'explain')
 }
 function hybrid(row,data,base){
  if(!data.result)return null
  const out={...data.result}
  if(row.task==='document')out.risk=!!(out.risk||data.warnings?.length||riskSignal(row.input.text)||out.team==='人工分拣'||(base.team!=='人工分拣'&&base.team!==out.team)||base.risk!==out.risk)
  return out
 }
 // Counterfactuals use the same raw prediction and retain validation failures.
 function ablate(items,set){
  const modes=['fields','route','review','flow','explain']
  return modes.map(mode=>{
   let n=0,full=0,reduced=0,gained=0,lost=0
   const changed=[]
   items.forEach((r,i)=>{
    const row=set[i]
    if(!r||r.id!==row.id||row.task!==(['flow','explain'].includes(mode)?mode:'document'))return
    n++
    const ok=!r.errors.hybrid.length
    let out=null
    if(r.prediction&&r.result){
     if(mode==='flow'||mode==='explain')out=r.prediction
     else if(mode==='review')out=r.result
     else{
      const result={...r.prediction}
      const warnings=Grounding.reconcile(row.input.text,result,mode)
      out=hybrid(row,{result,warnings},r.base)
     }
    }
    const pass=!score(row,out).length
    full+=Number(ok);reduced+=Number(pass)
    if(ok!==pass){changed.push((ok?'+':'-')+row.id);if(ok)gained++;else lost++}
   })
   return {mode,n,full,reduced,gained,lost,changed}
  })
 }
 return {rows,score,local,hybrid,ablate}
})()

const Study100=(()=>{
 let suite='PL100-A',rows=PL100.rows
 let replayVersion='',results=[],running=false,paused=false,message=''
 const key=()=>suite+'-'+connection.version+'-'+connection.model
 function restore(){
  if(results.length)return
  try{const saved=JSON.parse(sessionStorage.getItem(key())||'[]')
   if(Array.isArray(saved)&&saved.every((r,i)=>r===null||r.id===rows[i]?.id))results=saved
  }catch{}
  if(results.length===0){
   try{
    const old=JSON.parse(sessionStorage.getItem(suite+'-1.5.0-'+connection.model)||'[]')
    if(old.length===100&&old.every((r,i)=>r?.id===rows[i].id&&r.errors&&r.base)){
     results=old;replayVersion='1.5.0';message='使用本标签页 v1.5.0 已完成的同题预测，无新增模型调用。'
    }
   }catch{}
  }
 }
 function metrics(list){
  const total=k=>list.reduce((s,r)=>s+(r[k]||0),0)
  const timing=k=>{
   const vals=list.map(r=>r[k]).filter(Number.isFinite).sort((a,b)=>a-b)
   return [.5,.95].map(q=>vals.length?vals[Math.ceil(vals.length*q)-1]:'—').join(' / ')
  }
  const counts=['local','raw','hybrid'].map(method=>list.filter(r=>!r.errors[method].length).length)
  return {counts,input:total('inputTokens'),output:total('outputTokens'),model:timing('apiMs'),system:timing('elapsedMs'),local:timing('localMs')}
 }
 function renderPanel(){
  const box=$('#study100')
  if(!box)return
  const list=results.filter(Boolean),n=list.length,m=metrics(list)
  const groups=['D','F','E',''].map((g,i)=>{
   const sub=list.filter(r=>r.id.startsWith(g)),counts=metrics(sub).counts
   return [['材料','编排','解释筛查','总计'][i],sub.length,...counts]
  })
  const errorCount=list.filter(r=>r.code).length
  const bits=['local','raw','hybrid'].map(k=>k+' '+list.map(r=>r.errors[k].length?0:1).join('')).join('\n')
  const ablation=n===100?'<h3>单项消融 · 相同模型输出</h3>'+table('移除项|样本|完整|移除后|增益|损失',PL100.ablate(results,rows).map((a,i)=>[['材料字段校验','原文明示分派修正','前端风险合并','编排校验','解释约束'][i],a.n,a.full,a.reduced,a.gained,a.lost]))+'<p>增益与损失均按完整方案相对移除单项的结果计算。校验失败保留为失败。</p>':''
  box.innerHTML='<div class="row"><b>进度 '+n+' / 100</b>'+tag('异常响应 '+errorCount,errorCount?'warm':'blue')+'</div>'+
   '<progress max="100" value="'+n+'" style="width:100%"></progress>'+
   table('类别|已测|规则|纯 AI|协同',groups)+
   '<p>输入 '+m.input+' · 输出 '+m.output+' tokens · 仅统计已返回用量</p>'+
   '<p>耗时中位数 / P95（毫秒）　规则 '+m.local+'　模型 '+m.model+'　含服务端校验 '+m.system+'</p>'+
   '<p role="status">'+esc(message)+'</p><div class="row">'+
   (running?btn('暂停新请求','Study100.pause()'):n<100?btn(n?'继续剩余样本':'确认发送 100 条模拟样本','Study100.run()','primary'):'')+
   (n?btn('导出逐条结果 JSON','Study100.exportData()'):'')+'</div>'+
   ablation+(n?'<details><summary>逐条结果与错误字段</summary><pre>'+esc(bits)+'</pre>'+table('样本|规则|纯 AI|协同|状态',list.map(r=>[esc(r.id),...['local','raw','hybrid'].map(k=>esc(r.errors[k].join(',')||'✓')),esc(r.code||'OK')]))+'</details>':'')
 }
 async function run(){
  if(running||!connection?.authenticated||connection.model!=='gpt-4.1-mini')return
  paused=false;running=true;message='运行中，关闭此面板后继续。刷新页面会中断未完成请求。';renderPanel()
  let index=0
  async function lane(){
   while(!paused&&index<rows.length){
    const i=index++,row=rows[i]
    if(results[i])continue
    const start=performance.now()
    let base
    for(let j=0;j<20;j++)base=PL100.local(row)
    const localMs=+((performance.now()-start)/20).toFixed(3)
    let data={}
    try{
     const response=await fetch('/api/assist',{method:'POST',redirect:'error',signal:AbortSignal.timeout(75000),
      headers:{'Content-Type':'application/json','X-ProcessLens':'1','X-ProcessLens-Eval':suite},body:JSON.stringify({task:row.task,input:row.input})})
     data=await response.json()
     if(!response.ok)data.code??='HTTP_'+response.status
     if(!data.prediction){paused=true;message='请求异常，已停止新请求。请检查登录或额度。'}
    }catch{data={code:'NETWORK'};paused=true;message='网络异常，停止发起新请求。'}
    const combined=PL100.hybrid(row,data,base)
    const errors={local:PL100.score(row,base),raw:PL100.score(row,data.prediction),hybrid:PL100.score(row,combined)}
    results[i]={id:row.id,localMs,...data,base,combined,errors}
    try{sessionStorage.setItem(key(),JSON.stringify(results))}catch{message='无法缓存，请及时导出。'}
    renderPanel()
   }
  }
  try{await Promise.all([lane(),lane(),lane()])}
  finally{running=false;if(!paused)message='已完成。解释项仅筛查不确定性、可核查性与部分过度断言。';renderPanel()}
 }
 return {open(second=false){
  if(!running){
   suite=second?'PL100-B':'PL100-A'
   rows=second?holdout100:PL100.rows
   results=[];message='';replayVersion=''
  }
  restore()
  popup('助手评测 · '+suite,'<p>固定 100 条模拟数据，分别记录规则、模型原始输出、协同校验结果。三组按整条通过数比较。仅判定解释的措辞和核查建议，不验证因果结论。</p><p>每条发起一次 gpt-4.1-mini 请求，共用同一输出。最多 3 条并发，按实际用量计费。不会应用建议。</p><details><summary>预览全部外发内容</summary><pre>'+esc(JSON.stringify(rows.map(({task,input})=>({task,input})),null,2))+'</pre></details><div id="study100"></div>')
  renderPanel()
 },run,pause(){paused=true;message='已暂停，等待在途请求。';renderPanel()},
 exportData(){save('processlens-'+suite+'.json',JSON.stringify({suite,version:replayVersion||connection.version,ablation:PL100.ablate(results,rows),metrics:metrics(results.filter(Boolean)),cases:rows,results},null,2))}}
})()
function openStudy100(second){Study100.open(second)}
