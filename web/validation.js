function publicRows(){
 return publicRuns.flatMap(([id,c,s,u,out,name])=>[[String(id),'创建',c],[String(id),name,s],[String(id),out==='success'?'成功':'失败',u]])
}
function benchPage(){
 let a=Lab.evaluate(publicRuns,limit),r=a.current
 return '<section>'+head('公开日志回放 · pandas-dev / pandas',tag('GitHub Actions','blue'))+
 '<p>2026 年 12 月 18 日至 20 日（UTC） · 400 条已结束记录中保留首次运行、时间有序、结果为成功或失败的独立运行。仅使用创建至最后更新的时长做分流，随后用真实结论核对。</p><div class="controls">'+field('自动归档时限（分钟）','cut',limit,0,10080)+btn('验证阈值','testCut()','primary')+btn('载入流程发现','loadLogs()','tiny')+btn('下载原始字段','rawCsv()')+'</div></section>'+
 metrics([['运行记录',a.count,a.failures+' 次失败',4],['自动归档',r.auto+' 笔',pct(r.auto/a.count)+' 覆盖率',3],['转人工',r.review+' 笔','超时待检查',7],['误归档',r.miss+' 笔','漏掉 '+pct(r.miss/a.failures)+' 的失败',8]])+
 '<section>'+head('阈值敏感性',btn('导出对照表','evalCsv()'))+table('时限|自动归档|人工复核|失败误归档|失败拦截率',a.policies.map(x=>[x.t===limit?tag(x.t+' 分钟'):x.t+' 分钟',x.auto,x.review,x.miss,pct(1-x.miss/a.failures)]))+
 '<div class="block"><b>为什么时长不够用？</b><p>同一时限内可能同时存在成功和失败。若已知最终状态，可将成功设为必要条件。载入流程发现后会同时检查状态与时长，结果与单独验证时限不同。</p></div><p>最后更新可能晚于实际结束。此处为同一时间窗口的回放，未做线上干预，不能推算真实节省或未来准确率。</p></section>'+
 '<section>'+head('误归档证据',tag('最多展示 20 条','warm'))+(r.miss?table('公开运行编号|工作流|历时|结论',publicRuns.filter(x=>r.missIds.includes(x[0])).slice(0,20).map(([id,c,s,u,o,n])=>['<a href="https://github.com/pandas-dev/pandas/actions/runs/'+id+'" target="_blank" rel="noopener">'+id+' ↗</a>',esc(n),num((Date.parse(u)-Date.parse(c))/60000)+' 分','失败'])):'<p>当前样本下未误归档失败记录。</p>')+'</section>'
}
function rawCsv(){csvOut('pandas-runs.csv',[['run_id','created_at','run_started_at','updated_at','conclusion','workflow'],...publicRuns])}
function evalCsv(){csvOut('evaluation.csv',[['limit_min','auto','review','false_archive'],...Lab.evaluate(publicRuns,limit).policies.map(x=>[x.t,x.auto,x.review,x.miss])])}
function testCut(){let el=$('#cut');if(!el.value||!el.checkValidity())return toast('请输入有效分钟数');limit=+el.value;render()}
function loadLogs(){
 if(!confirmUI('载入公开日志将替换当前日志、材料、定时和运行记录。继续？'))return
 reset(publicRows(),'pandas · GitHub Actions');rule.end='成功';rule.hours=limit/60;render()
}
function summaryPayload(){
 let count=status=>run.rows.filter(x=>x.status===status).length
 return {batch:run.id,generated_at:run.time,total:run.rows.length,archived:count('自动归档'),pending:count('待复核'),approved:count('人工批准'),returned:count('已退回'),...(run.rule.completion?{in_progress:count('在途')}:{} )}
}
function summaryText(x){return 'ProcessLens · 批次 #'+x.batch+' / '+x.total+' 笔，自动归档 '+x.archived+'，待复核 '+x.pending+'，人工批准 '+x.approved+'，退回 '+x.returned+(x.in_progress?'，在途 '+x.in_progress:'')}
function integrations(){
 let p=run&&Lab.completionReady(run.rule)?summaryPayload():null,t=p?summaryText(p):''
 return completionNotice()+'<section>'+head('运行通知',tag('仅发送汇总字段','blue'))+
 (p?'<div class="block">'+esc(t)+'</div><div class="toolrow">'+btn('导出通知包','exportJob()','primary')+'<a href="mailto:?subject=ProcessLens%20Report&body='+encodeURIComponent(t)+'">打开邮件草稿 ↗</a>'+btn('预览飞书消息','showBody(true)')+btn('预览 Webhook','showBody(false)')+'</div>':'<div class="block">先执行一次工作流，即可生成通知包。 '+btn('查看执行流程 →','go(3)')+'</div>')+
 '<p>页面不会代发。通知包只含批次、时间和汇总数量，收件人和凭据由本地连接器读取。</p></section>'+
 '<div class="pair"><section>'+head('飞书 · Webhook · SMTP')+'<p>解压源码包，在本机把通知包放到项目目录。先运行预览，再按 README 配置目标和凭据。</p><pre>python3 cli/notify.py notification.json --channel feishu</pre><p>替换渠道为 webhook 或 email 可查看对应格式。只有显式加入 --send 才会发送。</p></section>'+
 '<section>'+head('本地 API 与批处理')+'<p>导出当前规则，用同一引擎处理后续 CSV。支持命令行和仅监听本机的 HTTP 接口。</p><pre>node cli/runner.cjs examples/rules.json examples/sample.csv\nnode cli/runner.cjs examples/rules.json --serve</pre>'+(Lab.completionReady(rule)?btn('下载规则 JSON','exportRules()','tiny'):'')+'<p>规则文件不含已关联材料、统计标记和未结事项。开启材料核对后，未提供材料的记录进入复核。接口与定期运行示例见 README。</p></section></div>'
}
function showBody(f){let p=summaryPayload();popup(f?'飞书消息':'Webhook 请求体','<pre>'+esc(JSON.stringify(f?{msg_type:'text',content:{text:summaryText(p)}}:p,null,2))+'</pre>')}
function exportJob(){if(!run||!Lab.completionReady(run.rule))return toast('请先确认完成条件');save('notification.json',JSON.stringify(summaryPayload(),null,2))}
function exportRules(){if(!canRun())return;save('rules.json',JSON.stringify({...config(),docs:{},holds:{},signals:{}},null,2))}
