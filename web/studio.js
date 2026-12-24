let spec,steps,owners,docs,assigned,training,alarm,deadline,limit=30,budget=3,mins=30,sla=60,standard=0,draft='',picked='',dragKey
function initLab(){
 clearTimeout(alarm);deadline=0;standard=0;spec=d.paths[0].seq;steps=['end','hours','block']
 owners={end:'运营组',hours:'物流组',block:'质检组',spec:'合规组',doc:'人工分拣'}
 docs=Object.create(null);training=[];draft='';picked='';assigned=null
}
function config(){return {...rule,...(rule.completion?{completion:structuredClone(rule.completion)}:{}),groups:structuredClone(ctrl.groups),reviewHours:ctrl.deadline,signals:Object.assign(Object.create(null),signals),holds:Object.assign(Object.create(null),holds),seq:spec.slice(),steps:[...steps],owners:{...owners},docs:Object.assign(Object.create(null),docs)}}
function routing(){return buildBatch(d,config(),run)}
const head=(t,u='')=>'<div class="row"><h2>'+t+'</h2>'+u+'</div>'
const field=(t,id,v,min=1,max=99999)=>'<label>'+t+'<input type="number" id="'+id+'" min="'+min+'" max="'+max+'" value="'+v+'"></label>'
const opts=(a,v)=>a.map(t=>'<option '+(t===v?'selected':'')+'>'+esc(t)+'</option>').join('')
const select=(t,a,v,fn)=>'<label>'+t+'<select onchange="'+fn+'">'+opts(a,v)+'</select></label>'
function setGate(k,on){
 if(steps.includes(k)!==on)positions={}
 if(on&&!steps.includes(k))steps.push(k)
 if(!on)steps=steps.filter(x=>x!==k)
 rule.block=steps.includes('block')
}
function conformance(){
 let a=Lab.audit(d,spec),bad=a.groups.filter(g=>g.reason)
 let impact=Lab.drivers(d,a.risk)
 return '<section>'+head('标准路径对照',tag(pct(1-a.risk.size/d.list.length)+' 一致'))+
 '<label>参考路径 · 默认采用最高频路径，可选择前 50 种变体<select onchange="standard=+this.value;spec=d.paths[standard].seq;render()">'+d.paths.slice(0,50).map((p,i)=>'<option value="'+i+'" '+(i===standard?'selected':'')+'>'+p.count+' 笔　'+esc(short(p.seq.join(' → '),125))+'</option>').join('')+'</select></label>'+
 '<div class="row"><b>'+a.risk.size+' 笔偏离 · '+bad.length+' 种路径</b>'+btn(steps.includes('spec')?'已启用路径核对 · 查看编排':'将偏离实例转人工 →', "setGate(\'spec\',true);go(5)",'primary')+'</div><p>对比参考组平均历时 '+num(a.base)+' h。按各组平均差 × 笔数排序，展示前 20 项。差异仅供排查，不能证明因果。</p>'+
 (bad.length?table('差异|笔数|平均历时|累计差额|样例',bad.slice(0,20).map(g=>[esc(short(g.reason,70)),g.ids.length,num(g.avg)+' h',num(g.delta)+' h',btn(esc(d.list[g.ids[0]].id),'trace('+g.ids[0]+')')])) :'<div class="block">所有实例与参考路径一致</div>')+'</section>'+
 (impact.length?'<section>'+head('耗时差异分解',tag('偏离组 − 参考组　'+num(impact.reduce((s,x)=>s+x.diff,0))+' h','blue'))+'<p>把每笔总历时拆到相邻环节，未经过的环节计为零。以下按差额绝对值列出前 8 项，反映流转频次与单次耗时的共同影响。</p>'+table('环节|参考组每笔|偏离组每笔|平均差额',impact.slice(0,8).map(e=>[esc(e.from)+' → '+esc(e.to),num(e.ref)+' h',num(e.other)+' h',tag((e.diff>0?'+':'')+num(e.diff)+' h',e.diff>0?'warm':'')]))+'</section>':'')
}
function shiftGate(k,target){
 const i=steps.indexOf(k)
 if(i<0||target<0||target>=steps.length)return
 steps.splice(i,1);steps.splice(target,0,k);positions={};render()
}
function scheduleCard(){
 return '<section>'+head('定时触发',tag(deadline?'等待触发':'未设置',deadline?'':'blue'))+
 '<p>仅当前页面打开时有效。执行一次，使用预约时的规则。若已有运行记录则跳过，避免覆盖人工处理。</p>'+
 (deadline?'<div class="row"><b>'+new Date(deadline).toLocaleString()+'</b>'+btn('取消定时','clearTimeout(alarm);deadline=0;render()')+'</div>':field('延迟执行（秒）','delay',60,5,86400)+btn('设置一次定时','scheduleOnce()','tiny'))+'</section>'
}
function scheduleOnce(){
 if(!canRun())return
 let s=$('#delay')
 if(!s.checkValidity()||!s.value)return toast('请输入 5 至 86400 秒')
 if(run)return toast('已有记录，导出并切换数据后可预约')
 let r=config();deadline=Date.now()+Number(s.value)*1000
 alarm=setTimeout(()=>{deadline=0;if(run){render();return toast('已有记录，定时任务已跳过')}if(commitRun(r,'定时'))toast('已按预约规则完成分流')},s.value*1000);render()
}
function commitRun(r,source){
 if(!canRun(r))return false
 let rows=buildBatch(d,r,run)
 cancelFrozen()
 if(run)priorRuns=[run,...priorRuns].slice(0,5)
 prepareTasks(rows,r.reviewHours||24);run={time:new Date().toISOString(),rule:r,rows,id:++rev,source}
 if(dlg.open)dlg.close()
 go(4)
 return true
}
function materials(){
 return '<div class="pair"><section>'+head('材料识别',tag(Object.keys(docs).length+' 笔已关联'))+
 '<p>粘贴文本或导入 UTF-8 文件，支持 TXT、MD、CSV、JSON，每次识别一份材料，最多 8,000 字。</p><label>选择材料<input type="file" accept=".txt,.md,.csv,.json" onchange="readDoc(this)"></label><textarea id="memo" maxlength="8000" placeholder="例如 PO-1206 到货验收发现包装破损，请安排质检。" oninput="draft=this.value;assigned=null;document.querySelector(\'#result\').innerHTML=docResult()">'+esc(draft)+'</textarea><div class="row">'+btn('填入示例','demoDoc()')+btn('识别与分派','recognize()','primary')+'</div><p>本地字符与词向量近邻分类。最佳相似度低于 0.16 或前两项差距小于 0.035 时转人工。相似度不代表准确率。</p></section><section id="result">'+docResult()+'</section></div>'+
 '<section>'+head('关联记录',btn('查看工作流 →','go(5)'))+'<p>已确认分派和训练样本保存在本机。启用材料核对会把无材料和分类不明确的实例转人工。已有运行记录保持原样。</p>'+table('实例|分派|操作',Object.keys(docs).map((id,i)=>[esc(id),esc(docs[id])+(holds[id]?tag("需复核","warm"):""),btn('移除','delete holds[Object.keys(docs)['+i+']];delete docs[Object.keys(docs)['+i+']];render()')]))+'</section>'
}
async function readDoc(el){let f=el.files[0];if(!f)return;if(f.size>32000)return toast('文件超过 32 KB');let t=await f.text();if(!el.isConnected)return;if(t.length>8000)return toast('请将材料缩短至 8000 字');draft=t;recognize()}
function demoDoc(){draft='单号 '+d.list[Math.min(d.list.length-1,5)].id+' 到货验收发现包装破损，质量不合格。金额 1280 元。';recognize()}
function recognize(){if(!draft.trim()){assigned=null;render();return toast('请填写材料')}assigned=Lab.classify(draft,training);picked=assigned.team;render()}
function docResult(){
 let a=assigned
 return !a?'<h2>分派建议</h2><div class="block">识别后可修改分派组，关联实例并补充分类样本。</div>'+Object.entries(Lab.teams).map(([k,v])=>'<p>'+k+'　'+v[0]+'</p>').join(''):head(a.team,tag(a.amount||'未识别金额','blue'))+
 a.scores.map(x=>bar(x.team,pct(x.score),x.score,'#129886')).join('')+'<label>关联编号<input id="caseLink" value="'+esc(a.id)+'" list="caseList"></label><datalist id="caseList">'+d.list.slice(0,500).map(x=>'<option value="'+esc(x.id)+'"></option>').join('')+'</datalist>'+select('确认分派组',[...Object.keys(Lab.teams),'人工分拣'],picked,'picked=this.value')+'<label class="toggle"><input type="checkbox" id="learn">将本次材料加入本机训练样本</label>'+btn('确认关联','assignDoc()','primary')
}
function assignDoc(){let id=$('#caseLink').value.trim();if(!d.list.some(x=>x.id===id))return toast('当前日志中没有这个实例编号')
 docs[id]=picked;if(riskSignal(draft))holds[id]=riskSignal(draft);if($('#learn').checked&&picked!=='人工分拣'){training.push({team:picked,text:draft});training=training.slice(-50)}
 assigned=null;draft='';render();toast('已关联 '+id+' · '+picked)}
function simulations(){
 if(!Lab.completionReady(rule))return completionNotice()
 return '<div class="banner"><p>此页比较固定服务时间与先到先服务。到数据实验室比较任务优先级与多种人力配置。</p>'+btn('调度优化','openResearch(2)','tiny')+'</div>'+'<section>'+head('复核队列仿真',tag('FIFO · 离散事件'))+
 '<p>按日志末事件时间到达，空闲人员立即接单，忙时按到达顺序排队。假设全天连续工作，每笔复核用时相同，归档不占用人工。</p><div class="controls">'+field('最多可用人数','staff',budget,1,20)+field('单笔复核用时（分钟）','duration',mins,1,1440)+field('完成时限（分钟）','sla',sla,1,10080)+btn('重新仿真','rerun()','primary')+'</div></section><div id="simout">'+simout()+'</div>'
}
function rerun(){dirty();
 let fields=['staff','duration','sla'].map(id=>$('#'+id))
 if(fields.some(x=>!x.value||!x.checkValidity()))return toast('请检查人数、时长与时限')
 ;[budget,mins,sla]=fields.map(x=>+x.value);$('#simout').innerHTML=simout()
}
function compare(){
 let rows=routing(),all=rows.map(x=>x.first==='completion'?x:{reason:'人工'})
 let results=Array.from({length:budget},(_,i)=>Lab.queue(d,rows,i+1,mins,sla))
 return {budget,mins,sla,manual:Lab.queue(d,all,1,mins,sla),results,recommended:results.find(x=>x.late<=.05*x.n)}
}
function simout(){
 let {manual,results,recommended}=compare(),best=recommended||results.at(-1)
 return metrics([['全人工 · 单人超时',manual.late+' 笔','基准组',7],['分流后需复核',best.n+' 笔','当前条件',4],['建议最少人数',!best.n?'0':recommended?best.staff+' 人':'无可行解','目标超时率 ≤ 5%',0],['方案超时率',pct(best.late/(best.n||1)),best.staff+' 人配置',1]])+
 '<section>'+head('资源方案对比',btn('调整规则 →','go(5)'))+table('配置|人工量|平均等待|P90 等待|最大排队|超时笔数|超时率',[manual,...results].map((r,i)=>[i?'分流 · '+r.staff+' 人':'全人工 · 1 人',r.n,num(r.avg)+' 分',num(r.p90)+' 分',r.peak,r.late,tag(pct(r.late/(r.n||1)),r.late>.05*r.n?'warm':'')]))+
 '<p>超时按等待加处理时间计算。若无可行解，顶部显示人数上限下的结果。结果取决于日志到达密度和用时假设。</p></section>'
}
