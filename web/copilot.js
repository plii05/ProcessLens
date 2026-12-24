let modeAI='flow',aiText='',advice=null,connection=null,reqNo=0,aiPending=false
const labelsAI={flow:'自然语言编排',document:'材料理解',explain:'异常分析'}
function resetAI(){
 reqNo++;advice=null;aiPending=false;aiText='';modeAI='flow'
}
function showTemplates(){go(12)}
function templateCSV(i){csvOut(catalogue[i].prefix+'.csv',[['case_id','activity','timestamp'],...makeCases(catalogue[i])])}
function switchTemplate(i){
 const s=catalogue[i]
 reset(makeCases(s),s.title+' · 模拟数据')
 currentBatch=s.prefix;bindScenario(s);dlg.close();go(0)
}
function bindScenario(s){
 rule=scenarioRules(s);owners.hours=s.team
 if(s.prefix!=='PO')owners.block=s.team
 owners.policy=s.team;owners.end=s.team
}
function aiSample(){
 let s=templateFor(title)
 return {flow:'将时限设为 '+(s?s.hours/2:36)+' 小时，重复活动转人工，超时分派给'+(s?.team||'物流组')+'。',document:d.list[0].id+' | '+(s?.note||'到货验收发现包装破损，金额 1280 元，等待质检确认。'),explain:'哪些环节最值得排查？请区分观察结果和待验证原因。'}[modeAI]
}
function selectAI(k){
 resetAI();modeAI=k;render()
}
function aiInput(){
 let current={hours:rule.hours,end:rule.end,repeat:steps.includes('block'),standard:steps.includes('spec'),material:steps.includes('doc'),team:owners.hours}
 let text=aiText.trim()
 if(modeAI==='flow')return {text,current,activities:[...new Set([rule.end,...d.ns.map(t=>t.n)])].slice(0,60)}
 if(modeAI==='document')return {text}
 let a=Lab.audit(d,spec)
 return {text,cases:d.list.length,reference:spec.slice(0,30),deviations:a.risk.size,repeat:d.repeat,avgHours:+num(d.avg),
 topGaps:d.es.slice(0,6).map(e=>({from:e.from,to:e.to,avgHours:+num(e.avg),count:e.h.length})),
 contributions:Lab.drivers(d,a.risk).slice(0,5).map(x=>({from:x.from,to:x.to,deltaHours:+num(x.diff)}))}
}
function localAI(x,mode=modeAI){
 if(mode==='flow')return Grounding.flow(x,plainRules(x.text,x.current,x.activities))
 if(mode==='document'){
  let o=Lab.classify(x.text,training),flag=riskSignal(x.text)
  const f=Grounding.fields(x.text)
  return {...f,summary:'本地提取 · 请核对编号和金额。',team:Grounding.route(x.text)||o.team,risk:!!flag||!!f.warnings.length||!f.reference,evidence:flag||short(x.text,95)}
 }
 let c=x.contributions[0]
 return {summary:Grounding.facts(x),hypothesis:c?c.from+' 至 '+c.to+' 对两组平均历时差的贡献为 '+c.deltaHours+' 小时，可能与发生频次或单次等待有关。':'缺少可比较的路径组，无法判断原因。',checks:'按时间段对比流转次数与单次耗时，再核查退回原因及非工作时间。'}
}
function candidate(r){
 let next=config()
 if(next.completion&&next.end!==r.end)next.completion={...pendingCompletion(),ends:d.list.some(x=>x.a.at(-1).n===r.end)?[r.end]:[]}
 next.hours=r.hours;next.end=r.end;next.owners.hours=r.team;next.block=r.repeat
 for(let [key,on] of [['block',r.repeat],['spec',r.standard],['doc',r.material]]){
 if(on&&!next.steps.includes(key))next.steps.push(key)
 if(!on)next.steps=next.steps.filter(x=>x!==key)
 }
 return next
}
function diffPlan(r){
 const a=routing(),b=buildBatch(d,candidate(r),run)
 let changes=b.map((x,i)=>({id:x.id,was:a[i].status,now:x.status,before:a[i].team,after:x.team,reason:x.reason,previous:a[i].reason})).filter(x=>x.was!==x.now||x.before!==x.after||x.previous!==x.reason)
 return {changes,prevReviews:a.filter(isOpen).length,reviews:b.filter(isOpen).length,was:a.filter(x=>!x.reason).length,now:b.filter(x=>!x.reason).length}
}
function downloadDifference(){
 let out=diffPlan(advice.result)
 csvOut('rule-comparison.csv',[['case_id','old_status','new_status','old_team','new_team','old_reason','new_reason'],...out.changes.map(x=>[x.id,x.was,x.now,x.before,x.after,x.previous,x.reason])])
}
function acceptAI(){
 if(!advice||advice.result.clarify)return
 const r=advice.result
 if(modeAI==='flow'){
 let next=candidate(r)
 if(next.completion&&rule.end!==next.end)cancelFrozen()
 if(next.completion)rule.completion=next.completion
 steps=next.steps;owners=next.owners;rule={...rule,hours:r.hours,end:r.end,block:r.repeat};positions={};selectedGate='hours';go(5)
 toast(Lab.completionReady(rule)?'规则已应用，尚未执行批次':'请先确认完成条件')
 }else if(modeAI==='document'){
 if($('#aiReviewed')&&!$('#aiReviewed').checked)return toast('请先核对材料与分派组')
 let id=$('#aiId').value.trim(),team=$('#aiTeam').value
 if(!d.list.some(x=>x.id===id))return toast('请核对日志编号')
 if(Object.hasOwn(docs,id)&&!confirmUI('替换该实例的现有材料分派？'))return
 docs[id]=team
 if(r.risk||advice.warnings?.length||riskSignal(aiText)||team==='人工分拣')holds[id]=riskSignal(aiText)||'材料待核实'
 go(6);toast('已关联此实例，未执行归档')
 }
}
function outputAI(){
 if(aiPending)return '<div class="block">模型正在分析，等待结果。当前工作区未变更。</div>'
 if(!advice)return '<div class="emptyAI">'+icon(2)+'<h2>等待生成建议</h2><p>'+({flow:'预演后可核对规则、分流变化和受影响的单号。',document:'提取编号、金额、分派组和风险证据。',explain:'检查最长间隔、偏离组与参考组的耗时差异。'})[modeAI]+'</p></div>'
 if(advice.error)return '<div class="block">'+esc(advice.error)+'</div>'
 let r=advice.result
 const warnings=advice.warnings||r.warnings||[]
 const review=warnings.length>0
 const usage=advice.elapsedMs?'<p>'+esc((english?'Server ':'服务端 ')+(advice.elapsedMs/1000).toFixed(2)+' s · '+(english?'Input / output ':'输入 / 输出 ')+advice.inputTokens+' / '+advice.outputTokens+' tokens')+'</p>':''
 const intro=head('分析结果',tag(advice.model+(advice.tokens?' · '+advice.tokens+' tokens':''),'blue'))+'<p>'+esc(r.summary)+'</p>'+usage+(review?'<p role="alert" class="pill warm">'+esc(warnings.join(' · '))+'</p>':'')
 if(r.clarify)return intro+tag('需补充信息','warm')
 if(modeAI==='explain')return intro+'<div class="block"><b>待验证假设</b><p>'+esc(r.hypothesis)+'</p><b>核查建议</b><p>'+esc(r.checks)+'</p></div>'+btn('查看原始统计','go(1)')
 if(modeAI==='document')return intro+'<div class="block">'+tag(review||r.risk||riskSignal(aiText)||r.team==='人工分拣'?'需复核':'未命中风险词','warm')+'　'+esc(r.amount||'未提取金额')+(r.date?' · '+esc(r.date):'')+'<p>原文证据　'+esc(r.evidence)+'</p></div><label>关联编号<input id="aiId" value="'+esc(r.reference)+'"></label><label>建议分派组<select id="aiTeam">'+opts(['运营组',...Object.keys(Lab.teams),'人工分拣'],r.team)+'</select></label>'+(review?'<label class="toggle"><input type="checkbox" id="aiReviewed">'+(english?'I checked the source and routing team':'我已核对原文、编号与分派组')+'</label>':'')+btn('确认关联材料','acceptAI()','primary')
 const out=diffPlan(r),yn=b=>b?'启用':'关闭'
 return intro+table('条件|当前|草案',[['末节点',esc(completionCaption(rule)),esc(r.end===rule.end?completionCaption(rule):r.end)],['时限（小时）',rule.hours,r.hours],['超时分派',esc(owners.hours),esc(r.team)],['重复复核',yn(rule.block),yn(r.repeat)],['标准路径',yn(steps.includes('spec')),yn(r.standard)],['材料核对',yn(steps.includes('doc')),yn(r.material)]])+
 bar('当前归档',out.was+' 笔',out.was/d.list.length,'#89a5bd')+bar('草案归档',out.now+' 笔',out.now/d.list.length,'#008675')+
 '<p>待复核由 '+out.prevReviews+' 笔变为 '+out.reviews+' 笔。'+out.changes.length+' 笔状态、原因或分派有变化。</p>'+
 (out.changes.length?'<details><summary>查看变化样本</summary>'+table('编号|原状态|新状态|分派',out.changes.slice(0,6).map(x=>[esc(x.id),x.was,x.now,esc(x.after)]))+btn('下载全部差异','downloadDifference()')+'</details>':'')+'<br>'+btn('应用到画布','acceptAI()','primary')+'<p>'+(rule.completion&&rule.end!==r.end?'更改完成节点会取消原预约，请重新确认完成条件。':'仅修改当前规则，保留已有批次和已预约任务。')+'</p>'
}
function clearAdvice(v){
 aiText=v;advice=null;reqNo++;aiPending=false
 $('#aiResult').innerHTML=outputAI()
}
async function detectAI(){
 if(!['http:','https:'].includes(location.protocol))return
 try{
  const response=await fetch('/api/assist',{cache:'no-store',redirect:'error'})
  if(!response.ok)return
  const data=await response.json()
  if(typeof data.configured==='boolean'&&typeof data.model==='string'){
   connection=data
   if(page===11&&!dlg.open)render()
  }
 }catch{/* Static hosts continue in local mode. */}
}
function setupHint(){
 const tips={
  LOCAL_ONLY:['请关闭 PROCESSLENS_LOCAL_ONLY。','Disable PROCESSLENS_LOCAL_ONLY.'],
  KEY_MISSING:['请检查生产环境的 OPENAI_API_KEY 是否存在且非空。','Check that OPENAI_API_KEY is set in production.'],
  PASSWORD_MISSING:['站点尚未设置 PROCESSLENS_PASSWORD，访客可直接本地预演。','Set PROCESSLENS_PASSWORD to enable online AI. Local preview is available.'],
  PASSWORD_INVALID:['请设置独立的 12–128 位工作台密码，不能以 sk- 开头。','Set a separate 12–128 character password without an sk- prefix.'],
  LIMIT_MISSING:['登录限流未就绪，请检查 LOGIN_LIMIT 绑定。','Check the LOGIN_LIMIT binding.']
 }
 const tip=tips[connection?.issue]
 return tip?'<p role="status">'+tip[english?1:0]+'</p>':''
}
function showLogin(){
 popup(english?'Enable AI':'启用 AI','<p>'+(english?'Sign in for 7 days on this browser. Signing in makes no model request.':'此浏览器将保持登录 7 天。登录不会调用模型。')+'</p><label>'+(english?'Workspace password · Never enter an API key':'工作台密码 · 请勿输入 API Key')+'<input id="aiPassword" type="password" autocomplete="current-password" maxlength="128"></label><p id="loginError" role="alert"></p>'+btn(english?'Sign in':'登录','changeSession(true,this)','primary'))
 const field=$('#aiPassword')
 field.focus()
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('#loginError + button').click()}
 dlg.addEventListener('close',()=>{field.value=''},{once:true})
}
async function changeSession(login,button){
 const field=login?$('#aiPassword'):null
 const password=field?.value.trim()
 const fail=msg=>{if(login)$('#loginError').textContent=msg;else toast(msg)}
 if(login&&(!password||/^sk-/i.test(password)))return fail(english?'Enter your workspace password.':'请输入工作台密码，请勿输入 API Key。')
 button.disabled=true
 if(field)field.disabled=true
 try{
  const response=await fetch(login?'/api/login':'/api/logout',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{'Content-Type':'application/json','X-ProcessLens':'1'},body:JSON.stringify({password})})
  const data=await response.json()
  if(!response.ok||data.authenticated!==login)return fail(english?(response.status===429?'Try again in one minute.':response.status===401?'Incorrect password.':'Please retry.'):(data.message||'请重试'))
  connection.authenticated=login
  if(field){field.value='';if(field.isConnected)dlg.close()}
  render()
  toast(login?(english?'Signed in. Review before sending.':'已登录，确认预览后才会调用模型。'):(english?'Signed out':'已退出登录'))
 }catch{fail(english?'Connection failed. Refresh to check sign-in status.':'连接异常，请刷新确认登录状态。')}
 finally{button.disabled=false;if(field)field.disabled=false}
}
function requestAI(remote){
 if(!aiText.trim())return toast('请先输入内容或填入示例')
 let input=aiInput()
 if(!remote){reqNo++;aiPending=false;advice={model:'本地预演',result:localAI(input)};render();return}
 if(aiPending||!connection?.configured)return
 if(!connection.authenticated)return showLogin()
 popup('确认本次模型请求','<p>以下内容将发送至 OpenAI API，可能产生费用。请先去除敏感信息。每次点击只发起一次请求。</p><pre>'+esc(JSON.stringify(input,null,2))+'</pre>'+btn('发送并生成建议','sendAI()','primary'))
}
async function sendAI(){
 if(aiPending||!connection?.authenticated)return
 dlg.close()
 const n=++reqNo,input=aiInput()
 aiPending=true;advice=null;render()
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),75000)
 const ticket=typeof ImpactUsage!=='undefined'?ImpactUsage.begin():null
 try{
 const r=await fetch('/api/assist',{method:'POST',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json','X-ProcessLens':'1'},body:JSON.stringify({task:modeAI,input})})
 const text=await r.text()
 let body
 try{body=JSON.parse(text)}catch{}
 if(ticket)ImpactUsage.finish(ticket,r.ok&&!!body?.result,body)
 if(n===reqNo&&r.ok&&body?.result&&modeAI==='document'){
  const local=localAI(input)
  body.warnings??=[]
  if(local.team!=='人工分拣'&&local.team!==body.result.team)body.warnings.push('分派冲突，本地建议'+local.team+'，模型建议'+body.result.team)
  if(local.risk!==body.result.risk)body.warnings.push('风险判断不一致，请核对原文')
 }
 if(r.status===401)connection.authenticated=false
 if(n===reqNo)advice=r.ok&&body?.result?body:{error:body?.message||'工作台响应格式异常 [HTTP '+r.status+']'}
 }catch{if(ticket)ImpactUsage.finish(ticket,false,null);if(n===reqNo)advice={error:controller.signal.aborted?'浏览器等待超过 75 秒，未自动重试。 [CLIENT_TIMEOUT]':'浏览器未能连接工作台服务。 [CLIENT_NETWORK]'}}
 finally{clearTimeout(timer);if(n===reqNo){aiPending=false;render()}}
}
function copilot(){
 const enabled=connection?.configured
 return '<div class="aiTabs">'+Object.entries(labelsAI).map(([k,v])=>btn(v,"selectAI('"+k+"')",k===modeAI?'primary':'')).join('')+'</div><div class="pair aiPair"><section>'+
 head('输入需求',btn('填入示例','clearAdvice(aiSample());render()'))+'<textarea aria-label="输入需求" maxlength="3500" placeholder="'+esc(aiSample())+'" oninput="clearAdvice(this.value)">'+esc(aiText)+'</textarea>'+
 '<div class="row">'+btn('本地预演','requestAI(false)',enabled?'':'primary')+(enabled&&!aiPending?(connection.authenticated?btn('预览模型请求','requestAI(true)','primary')+btn(english?'Sign out':'退出登录','changeSession(false,this)','tiny'):btn(english?'Enable AI':'启用 AI','showLogin()','primary')):'')+'</div><div class="block">'+tag(enabled?connection.model+' · 已配置':'本地模式','blue')+setupHint()+'<p>'+(enabled?'点击预览可核对外发字段。确认后才调用模型。':'仅使用本机数据、文本分类和规则，不调用在线模型。')+'</p><p>本地模式仅识别预设表达，复杂指令请逐项核对。材料风险由本地关键词规则标记，需人工核对。</p></div></section><section id="aiResult">'+outputAI()+'</section></div>'+
 (connection?.authenticated&&connection.model==='gpt-4.1-mini'?'<section>'+head(english?'Assistant evaluation':'助手评测','<div class="row">'+btn(english?'A · Regression':'A 组回归','openStudy100(0)')+btn(english?'B · Regression':'B 组回归','openStudy100(1)')+btn(english?'C · Holdout':'C 组新题','openStudy100(2)')+'</div>')+'<p>'+(english?'A–C are synthetic. Compare your own redacted texts separately below.':'A、B、C 仅使用固定模拟样本。下方另可导入脱敏文本。')+'</p>'+btn(english?'Compare routing on redacted text':'多语言售后分派与对照','RouteTrial.open()')+'</section>':'')+
 '<section>'+head('业务场景',btn('进入模板库','showTemplates()'))+'<p>先选择业务模板，再试用本地编排、材料理解或异常分析。</p></section>'
}
function askTemplate(i){
 const s=catalogue[i]
 popup(s.title,'<p>'+s.seq.join(' › ')+'</p><div class="block">'+(s.brief||'发生'+s.redo+'时进入复核。')+'<p>异常分支　'+s.extra+' · '+s.redo+(s.fail?' · '+s.fail:'')+'</p>'+(s.flag?'<p>强制复核　命中「'+s.flag+'」或缺少「'+s.seq.at(-2)+'」。</p>':'')+'</div><p>载入 '+(s.count||120)+' 笔模拟实例将替换当前日志、规则、定时和执行记录。需要保留时请先建立快照。</p><br><div class="row">'+btn('本机存档','vault()')+btn('载入模板','switchTemplate('+i+')','primary')+'</div>')
}
