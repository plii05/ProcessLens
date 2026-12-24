const $=s=>document.querySelector(s),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),num=x=>x.toFixed(1),pct=x=>num(x*100)+'%',short=(s,l=9)=>s.length>l?s.slice(0,l)+'…':s
const icons=['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M3 17l6-6 4 4 8-10M14 5h7v7','M4 5h16M4 12h16M4 19h16M8 2v6M16 9v6M10 16v6','M13 2L4 14h7l-1 8 10-13h-8z','M4 3h16v18H4zM8 8h8M8 12h8M8 16h4','M12 2v12m-5-5 5 5 5-5M3 14v6h18v-6','M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2','M4 8a8 8 0 1 1 0 8M4 3v5h5']
const icon=i=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i]+'"/></svg>'
$('#imp').innerHTML=icon(6)+'导入日志';$('#exp').innerHTML=icon(5)+'导出报告'
let d,page=0,title,rule,run,rev=0,filter='全部',offset=0,timer
const tabs=['流程发现','瓶颈诊断','方案模拟','自动化执行','运行记录','工作流编排','材料分派','人力仿真','公开验证','集成中心','分派助手','本地助手','业务场景','数据实验室','收益测算','任务看板','路径对比','流程总览','工单案例','订单预警','行业预测','预警复核','模型迭代','干预实验','真实实验','决策案例','团队协作','业务验证'],dlg=$('dialog')
function reset(rows,name,generic=false){let next=mine(rows);d=next;title=name;rule={end:d.paths[0].seq.at(-1),hours:48,block:true,min:6,cost:80,...(generic?{completion:pendingCompletion()}:{builtIn:true})};run=null;rev=0;initLab();initDesk();go(0)}
function go(i){if(page===27&&i!==page)ImpactDesk.leave();if(page===26&&page!==i)TeamDesk.leave();if(page===24&&page!==i)FieldDesk.leave();if(page===23&&page!==i)TrialDesk.leave();if((page===21||page===20)&&page!==i)RiskDesk.leave();document.body?.classList.remove('navopen');if(page===11&&i!==11)resetAI();if(i!==10)proposal=null;page=i;offset=0;filter='全部';render();if(i===26)TeamDesk.enter();window.scrollTo(0,0)}
dlg.addEventListener?.('close',()=>{if(!dlg.open)RiskDesk.closeDialog()})
function popup(label,body){if(page===27){ImpactTimer.pause();ImpactABC.pause()}dlg.innerHTML='<div class="row"><h2>'+esc(label)+'</h2><button onclick="dlg.close()" aria-label="关闭">×</button></div>'+body;if(!dlg.open)dlg.showModal()}
function toast(t){clearTimeout(timer);$('#msg').textContent=t;timer=setTimeout(()=>$('#msg').textContent='',3400)}
function metrics(a){return '<div class="metrics">'+a.map(([n,v,h,i])=>'<section><div class="row">'+n+icon(i)+'</div><b>'+v+'</b><small>'+h+'</small></section>').join('')+'</div>'}
function table(head,rows){return '<div class="scroll"><table><thead><tr>'+head.split('|').map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
const tag=(s,cl='')=>'<span class="pill '+cl+'">'+esc(s)+'</span>',btn=(t,act,cl='link')=>'<button class="'+cl+'" onclick="'+act+'">'+t+'</button>'
function flow(){
 let main=[...new Set(d.paths[0].seq)].slice(0,10),extra=d.ns.filter(n=>!main.includes(n.n)).slice(0,Math.min(5,main.length)),all=main.concat(extra.map(x=>x.n))
 let w=Math.max(960,main.length*192),gap=w/main.length,points=main.map((n,i)=>({x:(i+.5)*gap,y:147,n}))
 extra.forEach(({n,pos,unique},j)=>{let x=gap*(.5+pos/unique*(main.length-1)),y=j%2?255:39;if(points.some(p=>p.y===y&&Math.abs(p.x-x)<145))x=(j+.5)*gap;points.push({n,x,y})})
 let links='',boxes='',colors=['#299b8a','#95abc2','#e58b38']
 d.es.slice().sort((a,b)=>b.h.length-a.h.length).slice(0,24).forEach(e=>{
 let a=points.find(p=>p.n===e.from),b=points.find(p=>p.n===e.to);if(!a||!b)return
 let k=e===d.es[0]?2:a.y===147&&b.y===147&&b.x>a.x?0:1,c=colors[k],x=(a.x+b.x)/2,y=(a.y+b.y)/2,path
 if(a.y!==b.y){let dir=Math.sign(b.y-a.y),sx=a.x,ex=b.x;if(Math.abs(b.x-a.x)<90){sx+=dir*30;ex+=dir*30;x+=dir*30}path='M'+sx+' '+(a.y+dir*30)+' C'+sx+' '+y+' '+ex+' '+y+' '+ex+' '+(b.y-dir*35)}
 else if(b.x>a.x&&b.x-a.x<gap+2){path='M'+(a.x+64)+' '+y+' H'+(b.x-71)}
 else{let u=a.x+31,v=b.x-31;y=a.y+(a.y===255?-70:70);path='M'+u+' '+a.y+' Q'+u+' '+y+' '+x+' '+y+' T'+v+' '+a.y}
 links+='<path d="'+path+'" fill="none" stroke="'+c+'" stroke-width="'+Math.min(5,1+3*e.h.length/d.list.length)+'" marker-end="url(#a'+k+')"/><text x="'+x+'" y="'+(y-8)+'" font-size="12" fill="#456079" stroke="#f9fbfd" stroke-width="4" paint-order="stroke">'+e.h.length+'</text>'
 })
 points.forEach(({x,y,n},i)=>{let j=d.ns.findIndex(t=>t.n===n),t=d.ns[j],hot=n===d.es[0]?.to,fill=hot?'#fff4e6':i===0?'#087d72':i===main.length-1?'#def5ee':'#fff'
 boxes+='<g tabindex="0" role="button" onclick="nodeInfo('+j+')" onkeydown="if(event.key===\'Enter\')nodeInfo('+j+')" transform="translate('+x+' '+y+')"><title>'+esc(n)+'</title><rect x="-64" y="-30" rx="10" width="128" height="60" fill="'+fill+'" stroke="'+(hot?'#f0ab56':i===0?'#087d72':'#c5d7e3')+'"/><text y="-3" font-size="14" font-weight="600" fill="'+(i===0?'white':'#18344a')+'">'+esc(short(n,8))+'</text><text y="16" font-size="12" fill="'+(i===0?'#c4fff4':'#587084')+'">'+t.count+' 次</text></g>'})
 return '<div class="graph"><svg viewBox="0 0 '+w+' 294" style="min-width:'+w*.78+'px" text-anchor="middle"><defs>'+colors.map((c,i)=>'<marker id="a'+i+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5 0 10Z" fill="'+c+'"/></marker>').join('')+'</defs>'+links+boxes+'</svg></div>'
}
function nodeInfo(i){let t=d.ns[i];popup(t.n,'<p>'+t.unique+' 笔流程经过，共 '+t.count+' 条事件，额外出现 '+(t.count-t.unique)+' 次。</p>'+edgeTable(d.es.filter(e=>e.from===t.n||e.to===t.n)))}
function edgeTable(a){return table('相邻活动|次数|平均间隔|P90',a.map(e=>[esc(e.from)+' → '+esc(e.to),e.h.length,num(e.avg)+' h',num([...e.h].sort((a,b)=>a-b)[Math.ceil(.9*e.h.length)-1])+' h']))}
function bar(n,v,r,c){return '<div class="barrow"><div class="row"><span>'+esc(n)+'</span><b>'+v+'</b></div><div class="bar"><i style="width:'+100*r+'%;background:'+c+'"></i></div></div>'}
function overview(){
 let top=d.es[0]
 return sceneBanner()+completionNotice()+nextSteps()+metrics([['流程实例',d.list.length,d.rows.length+' 条事件',4],['平均历时',num(d.avg)+' h','每笔首尾事件之间',7],['重复发生率',pct(d.repeat/d.list.length),d.repeat+' 笔含重复活动',8],['流程变体',d.paths.length,d.ns.length+' 种活动',0]])+
 '<section><div class="row"><h2>流程图</h2><div class="legend"><span><i style="background:#299b8a"></i>主路径</span><span><i style="background:#95abc2"></i>分支</span><span><i style="background:#e58b38"></i>最长平均间隔</span></div></div>'+flow()+
 '<div class="note">'+(top?tag('优先排查','warm')+'<b>'+esc(top.from)+' → '+esc(top.to)+'</b> 平均间隔 '+num(top.avg)+' 小时 '+btn('查看诊断 →','go(1)'):'暂无相邻事件')+'</div><p>点击活动查看详情。连线数字为流转次数，概览最多显示 15 个节点和 24 条连线。</p></section>'+
 '<div class="pair"><section><div class="row"><h2>常见路径</h2>'+tag('前 4 条','blue')+'</div>'+d.paths.slice(0,4).map(p=>bar(p.seq.join(' → '),p.count+' 笔 · '+pct(p.count/d.list.length),p.count/d.list.length,'#1aa491')).join('')+'</section><section><div class="row"><h2>环节耗时</h2>'+btn('全部 →','go(1)')+'</div>'+d.es.slice(0,4).map((e,i)=>bar(e.from+' → '+e.to,num(e.avg)+' h',e.avg/(top.avg||1),i?'#799ebd':'#e79543')).join('')+'</section></div>'
}
function diagnose(){return conformance()+'<section><div class="row"><h2>相邻活动间隔</h2>'+btn('模拟自动化 →','go(2)','primary')+'</div><p>按平均间隔降序。P90 表示至少 90% 的流转在该时长内完成。间隔可能包含等待、运输及工作时间。</p>'+edgeTable(d.es)+'</section><section><h2>重复活动</h2><p>多次出现可能是计划内操作，需查看具体实例确认。</p>'+table('活动|涉及实例|总次数|额外次数',d.ns.filter(t=>t.count>t.unique).map(t=>[esc(t.n),t.unique,t.count,t.count-t.unique]))+(!d.repeat?'未发现重复活动':'')+'</section>'+casesView(false)}
function sim(){return terminalPanel()+'<div class="pair"><section><h2>设定自动归档条件</h2><p>基础条件与工作流中启用的附加条件共同生效。</p>'+(rule.completion?'':'<label>要求的末节点<select id="end">'+d.ns.map(t=>'<option '+(rule.end===t.n?'selected':'')+'>'+esc(t.n)+'</option>').join('')+'</select></label>')+'<label>最长历时（小时）<input type="number" id="hours" min="0" step="any" value="'+rule.hours+'"></label><label style="display:block"><input id="block" type="checkbox" '+(rule.block?'checked':'')+'> 出现重复活动时转人工复核</label><h3>成本假设</h3><label>每笔归档人工用时（分钟）<input id="min" type="number" min="0" step="any" value="'+rule.min+'"></label><label>人工成本（元 / 小时）<input id="cost" type="number" min="0" step="any" value="'+rule.cost+'"></label></section><section id="preview"></section></div>'}
function calc(){let r={...rule,end:rule.completion?rule.end:$('#end').value,block:$('#block').checked};for(let k of ['hours','min','cost']){let v=$('#'+k).valueAsNumber;if(!Number.isFinite(v)||v<0||v>1e7){$('#preview').textContent='请输入 0 到 1000 万之间的数值';return}r[k]=v}
 dirty();rule=r;setGate("block",r.block)
 if(!Lab.completionReady(r)){
  $('#preview').innerHTML='<h2>模拟结果</h2><p>请先确认完成条件</p>'
  return
 }
 const rows=routing(),a=rows.filter(x=>!x.reason).length,h=a*r.min/60
 const held=rows.filter(x=>x.status==='在途').length,review=rows.length-a-held
 $('#preview').innerHTML='<h2>模拟结果</h2>'+bar('可自动归档',a+' 笔',a/rows.length,'#139c87')+bar('仍需人工复核',review+' 笔',review/rows.length,'#e99d48')+(r.completion?bar('在途',held+' 笔',held/rows.length,'#799ebd'):'')+'<div class="block">预计释放工时<h1>'+num(h)+' 小时</h1>对应人工成本<h1>¥ '+num(h*r.cost)+'</h1></div><p>按本批次可自动归档笔数 × 每笔用时计算。未扣除开发、维护及抽检成本，不代表实际现金节省。</p><br>'+btn('调整编排','go(5)')+' '+btn('查看执行流程 →','go(3)','primary')
}
function execute(){
 if(!Lab.completionReady(rule))return completionNotice()
 const rows=routing(),a=rows.filter(x=>!x.reason).length,held=rows.filter(x=>x.status==='在途').length
 return preRun()+'<section><div class="row"><h2>自动归档工作流</h2>'+tag('手动触发 · 本地执行')+'</div><div class="step"><b>01　读取实例</b><p>'+esc(title)+' · '+d.list.length+' 笔</p></div><div class="step"><b>02　校验规则</b><p>末节点为「'+esc(completionCaption(rule))+'」，历时 ≤ '+rule.hours+' 小时'+' · '+steps.map(k=>Lab.gates[k]).join(' → ')+'</p>'+btn('调整规则','go(2)')+' '+btn('编辑分支','go(5)')+'</div><div class="pair"><div class="block">'+tag('通过')+'<h2>自动归档 '+a+' 笔</h2><p>写入本次归档清单，可下载为 CSV。</p></div><div class="block">'+tag('例外','warm')+'<h2>人工复核 '+(d.list.length-a-held)+' 笔</h2><p>逐笔核查时间线，选择批准或退回。</p></div></div>'+(rule.completion?'<p>'+tag('在途 '+held+' 笔','blue')+' 在途实例不归档、不分派复核。</p>':'')+'<p>仅处理本机工作区中的数据副本。重跑保留最近 5 个历史批次。切换日志前请先建立快照。</p><br>'+btn(icon(3)+'执行工作流','startRun()','primary')+'</section>'}
function startRun(){if(!canRun())return;if(run&&!confirmUI(replayMessage()))return;commitRun(config(),'手动')}
function casesView(live){return '<section><div class="row"><h2>'+(live?'执行明细':'实例追踪')+'</h2><div class="row"><select aria-label="状态筛选" id="state">'+(live?['全部','待复核','自动归档','人工批准','已退回',...(run.rule.completion?['在途','待确认']:[])]:['全部','含重复']).map(s=>'<option '+(s===filter?'selected':'')+'>'+s+'</option>').join('')+'</select>'+(live?'<select id="teamFilter" aria-label="处理组"><option value="">全部处理组</option>'+[...new Set(run.rows.map(x=>x.team))].map(t=>'<option>'+esc(t)+'</option>').join('')+'</select>':'')+'<input id="query"  placeholder="搜索实例编号" aria-label="搜索编号" style="width:150px"></div></div><div id="entries"></div></section>'}
function updateRows(){let live=page===4,q=$('#query').value.toLowerCase();filter=$('#state').value;let rows=(live?run.rows:d.list).map((x,i)=>[x,i]).filter(([x])=>(!live||!$("#teamFilter").value||x.team===$("#teamFilter").value)&&x.id.toLowerCase().includes(q)&&(filter==='全部'||(live?x.status===filter:x.re)))
 offset=Math.max(0,Math.min(offset,Math.floor((rows.length-1)/12)*12))
 $('#entries').innerHTML=table('编号|历时|'+(live?'状态|分派 · 触发原因':'事件数|重复活动')+'|详情',rows.slice(offset,offset+12).map(([x,i])=>['<span data-original>'+esc(x.id)+'</span>',num(x.h)+' h',live?tag(x.status,['待复核','已退回'].includes(x.status)?'warm':''):x.a.length,live?esc(x.team+' · '+(x.reason||'—')):x.re?'有':'无',btn(live&&isOpen(x)?(x.status==='已退回'?'补正':'复核'):'查看','trace('+i+')')]))+'<div class="row"><small>共 '+rows.length+' 笔 · 第 '+(offset/12+1)+' 页</small><div><button class="tiny" '+(offset?'':'disabled')+' onclick="offset-=12;updateRows()">上一页</button> <button class="tiny" '+(offset+12<rows.length?'':'disabled')+' onclick="offset+=12;updateRows()">下一页</button></div></div>'}
function trace(i){let x=d.list[i],r=(page===4||page===15)?run.rows[i]:null;popup(x.id,(r?'<p>'+r.status+'　'+esc(r.team+' · '+r.reason)+' '+(r.at||'')+'</p>':'')+table('活动|时间（UTC）|间隔',x.a.map(({n,t},j)=>[esc(n),new Date(t).toISOString().slice(0,19).replace('T',' '),j?num((t-x.a[j-1].t)/36e5)+' h':'—']))+(r?decisionView(r,i):''))}
function historyPage(){if(!run)return '<section><h2>尚未执行工作流</h2><p>先检查归档条件，执行后可在这里处理例外。</p>'+btn('配置方案 →','go(2)')+'</section>'
 let r=run.rule;return (!Lab.completionReady(r)?'<section><p>旧批次没有已确认的完成条件。请确认后重新执行。</p>'+btn('选择完成节点','go(2)')+'</section>':'')+'<section><div class="row"><h2>批次 #'+run.id+'</h2><div>'+btn('任务看板','go(15)')+' '+btn('集成通知','go(9)')+' '+(Lab.completionReady(r)&&Lab.completionReady(rule)?btn('下载归档清单','downloadRows(true)','tiny'):'')+' '+btn('全部明细 CSV','downloadRows(false)','primary')+'</div></div><p>'+new Date(run.time).toLocaleString()+' · 末节点 '+esc(completionCaption(r))+' · ≤ '+r.hours+' 小时 · '+run.source+' · '+r.steps.map(k=>Lab.gates[k]).join(' → ')+'</p>'+(r.completion?tag((Lab.completionReady(r)?'在途 ':'待确认 ')+run.rows.filter(x=>x.first==='completion').length+' 笔','blue'):'')+'</section>'+metrics(['自动归档','待复核','人工批准','已退回'].map((s,i)=>[s,run.rows.filter(x=>x.status===s).length,'笔',[3,7,4,8][i]]))+casesView(true)+runShelf()}
function render(){dirty();
 $('#imp').innerHTML=(page===26?icon(0):icon(6))+(page===27?(english?'Import paired CSV':'导入配对表'):page===26?(english?'Local overview':'本机总览'):page===25?(english?'Import trial CSV':'导入实验'):page===24?(english?'Import experiment CSV':'导入已有实验'):page===22?(english?'Industry data':'导入行业数据'):page===23?(TrialDesk.editable()?(english?'Import trial CSV':'导入实验 CSV'):(english?'Review batches':'选择复核批次')):page===21&&RiskDesk.active()?(english?'Import outcomes':'回填结果 CSV'):page===21||page===20?(english?'Import industry CSV':'导入行业 CSV'):'导入日志')
 $('#exp').disabled=page===26&&!TeamDesk.canExport()||page===24&&FieldDesk.importing()||page===21&&!RiskDesk.active()||page===22&&!ModelDesk.selected()||page===23&&!TrialDesk.selected()?.trial
 $('#exp').innerHTML=icon(5)+(page===27?(english?'Export evidence':'导出验证报告'):page===26?(english?'Export JSON':'导出 JSON'):page===25?(english?'Decision brief':'导出决策简报'):page===24?(english?'Export analysis':'导出分析'):page===22?(english?'Export model':'导出模型'):page===23?(english?'Trial report':'导出实验报告'):page===21?(english?'Export metrics':'导出评估'):page===18?'导出案例 MD':'导出报告')
 $('nav').innerHTML=menu8()
 $('#spaceLabel').textContent=short(spaceName,13)
 $('#crumb').textContent=spaceName+'　/　'+tabs[page]
 $('article').innerHTML=page===27?ImpactDesk.view():page===26?TeamDesk.view():page===25?DecisionDesk.view():page===24?FieldDesk.view():page===22?ModelDesk.view():page===23?TrialDesk.view():page===21?RiskDesk.view():page===20?Industries.view():page===19?Ship.view():page===18?'<div class="row"><h1>'+(english?'Helpdesk study':'工单案例')+'</h1>'+tag(english?'Real event log':'真实事件日志')+'</div>'+studyPage():page===17?dashboard():'<div class="row"><div><h1>'+tabs[page]+'</h1><p>'+(page===8?'独立样本 · 不改变当前工作区':page===12?'选择业务模板，下载日志或进入工作区':page===13?'时间回测、队列仿真与独立样本检验':esc(short(title,44))+'　·　'+d.list.length+' 笔流程实例')+'</p></div>'+(page===8?tag('独立回放','blue'):page===12?tag('合成数据','blue'):page===13?btn('导出本页结果','exportResearch()','tiny'):'<div class="row">'+btn('业务场景','go(12)','tiny')+btn('数据实验室','go(13)','primary')+'</div>')+'</div>'+[overview,diagnose,sim,execute,historyPage,board,materials,simulations,benchPage,integrations,agentPage,copilot,caseRoom,research,costPage,tasks,pathsPage][page]()
 if(page===2){$('article').oninput=e=>{if(!e.target.closest('.terminalPanel'))calc()};calc()}else $('article').oninput=null
 if($('#teamFilter'))$('#teamFilter').onchange=()=>{offset=0;updateRows()};if((page!==4||run)&&$('#entries')){$('#state').onchange=$('#query').oninput=()=>{offset=0;updateRows()};updateRows()}
}
function save(name,data){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:name.endsWith('.md')?'text/markdown;charset=utf-8':name.endsWith('csv')?'text/csv;charset=utf-8':'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
function csvOut(name,rows){save(name,'\ufeff'+rows.map(r=>r.map(v=>{let s=String(v);if(!Number.isFinite(v)&&/^(?:[\t\r\n]|\s*[=+@-])/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n'))}
function downloadRows(only){if(!run)return;if(only&&(!Lab.completionReady(run.rule)||!Lab.completionReady(rule)))return toast('请先确认完成条件');csvOut(only?'archive.csv':'run.csv',[['case_id','hours','status','reason','team','reviewed_at'],...run.rows.filter(x=>!only||['自动归档','人工批准'].includes(x.status)).map(x=>[x.id,num(x.h),x.status,x.reason,x.team,x.at||''])])}
function report(){if(page===27)return ImpactDesk.exportJSON();if(page===26)return TeamDesk.exportData();if(page===25)return DecisionDesk.brief();if(page===24)return FieldDesk.report();if(page===22)return ModelDesk.report();if(page===23)return TrialDesk.report();if(page===21)return RiskDesk.report();if(page===20)return Industries.report();if(page===19)return Ship.exportReport();if(page===18)return studyReport();save('processlens.json',JSON.stringify({source:title,cases:d.list.length,events:d.rows.length,average_hours:d.avg,repeated_cases:d.repeat,variants:d.paths,edges:d.es.map(e=>({from:e.from,to:e.to,count:e.h.length,avg_hours:e.avg})),public_validation:Lab.evaluate(publicRuns,limit),queue_simulation:compare(),drivers:Lab.drivers(d,Lab.audit(d,spec).risk),deviations:Lab.audit(d,spec).risk.size,workspace:spaceName,economic_assumptions:ctrl,scenarios:outcomes(),current_simulation:{rule:config(),...(rule.completion?{confirmed:Lab.completionReady(rule),in_progress:Lab.completionReady(rule)?routing().filter(x=>x.status==='在途').length:null}:{}),eligible:routing().filter(x=>!x.reason).length},agent:agentLog,last_run:run,previous_runs:priorRuns,research_settings:settings,experiment:abStats,active_analysis:page===13?{name:researchTabs[rsTab],source:rsTab===3?abSource:rsTab<2&&onPublic?'pandas':title,results:rsResult}:null},null,2))}
function help(){
 if(page===27)return ImpactDesk.help()
 if(page===26)return TeamDesk.help()
 if(page===25)return DecisionDesk.help()
 if(page===24)return FieldDesk.help()
 if(page===22||page===23)return popup(english?(page===22?'Model training':'Intervention trial'):tabs[page],'<div class="block">'+(page===22?
  StudyUI.tr('回填完整结果后，在模型迭代中选择同一行业。系统按开始日切分，并排除训练期中截止日落入测试期的记录。选择并行评分后，新批次同时保留两个模型的结果。','Fill all outcomes, then choose the industry. A time split excludes overlapping deadlines. Enable parallel scoring to keep both predictions on later batches.'):
  StudyUI.tr('在「干预实验」试跑 1,000 笔工单，或选择未处理的批次。先核对每日件数与工时，再锁定分组。在「干预执行」认领任务、登记成本，分别核实两组结果和损失。共享 B 组任务后，请从团队队列取回进度再结算。','Rehearse 1,000 tickets or choose a fresh batch. Check daily slots and hours before allocation. Manage tasks in Execution. Verify both arms’ outcomes and costs. Pull any shared updates before settlement.'))+'</div>')
 if(page===21)return popup(english?'Risk reviews':'预警复核','<div class="block">'+(english?'Import a scored batch from Industry risk and confirm tracking. Complete reviews and record observed outcomes separately. The outcome template includes all cases. Enter late or ontime, leave unknowns blank, preview and confirm. The report excludes case IDs. The case and history CSV files include local details.':'在行业预测中导入批次并确认跟踪。复核完成后仍需单独回填实际结果。模板覆盖全部记录，逾期填 late，按时填 ontime，未知留空。核对预览后确认。评估报告不含单笔编号，明细和历史 CSV 有本机记录。')+'</div>');popup('使用说明',(page===20?'<div class="step">'+(english?'Use Import industry CSV with the template in Batch. The report includes batch counts. Export all saves the queue with each original ID. Only confirmed tracking records are saved locally.':'在「批量分派」下载本行业模板，用「导入行业 CSV」载入。顶部报告只汇总批次数据，「导出全部」另存带原编号的逐笔队列。仅确认跟踪后才在本机保存复核批次。')+'</div>':'')+'<div class="block">业务场景可导入 11 种模拟日志，数据实验室支持预测、异常筛查、调度回放与 A/B 检验。本地预演无需登录。在线模型需配置并登录，预览确认后才发送请求。使用「切换工作区」分开保存项目。「路径对比」可追踪不同路径的时长差异。在「工作流编排」配置会签，然后在「收益测算」比较方案、调整任务期限，执行后到「任务看板」分配和处理。<p></p>1　导入事件日志，按实例编号与时间还原路径。<p>时间相同按文件顺序排列。历时为已观测首尾时间差，未完结流程也会计入。</p>2　查看间隔最长的活动，核实是否包含物流等待。<p>3　在方案模拟中设置归档条件和成本假设。</p>4　在工作流编排中调整条件顺序，在材料分派中识别文本。<p>5　通过人力仿真比较复核队列，用公开验证查看时限规则风险。</p>6　异常检测结果可加入下次复核。执行分流，在运行记录中转派、退回补正或批准，查看历史批次并下载处置记录。</div><p>默认通过 IndexedDB 在本机保存数据和复核进度。切换数据前可建快照，关闭页面会取消定时。报告包含实例标识，请妥善保管。</p>'+btn('导入或切换数据','importer()'))}
function importCurrent(){
 if(page===27){ImpactDesk.open(2);return $('.impactFiles input')?.click?.()}
 if(page===26)return go(17)
 if(page===24||page===25)return FieldDesk.start()
 if(page===22)return ModelDesk.startBatch()
 if(page===23)return TrialDesk.upload()
 if(page===21&&RiskDesk.active())return RiskDesk.upload()
 if(page===21)go(20)
 if(page!==20)return importer()
 Industries.show(1)
 const file=$('#industryBatch input[type=file]')
 file?.focus()
 file?.click()
}
function importer(){popup('导入事件日志','<p>选择 UTF-8 CSV，最多 50,000 条事件、8 MB。导入后日志及确认的分派将自动存入本机，替换当前数据、材料、定时与执行记录。可在本机存档中清空。</p><div class="block">case_id,activity,timestamp<br>PO-001,采购申请,2026-11-01T09:00:00+08:00<br>PO-001,主管审批,2026-11-01T10:30:00+08:00</div><p>无时区时按本地时间解析。每行记录一个活动。</p><input type="file" accept=".csv" id="file"><label>应用业务规则（按活动名精确匹配）<select id="policyChoice"><option value="">通用流程 · 手动确认完成节点</option>'+catalogue.map((s,i)=>'<option value="'+i+'">'+s.title+' · '+s.seq.at(-1)+'</option>').join('')+'</select></label><p id="err" style="color:#b54b25"></p><br><div class="row">'+btn('下载示例 CSV','sample()')+btn('恢复示例','restore()','tiny')+btn('预检文件','upload()','primary')+'</div>')}
function sample(){csvOut('procurement.csv',[['case_id','activity','timestamp'],...demo()])}
function restore(){if(confirmUI('恢复示例并清空当前执行记录？')){reset(demo(),'采购验收流程 · 模拟数据');dlg.close()}}
async function upload(){try{let f=$('#file').files[0];if(!f||f.size>8e6)throw Error('请选择不超过 8 MB 的 CSV');const field=$('#policyChoice'),s=field.value===''?null:catalogue[+field.value]
let r=csv(await f.text())
if(!field.isConnected)return
previewFile(r,f.name,s)}catch(e){$('#err').textContent=e.message}}

lang9()
boot()
if(typeof location!=='undefined')detectAI()
function restoreDemo(){reset(demo(),'采购验收流程 · 模拟数据');go(17)}
