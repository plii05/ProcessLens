// Version registry. Only aggregate reports, fitted parameters and batch references
// are stored here. Source records live in the tracking workspace.
const ModelDesk=(()=>{
 const {tr,number,fixed,rate,domains,stamp,title,stats,note,box,section}=StudyUI
 const ids=Object.keys(domains)
 let versions=[],events=[],enabled={},industry='boston311',focus=null,demo=null,error=''
 const activeBatches=()=>RiskDesk.tracked().filter(b=>b.model===industry&&!b.trial)
 const pool=()=>versions.filter(v=>v.model.industry===industry)
 const selected=()=>demo||pool().find(v=>v.id===focus)||pool()[0]
 const find=id=>versions.find(v=>v.id===id)
 const revision=rows=>rows.reduce((n,r)=>n+r.outcomeHistory.length,0)
 const valid=v=>!!v&&v.sources.every(s=>{
  const b=RiskDesk.tracked().find(b=>b.id===s.batch)
  return b&&!b.trial&&b.model===v.model.industry&&b.rows.length===s.count&&revision(b.rows.filter(r=>r.start.slice(0,10)<=s.through))===s.revision
 })
 function active(id){
  const v=find(enabled[id])
  return v&&v.model.industry===id&&valid(v)?v:null
 }
 function snapshot(){return structuredClone({versions,events,enabled,industry,focus})}
 function restore(s){
  const x=structuredClone(s||{})
  versions=x.versions||[];events=x.events||[];enabled=x.enabled||{}
  industry=ids.includes(x.industry)?x.industry:'boston311'
  focus=x.focus||null;demo=null;error=''
 }
 function select(id){
  if(!ids.includes(id))return
  industry=id;demo=null;focus=null;error=''
  go(22)
 }
 function example(id=industry){
  if(!ids.includes(id))return
  industry=id;error='';demo=null
  try{
   const data=LearningData.batches(id)
   const fitted=LearningCore.train(data,{...LearningData.policy(id),scoreOnly:true})
   demo={id:'HISTORY',demo:true,...fitted,sourceCount:data.length}
  }catch(e){error=e.message}
  go(22)
 }
 // Include a complete prefix of days only. Never cherry-pick individual labels
 // or let later complete batches hide an earlier gap in outcome collection.
 function cohort(){
  const batches=activeBatches()
  let total=0,known=0,cut=null
  for(const b of batches)for(const r of b.rows){
   total++
   if(r.outcome)known++
   else if(!cut||r.start.slice(0,10)<cut)cut=r.start.slice(0,10)
  }
  const input=batches.slice().reverse().map(b=>({...b,rows:b.rows.filter(r=>!cut||r.start.slice(0,10)<cut)})).filter(b=>b.rows.length)
  const sources=input.map(x=>{
   const full=batches.find(b=>b.id===x.id)
   return {batch:x.id,count:full.rows.length,revision:revision(x.rows),used:x.rows.length,through:x.rows.at(-1).start.slice(0,10)}
  })
  return {total,known,cut,input,sources,used:sources.reduce((n,s)=>n+s.used,0),trials:RiskDesk.tracked().filter(b=>b.model===industry&&b.trial).length}
 }
 function train(){
  demo=null;error=''
  try{
   const {sources,input}=cohort(),reference=active(industry)
   if(!input.length)throw Error(tr('请先补齐最早一批记录的实际结果。','Complete outcomes for the earliest records first.'))
   const key=JSON.stringify(sources)
   const prior=pool().find(v=>JSON.stringify(v.sources)===key)
   if(prior){
    focus=prior.id;error=tr('数据未变，已打开对应版本。','No data changes. Showing the matching version.')
   }else{
    const options={...LearningData.policy(industry),active:reference?.model||null}
    const fitted=LearningCore.train(input,options)
    const v={...fitted,id:'L'+String(versions.length+1).padStart(3,'0'),created:new Date().toISOString(),sources,reference:reference?.id||null}
    versions.unshift(v);focus=v.id
   }
  }catch(e){error=e.message}
  render();persist()
 }
 function choose(n){
  demo=null;error='';focus=pool()[n]?.id||null;render()
 }
 function switchTo(id){
  if(id&&(!valid(find(id))||find(id).model.industry!==industry))return
  const from=enabled[industry]||null
  if(from===id)return
  if(!confirmUI(id?tr('启用本地并行评分？仅对测试期之后的新批次计算，原分派规则保持不变。','Enable parallel scoring for future batches after the test window? Routing stays unchanged.'):
    tr('停止为新批次计算并行评分？已保存的评分会保留。','Stop parallel scoring for new batches? Previously recorded scores are retained.')))return
  enabled[industry]=id
  events.push({at:new Date().toISOString(),industry,from,to:id})
  error='';render();persist()
 }
 function attach(batch){
  const v=active(batch.model)
  if(!v||!batch.rows.every(r=>r.start.slice(0,10)>v.model.lastTestDay))return
  const scores=batch.rows.map(r=>LearningCore.predict(v.model,r))
  batch.parallel={id:v.id,cut:v.model.lastTestDay}
  batch.rows.forEach((r,i)=>{r.parallel=scores[i]})
 }
 function compare(batch){
  if(!batch.parallel)return null
  const m=OutcomeMetrics.evaluate({rows:batch.rows.map(r=>({...r,risk:r.parallel}))})
  return {...batch.parallel,known:m.known,total:m.total,original:m.raw,parallel:m.selected}
 }
 function evidence(batch){
  const a=compare(batch)
  if(!a)return ''
  return section(tr('后续批次验证','Follow-up validation'),'<p>'+tr('同一批记录的原始评分与并行评分。分派策略未改动，指标只统计已回填记录。','Raw and parallel scores on the same cases. Routing is unchanged. Only known outcomes count.')+'</p>'+
   table(tr('评分|已知结果|平均风险|Brier ↓|AUC ↑|ECE ↓','Score|Known|Mean risk|Brier ↓|AUC ↑|ECE ↓'),[a.original,a.parallel].map((s,i)=>[i?esc(a.id):tr('原始模型','Raw model'),a.known+' / '+a.total,rate(s.mean),fixed(s.brier),fixed(s.auc),rate(s.ece)])),tag(tr('并行评分','Parallel scoring'),'blue'))
 }
 function sourcePanel(c){
  const v=active(industry)
  const help=tr('仅纳入同一行业、按日期连续回填完整的非实验记录。至少 10 个开始日，训练期至少 40 笔且每类至少 3 笔，测试期至少 20 笔，两期均需包含按时和逾期结果。','Use fully labeled days in order for one industry. At least 10 start days, 40 training (3 per class) and 20 test cases, with on-time and late cases in each period.')
  return section(tr('本机回填数据','Local outcomes'),
   stats([[tr('可用记录','Eligible'),number(c.used)],[tr('已回填 / 非实验记录','Known / non-trial'),number(c.known)+' / '+number(c.total)],
    [tr('可用批次','Eligible batches'),number(c.input.length)],[tr('排除实验批次','Trials excluded'),number(c.trials)]])+
   (c.cut?note(tr('从 ','From ')+c.cut+tr(' 起有结果未回填。该日及之后的记录暂不训练。',' outcomes are incomplete. This and later days are excluded.'),true):'')+
   '<p>'+help+'</p><div class="toolrow">'+
   (c.total?btn(tr('训练新版本','Train new version'),'ModelDesk.train()','primary')+btn(tr('返回回填','Review outcomes'),'ModelDesk.openOutcomes()','tiny'):
    btn(tr('导入行业数据','Import industry data'),'ModelDesk.startBatch()','secondary'))+
   (enabled[industry]?btn(tr('停止并行评分','Stop parallel scoring'),'ModelDesk.switchTo(null)','tiny'):'')+'</div>'+
   (enabled[industry]&&!v?note(tr('来源批次已更正或移除，并行评分已暂停。请重新训练或切换版本。','A source was corrected or removed. Parallel scoring paused. Retrain or select a version.'),true):''),
   tag(v?v.id+tr(' · 并行评分',' · Parallel'):tr('原分派规则','Original routing'),v?'blue':'quiet'))
 }
 function result(v){
  const {report:r,model:m}=v,delta=r.delta
  const names={improve:tr('概率误差下降','Lower probability error'),worse:tr('概率误差上升','Higher probability error'),uncertain:tr('差异尚不确定','Difference inconclusive'),limited:tr('样本有限','Limited evidence')}
  const labels=tr(['原始模型','原分派分数','并行版本','候选模型'],['Raw model','Saved scores','Parallel model','Candidate'])
  const variants=[r.raw,r.saved,r.active,r.candidate]
  const rows=variants.flatMap((s,i)=>!s||(i===1&&v.demo)?[]:[[i===3?'<b>'+labels[i]+'</b>':labels[i]+(i===2?' '+esc(v.reference):''),fixed(s.auc),fixed(s.brier),rate(s.ece),number(s.assigned),number(s.hits),number(s.misses),rate(s.precision),rate(s.recall)]])
  const stale=!v.demo&&!valid(v)
  const base=r.active||r.raw
  const hits=r.candidate.hits-base.hits,slots=r.candidate.assigned-base.assigned
  const signed=n=>(n>0?'+':'')+number(n)
  const compare=(a,b)=>'<div class="studyBars">'+[[tr('参考','Reference'),a],[tr('候选','Candidate'),b]].map(([k,s])=>'<div><small>'+k+'</small><i><b style="width:'+100*s/Math.max(.00001,a,b)+'%"></b></i><strong>'+fixed(s)+'</strong></div>').join('')+'</div>'
  return section((v.demo?tr('历史回放','Historical replay'):esc(v.id))+' · '+domains[r.industry],
   (v.demo?note(tr('公开历史数据使用按整百分点向下取整的分数，保留原始日序。日期和编号为合成值，仅用分数训练，不能启用为本地版本。','Public replay preserves day order with scores floored to whole percentages. Dates and IDs are synthetic. This score-only model cannot be activated.')):'')+
   (stale?note(tr('来源已变化，此版本仅供回溯。','Sources changed. This version is retained for audit only.'),true):'')+
   stats([[tr('训练记录','Training'),number(r.train.n),r.train.days+tr(' 天',' days')],[tr('测试记录','Test'),number(r.test.n),number(r.test.late)+tr(' 笔逾期',' late')],[tr('跨期剔除','Purged'),number(r.purged)],[tr('召回率变化','Recall change'),StudyUI.points(r.candidate.recall-base.recall)]])+
   '<div class="studySplit"><div>'+head('Brier ↓',tag(names[r.decision],r.decision==='improve'?'':'warm'))+compare(base.brier,r.candidate.brier)+'</div>'+
   box(tr('误差差值与 95% 区间','Error difference and 95% interval'),fixed(delta.brier,5)+'　['+fixed(delta.lo,5)+', '+fixed(delta.hi,5)+']<br>'+tr('候选减去参考版本，按开始日配对重采样。区间跨零时，改善证据不足。','Candidate minus reference, paired by start day. An interval spanning zero is inconclusive.'))+'</div>'+
   '<h3>'+tr('同一测试期的分派结果','Routing on the same holdout')+'</h3><p>'+tr('统一预警阈值 ','Shared threshold ')+r.threshold+'% · '+tr('每日名额 ','Daily slots ')+r.cap+' · '+tr('各方案独立按开始顺序分配。','Each policy independently replays arrival order.')+'</p>'+
   table(tr('方案|AUC ↑|Brier ↓|ECE ↓|分派|命中|遗漏|精确率|召回率','Method|AUC ↑|Brier ↓|ECE ↓|Assigned|Hits|Misses|Precision|Recall'),rows)+
   note(tr('相对参考版本，分派量变化 ','Compared with reference · Assigned ')+signed(slots)+tr(' 笔，命中逾期变化 ',' · Hits ')+signed(hits)+
    tr(' 笔。命中仅表示识别出历史逾期。',' cases. Hits count identified historical delays.'))+
   '<details><summary>'+tr('时间切分和模型系数','Time split and coefficients')+'</summary>'+
   (v.demo?'':'<p>'+esc(r.train.from)+' → '+esc(r.train.to)+'　/　'+esc(r.test.from)+' → '+esc(r.test.to)+'</p>')+
   '<p>'+tr('按开始日切分，后约 30% 留出测试。比较已启用版本时，仅采用其测试期之后的新日期。剔除截止日进入测试期的训练样本。','Hold out the last ~30% of start days, restricted to fresh days when comparing with a parallel version. Training deadlines must precede the holdout.')+'</p>'+
   table(tr('特征|标准化系数','Feature|Standardized coefficient'),['intercept',...m.features].map((k,i)=>[esc(k),fixed(m.weights[i],5)]))+'</details>'+
   '<div class="toolrow">'+btn(tr('导出模型与评估','Export model and evaluation'),'ModelDesk.report()','secondary')+
   (!v.demo&&!stale&&enabled[industry]!==v.id?btn(tr('启用并行评分','Enable parallel scoring'),"ModelDesk.switchTo('"+v.id+"')",'primary'):'')+
   (v.demo?btn(tr('使用本机数据','Use local outcomes'),'ModelDesk.choose(0)','tiny'):'')+'</div>',tag(v.demo?tr('历史数据 · 仅演示','Historical · demo'):tr('本机模型','Local model'),'blue'))
 }
 function history(){
  if(!pool().length)return ''
  const rows=pool().map((v,i)=>[esc(v.id),stamp(v.created),number(v.report.train.n),number(v.report.test.n),fixed(v.report.candidate.brier),
    !valid(v)?tag(tr('来源已变更','Stale'),'warm'):enabled[industry]===v.id?tag(tr('并行评分','Parallel')):tr('已存档','Saved'),
    btn(tr('查看对比','Inspect'),'ModelDesk.choose('+i+')','tiny')])
  const log=events.filter(e=>e.industry===industry)
  return section(tr('版本记录','Version history'),table(tr('版本|训练时间|训练数|测试数|Brier|状态|操作','Version|Created|Train|Test|Brier|Status|Action'),rows)+
   '<p>'+tr('打开旧版本即可切回。仅在其测试期之后的新跟踪批次保留并行分数。已保存任务及原分派规则不变。','Open a saved version to switch back. Parallel scores only apply to new batches after its holdout. Saved tasks and routing stay unchanged.')+'</p>'+
   (log.length?'<details><summary>'+tr('切换记录','Switch history')+'</summary>'+table(tr('时间|原版本|新版本','Time|Previous|New'),log.slice().reverse().map(e=>[stamp(e.at),e.from||'—',e.to||'—']))+'</details>':''))
 }
 function view(){
  const v=selected(),c=cohort()
  return title(tr('模型迭代','Model training'),tr('用实际回填结果训练逻辑回归模型，在后续日期检验预测和分派质量。','Refit logistic regression on observed outcomes and compare predictions and routing on later days.'),btn(tr('干预实验 →','Intervention trial →'),'go(23)','tiny'))+
   '<section class="riskPanel"><div class="riskChoices">'+ids.map(id=>btn(domains[id],"ModelDesk.select('"+id+"')",id===industry?'primary':'')).join('')+'</div>'+
   '<div class="row studyExample"><small>'+tr('用公开历史分数复现训练与对照，演示不会写入版本库。','Replay training from public scores without saving a version.')+'</small>'+btn(tr('运行历史回放','Run historical replay'),'ModelDesk.example()',v?'tiny':'primary')+'</div></section>'+
   (error?note(esc(error),true):'')+(v?result(v):'')+sourcePanel(c)+history()
 }
 function report(){
  const v=selected()
  if(v)save(industry+'-'+v.id+'.json',JSON.stringify({version:'2.7.5',...v,sourceChanged:!v.demo&&!valid(v),parallel:!v.demo&&active(industry)?.id===v.id,
   scope:v.demo?'Rounded historical scores with synthetic timestamps. Research only.':'Local L2 logistic regression. No raw cases. Evaluation is observational.',
   switches:v.demo?[]:events.filter(e=>e.industry===industry)},null,2))
 }
 function openOutcomes(){
  const a=activeBatches()
  const first=cohort().cut
  const b=a.find(v=>v.rows.some(r=>!r.outcome&&r.start.slice(0,10)===first))||a[0]
  if(b){RiskDesk.openBatch(b.id);RiskDesk.show(1)}
 }
 function startBatch(){RiskDesk.batchPage();Industries.select(['boston311','scms','olist'].indexOf(industry))}
 return {view,openOutcomes,select,example,train,choose,report,selected,restore,snapshot,switchTo,active,attach,compare,evidence,startBatch}
})()
