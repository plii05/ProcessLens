const researchTabs=['剩余时间预测','异常检测','调度优化','A/B 实验']
const dispatchName={fifo:'先到先服务',due:'最早到期优先',short:'短任务优先'}
const defaults=()=>({step:2,alertQ:.5,z:3.5,base:1,cap:5,load:3,service:30,sla:90,target:5})
let settings=defaults(),rsTab=0,onPublic=false,rsResult,abValues,abStats,abSource,rsData,currentBatch=null
let publicCache
function resetResearch(){
 settings=defaults();rsTab=0;onPublic=false;rsResult=null;abValues=null;abStats=null;abSource=null;currentBatch=null
}
function fmtHours(v){return v<1?(v*60).toFixed(2)+' 分':v.toFixed(2)+' h'}
function noSample(){return '<section><h2>没有足够的可比历史</h2><p>至少需要 15 笔、8 笔在分界点前结束的历史和 3 笔分界后开始的实例。预测还要求所选步骤后有事件。可换到更早的步骤或使用公开样本。</p></section>'}
function dataCard(s,i){
 const details=s.brief||('发生'+s.redo+'时转人工，重点排查'+s.extra+'。')
 return '<section class="caseCard">'+head(s.title,tag(s.hours+' h','blue'))+'<p>'+details+'</p><div class="trail">'+s.seq.join(' › ')+'</div><small>'+(s.count||120)+' 笔模拟实例　·　'+s.team+'</small><div class="row">'+btn('下载 CSV','templateCSV('+i+')')+btn('查看模板','askTemplate('+i+')','tiny')+'</div></section>'
}
let comparisonCache
function showComparison(){
 if(!comparisonCache)comparisonCache=catalogue.map(s=>{
 const d=mine(makeCases(s)),r={...scenarioRules(s),steps:['end','hours','block'],docs:{},owners:{}}
 const plans=Lab.plan(d,r),f=Science.forecast(d,2,s.hours)
 return [s.title,d.list.length,plans.filter(x=>!x.reason).length,plans.filter(x=>x.first==='policy').length,f.test,f.baseMAE.toFixed(2),f.simpleMAE.toFixed(2),f.mae.toFixed(2)]
 })
 popup('跨场景回测','<p>使用各模板默认条件，第 2 步结束时预测。MAE 以小时计，比较时应考虑各业务时长差异。此处不会改动当前工作区。</p>'+table('场景|实例|归档|强制复核|测试|全局 MAE|活动 MAE|路径 MAE',comparisonCache)+btn('导出场景对照表','exportComparison()','primary'))
}
function exportComparison(){
 csvOut('scenario-comparison.csv',[['场景','实例','归档','强制复核','测试','全局 MAE (h)','活动 MAE (h)','路径 MAE (h)'],...comparisonCache])
}
function caseRoom(){
 const items=catalogue.map((s,i)=>({s,i})).sort((a,b)=>Number(!!b.s.weights)-Number(!!a.s.weights))
 return '<div class="banner"><div><small>业务模板库</small><h2>选择流程，查看可复现的业务案例</h2><p>11 个场景，2,520 笔模拟流程。加载前可先保留当前快照。</p></div>'+btn('跨场景回测','showComparison()','tiny')+'</div><div class="caseGrid">'+items.map(({s,i})=>dataCard(s,i)).join('')+'</div>'
}
function sceneBanner(){
 if(!currentBatch&&!rule.template)return ''
 const s=catalogue.find(x=>x.prefix===(currentBatch||rule.template))
 if(!s)return ''
 const n=routing().filter(r=>r.first==='policy').length
 return '<div class="banner"><div><small>'+s.team+'　·　当前时限 '+rule.hours+' 小时</small><h2>'+s.title+'</h2><p>'+(s.flag?'命中「'+s.flag+'」或缺少「'+s.seq.at(-2)+'」的 '+n+' 笔必须人工复核。':s.brief||'重点排查'+s.extra+'和'+s.redo+'。')+'</p></div>'+btn('查看预测','openResearch(0)','tiny')+'</div>'
}
function openResearch(i){rsTab=i;onPublic=false;go(13)}
function dataSwitch(){onPublic=!onPublic;settings.step=2;dirty();render()}
function selectResearch(i){rsTab=i;render()}
function research(){
 rsData=onPublic?(publicCache??=mine(publicRows())):d
 rsResult=null
 let can=rsTab<2
 return '<div class="aiTabs">'+researchTabs.map((x,i)=>btn(x,'selectResearch('+i+')',i===rsTab?'primary':'')).join('')+'</div>'+
 (can?'<div class="row sourceLine"><b>'+esc(onPublic?'pandas · GitHub Actions 公开快照':title)+'　·　'+rsData.list.length+' 笔</b>'+btn(onPublic?'返回工作区样本':'使用公开样本','dataSwitch()','tiny')+'</div>':'')+
 [prediction,anomalies,allocation,experimentPage][rsTab]()
}
function explainCut(x){
 return '<p>按开始时间排序，以第 70% 位置的时间为界。分界点为 '+new Date(x.cut).toISOString().slice(0,16).replace('T',' ')+' UTC。训练 '+x.train+' 笔，测试 '+x.test+' 笔，剔除跨界 '+x.purged+' 笔。'+(x.step?'只评估第 '+x.step+' 步后还有事件的轨迹，测试侧另排除 '+x.excluded+' 笔。':'')+'</p>'
}
function scienceTrace(i){
 const x=rsData.list[i]
 popup(x.id,table('活动|UTC 时间|距上一步',x.a.map((a,j)=>[esc(a.n),new Date(a.t).toISOString().slice(0,19).replace('T',' '),j?fmtHours((a.t-x.a[j-1].t)/36e5):'—'])))
}
function predictionsViz(f){
 const a=f.rows.slice(0,90),ymax=Math.max(.01,...a.map(x=>Math.max(x.pred,x.target)))
 const path=k=>a.map((x,i)=>(i?'L':'M')+(52+i*715/Math.max(a.length-1,1))+' '+(155-x[k]*132/ymax)).join(' ')
 return '<div class="chartLegend"><b>实际剩余历时</b><b>预测中位数</b><small>按开始时间展示前 '+a.length+' 笔</small></div><svg class="spark" role="img" aria-label="实际与预测剩余历时，单位小时" viewBox="0 0 780 176">'+[0,.5,1].map(t=>'<path stroke="#dce6ec" d="M52 '+(155-132*t)+' h715"/><text x="45" y="'+(159-132*t)+'" text-anchor="end" font-size="11" fill="#537080">'+(ymax*t).toFixed(2)+'</text>').join('')+'<path d="'+path('target')+'" fill="none" stroke="#829cc4" stroke-width="2"/><path d="'+path('pred')+'" fill="none" stroke="#008677" stroke-width="2.5"/></svg>'
}
function exportRecords(name,rows){
 if(!rows.length)return toast('没有可导出的记录')
 let keys=Object.keys(rows[0])
 csvOut(name,[keys,...rows.map(r=>keys.map(k=>r[k]??''))])
}
function prediction(){
 const max=Math.min(8,Math.max(1,...rsData.list.map(x=>x.a.length-1)))
 let step=Math.min(settings.step,max),deadline=onPublic?limit/60:rule.hours
 const f=rsResult=Science.forecast(rsData,step,deadline,settings.alertQ)
 const intro='<section>'+head('历史回测','<select aria-label="预测时点" onchange="settings.step=+this.value;render()">'+Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'" '+(step===i+1?'selected':'')+'>完成第 '+(i+1)+' 步时</option>').join('')+'</select>')+
 (onPublic?'<p>公开记录的第二步是工作流名称。最后更新时间近似运行结束时间。该快照来自单一仓库，跨项目应用需另行验证。</p>':'')+'<p>目标为到最后一条日志的剩余历时。请使用完整轨迹，未完结工单会低估结果。依次匹配活动前缀与历时分位组、相同前缀、当前活动、全局样本。每组至少 5 笔。</p>'+(f?explainCut(f):'')+'</section>'
 if(!f)return intro+noSample()
 const delta=f.baseMAE?1-f.mae/f.baseMAE:null
 return intro+metrics([['平均绝对误差',fmtHours(f.mae),'MAE · 越小越好',1],['全局中位数基线',fmtHours(f.baseMAE),delta===null?'基线误差为零':(delta>=0?'误差减少 ':'误差增加 ')+pct(Math.abs(delta)),2],['均方根误差',fmtHours(f.rmse),'RMSE · 关注较大误差',7],['区间覆盖率',pct(f.coverage),'训练组 P10 至 P90',4]])+
 '<section>'+head('预测与实测 · 小时',btn('导出预测明细',"exportRecords('forecast.csv',rsResult.rows)"))+predictionsViz(f)+
 '<h3>同一测试集的平均绝对误差</h3>'+
 [['全局中位数',f.baseMAE],['只按当前活动分组',f.simpleMAE],['路径与历时分组',f.mae]].map(([n,v],i)=>bar(n,fmtHours(v),v/(Math.max(f.mae,f.simpleMAE,f.baseMAE)||1),['#93aac5','#5578ae','#008877'][i])).join('')+
 '<p>按当前活动分组时，若历史不足 5 笔则回退至全局中位数。'+(Math.abs(f.simpleMAE-f.mae)<1e-8?'当前回测中，加入路径与历时没有进一步降低误差。':f.simpleMAE>f.mae?'加入路径与历时后，平均绝对误差减少 '+fmtHours(f.simpleMAE-f.mae)+'。':'只按当前活动分组的误差更低，差距为 '+fmtHours(f.mae-f.simpleMAE)+'。')+'</p>'+
 '<div class="block">'+head('超时预警对照','<select aria-label="预警分位数" onchange="settings.alertQ=+this.value;render()">'+f.warnings.map(t=>'<option value="'+t.q+'" '+(t.q===f.alertQ?'selected':'')+'>P'+t.q*100+'</option>').join('')+'</select>')+
 table('分位数|预警|命中|误报|漏报|召回率',f.warnings.map(t=>[t.q===f.alertQ?tag('P'+t.q*100):'P'+t.q*100,t.alerts,t.hits,t.falseAlarms,t.misses,f.trueLate?pct(t.hits/f.trueLate):'—']))+
 '总时限 '+fmtHours(deadline)+' · 预警 '+f.late+' 笔，其中命中 '+f.hits+' 笔，实际超时 '+f.trueLate+' 笔。<p>已用时间加所选历史分位数超过时限时预警。更高的分位数通常会增加误报。点预测及误差仍用中位数，区间为历史分布。</p></div>'+
 table('编号|当前步骤|预测|实际|绝对误差|样本来源', [...f.rows].sort((a,b)=>b.error-a.error).slice(0,10).map(x=>[btn(esc(x.id),'scienceTrace('+x.i+')'),esc(x.node),fmtHours(x.pred),fmtHours(x.target),fmtHours(x.error),esc(x.source)+' · '+x.n]))+'<p>展示绝对误差最大的 10 笔。CSV 中时长均以小时计。</p></section>'+
 '<section>'+head('试算一笔进行中实例')+'<p>选择已走过的 '+step+' 个节点并输入累计历时，仅使用训练集查找相似轨迹。</p><div class="controls">'+Array.from({length:step},(_,i)=>'<label>第 '+(i+1)+' 步<select id="at'+i+'">'+opts(rsData.ns.slice(0,150).map(x=>x.n),rsData.paths[0].seq[i])+'</select></label>').join('')+field('已用小时','passed',0,0,1e7)+btn('试算','estimateOne()','primary')+'</div><div id="estimated"></div></section>'
}
function estimateOne(){
 let h=$('#passed').valueAsNumber
 if(!Number.isFinite(h)||h<0)return toast('请输入非负时长')
 let a=rsResult.predict(Array.from({length:rsResult.step},(_,i)=>$('#at'+i).value),h)
 $('#estimated').innerHTML='<div class="block">预计还需 <b>'+fmtHours(a.pred)+'</b>　·　历史范围 '+fmtHours(a.lo)+' 至 '+fmtHours(a.hi)+'　·　'+a.source+' '+a.n+' 笔　P'+rsResult.alertQ*100+'　'+tag(a.late?'预计超时':'预计按时',a.late?'warm':'')+'</div>'
}
function truthFor(data){
 const s=templateFor(title)
 return data===d&&currentBatch===s?.prefix&&s?.weights?generated(s).labels:null
}
function anomalies(){
 const a=rsResult=Science.detect(rsData,settings.z,truthFor(rsData))
 let intro='<section>'+head('异常流转检测','<select aria-label="异常阈值" onchange="settings.z=+this.value;render()">'+[2,2.5,3,3.5,4,5,6].map(v=>'<option value="'+v+'" '+(v===settings.z?'selected':'')+'>阈值 '+v+'</option>').join('')+'</select>')+
 '<p>同一流转至少 5 个历史间隔才计算稳健分数。分数为间隔减去中位数，再除以 1.4826 倍中位绝对偏差、历史中位数的 5% 和 0.001 小时中的最大值。训练中未见的流转单独标出。</p>'+(a?explainCut(a):'')+'</section>'
 if(!a)return intro+noSample()
 const items=a.rows.filter(x=>x.flags.length)
 return intro+metrics([['异常实例',a.detected+' 笔','测试集占比 '+pct(a.detected/a.test),8],['出现新流转',items.filter(x=>x.flags.some(y=>!y.n)).length+' 笔','可能是新业务路径',0],['注入样本命中',a.labels===null?'无标签':a.tp+' / '+a.labels,'仅模拟样本有注入记录',4],['注入召回率',a.labels?pct(a.tp/a.labels):'—','按实例计算',1]])+
 '<section>'+head('排查清单',(!onPublic&&items.length?btn('加入下次复核 · '+items.length+' 笔','routeSignals()','primary'):'')+btn('导出全部检测结果','exportDetection()'))+'<p>按最高间隔分数展示前 25 笔。模拟标签包括人为延迟和缺步骤，正常变化也可能触发告警。未报警不代表流程合规。</p>'+
 (items.length?table('编号|流转|证据|实际间隔|历史中位数|分数|注入标签',items.slice(0,25).map(x=>{
 const f=[...x.flags].sort((a,b)=>(b.score||0)-(a.score||0))[0]
 return [btn(esc(x.id),'scienceTrace('+x.i+')'),esc(f.from+' › '+f.to),tag(f.kind,'warm'),fmtHours(f.h),f.n?fmtHours(f.center):'—',f.n?num(f.score):'—',x.label||'—']
 })):'<div class="block">当前阈值下未发现新流转或极端间隔。可降低阈值或加载带注入标签的新场景。</div>')+'</section>'
}
function exportDetection(){
 exportRecords('anomalies.csv',rsResult.rows.flatMap(x=>(x.flags.length?x.flags:[{}]).map(f=>({id:x.id,label:x.label,flagged:!!x.flags.length,from:f.from,to:f.to,hours:f.h,median:f.center,z:f.score,kind:f.kind}))))
}
const params=[['base','基准人数',1,12],['cap','最多人数',1,12],['service','复核分钟',1,1440],['sla','时限分钟',1,10080],['load','到达速度倍数',1,50],['target','超时率上限 %',0,100]]
function runAllocation(){
 const next={...settings}
 for(let [k,t,min,max] of params){
  let v=$('#par'+k).valueAsNumber
  if(!Number.isInteger(v)||v<min||v>max)return toast(t+'请填写 '+min+' 至 '+max+' 之间的整数')
  next[k]=v
 }
 if(next.base>next.cap)return toast('基准人数不能超过人数上限')
 settings=next;render()
}
function allocation(){
 const res=rsResult=Science.optimize(d,routing(),settings)
 let intro='<section>'+head('复核调度 · 同批任务回放',btn('调整工作流','go(5)'))+'<div class="controls">'+params.map(([k,t,min,max])=>field(t,'par'+k,settings[k],min,max)).join('')+btn('比较方案','runAllocation()','primary')+'</div><p>按当前规则重新分流，不修改运行记录。到达速度 1 倍表示原始日志，3 倍表示相邻到达间隔压缩为三分之一。各班组共用一个全天复核队列。</p></section>'
 if(!res)return intro+'<section>当前没有需要人工复核的实例。请调整规则。</section>'
 const {pick:b,baseline:a,plans,interval}=res
 return intro+metrics([['基准超时',a.late+' 笔',a.m+' 人 · 先到先服务',7],[b.pass?'达标方案':'无达标方案',b.m+' 人',dispatchName[b.policy]+(b.pass?'':' · 最少超时'),0],['候选超时',b.late+' 笔',pct(b.late/b.n)+' · 共 '+b.n+' 笔',8],['平均等待差',num(a.avg-b.avg)+' 分','基准减候选',1]])+
 '<section>'+head('人数与顺序对照',btn('导出方案表',"exportRecords('plans.csv',rsResult.plans)"))+
 '<p>先选达标的最少人数，再依次比较总超时、紧急超时和平均等待。没有达标方案时展示总超时最少的组合。</p>'+
 table('人数|调度策略|平均等待|P90 等待|总超时|紧急超时|超时率|选择',plans.map(r=>[r.m,dispatchName[r.policy],num(r.avg)+' 分',num(r.p90)+' 分',r.late,r.urgentLate,tag(pct(r.late/r.n),r.pass?'':'warm'),(r===a?'基准 ':'')+(r===b?'候选':'')]))+
 '<div class="block">'+head('同一任务的配对比较',btn('导出逐笔结果',"exportRecords('paired.csv',rsResult.pairs)"))+'<p>按原到达日分组重采样 500 次，等待差的 95% 区间为 '+(interval?num(interval[0])+' 至 '+num(interval[1])+' 分钟':'不可估计，少于 3 个到达日')+'。覆盖 '+res.days+' 天。同一批数据用于选方案和评估，该区间仅描述仿真波动。</p></div>'+
 '<p>任务在末事件到达。首项异常属于强制核验、末节点或材料问题时，完成时限为常规的 60%。重复活动增加 50% 服务时间，强制核验另乘 1.25。任务开始后不抢占。服务时间为假设值，请依据真实业务校准。</p></section>'
}
function trialExample(){
 abValues=Science.demoTrial();abStats=Science.experiment(abValues);abSource='内置模拟 · 随机分组';render()
}
async function loadTrial(el){
 const f=el.files[0];if(!f)return
 try{
  if(f.size>2000000)throw Error('文件不能超过 2 MB')
  const rows=csv(await f.text(),['unit_id','group','hours'])
  if(!el.isConnected)return
  const stats=Science.experiment(rows)
  abStats=stats;abSource=f.name;abValues=rows;render()
 }catch(e){toast(e.message);el.value=''}
}
function experimentPage(){
 const a=rsResult=abStats
 const intro='<section>'+head('两组独立样本 · 处理历时',btn('下载示例 CSV',"csvOut('ab-example.csv',[['unit_id','group','hours'],...Science.demoTrial()])"))+
 '<p>独立于当前流程日志。每个实验单元一行，CSV 表头为 unit_id,group,hours。组别 A 为对照，B 为实验。每组至少 5 笔，合计最多 10,000 笔。仅将随机分组、互不干扰的单元用于因果解释。</p><div class="controls"><label>导入实验 CSV<input type="file" accept=".csv" onchange="loadTrial(this)"></label>'+btn('运行模拟实验','trialExample()','primary')+'</div><p>实验明细只保留在当前页面内存中，切换日志或刷新会清空。导出的报告只含统计摘要。</p></section>'
 if(!a)return intro+'<section><h2>实验设计示例</h2><p>将 200 个独立工单随机等分，A 组使用原处理流程，B 组模拟减少 2.5 小时的处理步骤。用两组平均历时差检验效果。此示例仅演示方法。</p></section>'
 return intro+metrics([['对照组均值',a.a.toFixed(2)+' h',a.nA+' 个单元',4],['实验组均值',a.b.toFixed(2)+' h',a.nB+' 个单元',4],['差值 B − A',a.diff.toFixed(2)+' h','负值表示历时缩短',1],['双侧置换 p 值',a.p.toFixed(3),'999 次随机置换',2]])+
 '<section>'+head(esc(abSource),btn('导出统计结果',"save('ab-result.json',JSON.stringify({source:abSource,...abStats},null,2))"))+
 bar('A · 对照组',a.a.toFixed(2)+' h',a.a/(Math.max(a.a,a.b)||1),'#7898b6')+
 bar('B · 实验组',a.b.toFixed(2)+' h',a.b/(Math.max(a.a,a.b)||1),'#008877')+
 '<div class="block">平均历时差的 95% Bootstrap 区间为 '+a.interval[0].toFixed(2)+' 至 '+a.interval[1].toFixed(2)+' 小时。<p>两组内分别有放回抽样 999 次。双侧置换检验按绝对均值差计算，采用加一校正。'+(a.p<.05?'在 5% 水平拒绝两组标签可交换的零假设。':'现有样本未提供足够证据拒绝零假设。')+' 结果不能消除选择偏差、重复观测或共同队列的干扰。</p></div></section>'
}
function exportResearch(){
 if(!rsResult)return toast('请先运行分析或加载有效数据')
 let name=rsTab===3?abSource:rsTab<2&&onPublic?'pandas · GitHub Actions':title
 save('science.json',JSON.stringify({analysis:researchTabs[rsTab],name,settings,deadline_hours:rsTab<2&&onPublic?limit/60:rule.hours,results:rsResult},null,2))
}
