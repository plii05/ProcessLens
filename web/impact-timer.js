// On-device, within-operator timing. Tasks are synthetic. Only an explicit
// answer closes a measurement, and leaving a visible task discards its attempt.
const ImpactTimer=(()=>{
 const {tr,number,rate,points,section,stats,note}=StudyUI
 const size=12
 const labels={
  request:['提交申请','Submitted'],verify:['核对资料','Documents checked'],
  budget:['核对预算','Budget checked'],manager:['主管审批','Manager review'],
  finance:['财务复核','Finance review'],approved:['审批通过','Approved'],
  pending:['等待补件','Awaiting documents']
 }
 const t=pair=>pair[english?1:0]
 const group=arm=>arm==='manual'?tr('人工判断','Manual'):tr('系统辅助','Assisted')
 const action=x=>x?tr('可归档','Archive'):tr('需复核','Review')
 const seconds=x=>number(x/1000,2)+tr(' 秒',' s')
 const here=()=>typeof page!=='undefined'&&page===27&&ImpactDesk.tab()===1
 const pick=n=>Math.floor(Math.random()*n)
 function mix(items){
  const a=items.slice()
  for(let i=a.length-1;i>0;i--){
   const j=pick(i+1)
   ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
 }
 // Each difficulty profile occurs once per arm. Invert the first six
 // positions to keep the average ordinal position identical between arms.
 function schedule(){
  const profiles=mix(['short','near','boundary','late','repeat','pending'])
  const mask=mix([true,true,true,false,false,false])
  const second=profiles.slice()
  for(const mode of [true,false]){
   const slots=profiles.map((p,i)=>i).filter(i=>mask[i]===mode)
   // Rotate within each half-arm. Match each profile to the opposite method.
   const step=1+pick(2)
   slots.forEach((i,k)=>{second[i]=profiles[slots[(k+step)%3]]})
  }
  // If the sixth task returns immediately, swap with a same-mode peer.
  if(second[0]===profiles[5]){
   const j=mask.findIndex((m,i)=>i>0&&m===mask[0])
   ;[second[0],second[j]]=[second[j],second[0]]
  }
  return profiles.concat(second).map((profile,i)=>({
   profile,arm:(i<6?mask[i]:!mask[i-6])?'manual':'assisted'
  }))
 }
 const stamp=ms=>new Date(ms).toISOString().slice(5,16).replace('T',' ')
 function makeTask(slot){
  const {profile,arm}=slot
  const duration={short:1200+pick(800),near:2850+pick(30),boundary:2880,
   late:2881+pick(29),repeat:1800+pick(860),pending:1800+pick(860)}[profile]
  const names=['request','verify','budget','manager','finance','approved']
  if(profile==='repeat')names[4]='verify'
  if(profile==='pending')names[5]='pending'
  // Draw unique starts without replacement. Never reuse a discarded log.
  const start=starts.pop()
  const events=names.map((name,i)=>{
   const minute=i===0?0:i===5?duration:Math.floor(duration*(i*20-4+pick(9))/100)
   return [name,start+minute*60000]
  })
  // Independent generator labels, never derived from the assisted panel.
  const archive=['short','near','boundary'].includes(profile)
  let features=null
  if(arm==='assisted'){
   const x=mine(events.map(([name,ms])=>['log',name,new Date(ms).toISOString()])).list[0]
   features={minutes:Math.round(x.h*60),end:x.a.at(-1).n,repeated:x.re}
  }
  return {arm,profile,events,archive,features}
 }
 let plan=[],starts=[],observations=[],active=null,token=0,interruptions=0,discardedMs=0
 function restore(){
  plan=[];starts=[];observations=[];active=null;token++;interruptions=0;discardedMs=0
 }
 const status=()=>!plan.length?'idle':active?'active':observations.length===size?'complete':'ready'
 function refresh(){
  render()
  document.getElementById?.('itPanel')?.scrollIntoView?.({block:'nearest'})
 }
 function start(){
  if(!here()||plan.length||document.hidden)return
  plan=schedule()
  starts=mix(Array.from({length:330},(_,i)=>Date.UTC(2026,0,i+1,8+pick(9),pick(60))))
  next()
 }
 function next(){
  if(!here()||status()!=='ready'||document.hidden||!starts.length)return
  active={...makeTask(plan[observations.length]),token:++token,since:null}
  refresh()
  if(active)active.since=performance.now()
 }
 function leave(){
  if(!active)return
  if(active.since!==null)discardedMs+=Math.max(0,performance.now()-active.since)
  interruptions++;active=null
 }
 function pause(){
  if(!active)return
  leave()
  if(here())refresh()
 }
 function restart(){
  if(!here()||active||!confirmUI(tr('清除本轮计时和作答记录？','Clear this session and its answers?')))return
  restore();refresh()
 }
 function answer(id,archive){
  if(!here()||!active||id!==active.token||active.since===null||typeof archive!=='boolean')return
  if(document.hidden)return pause()
  const ms=performance.now()-active.since
  if(!Number.isFinite(ms)||ms<=0)return
  const {arm,profile,events,archive:expected}=active
  observations.push({position:observations.length+1,arm,profile,events,ms,archive,expected,correct:archive===expected})
  active=null
  refresh()
 }
 // No active time rolls forward from a previous workspace or a hidden tab.
 if(typeof document!=='undefined')document.addEventListener?.('visibilitychange',()=>{if(document.hidden)pause()})
 if(typeof window!=='undefined'){
  window.addEventListener?.('blur',pause)
  window.addEventListener?.('pagehide',pause)
 }
 function summary(arm){
  const rows=observations.filter(r=>r.arm===arm),n=rows.length
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b)
  const totalMs=times.reduce((s,v)=>s+v,0)
  const correct=rows.filter(r=>r.correct).length
  return {n,correct,accuracy:correct/n,totalMs,meanMs:totalMs/n,medianMs:(times[n/2]+times[n/2-1])/2,
   falseArchive:rows.filter(x=>!x.correct&&x.archive).length,
   unnecessaryReview:rows.filter(x=>!x.correct&&!x.archive).length}
 }
 function report(){
  const r={status:status(),planned:size,completed:observations.length,interruptions,discardedMs,
   manual:null,assisted:null,comparison:null,observations:[],
   scope:'Single-session browser timing on synthetic approvals. Self-administered and unverified. Interrupted attempts are excluded. No enterprise savings or independent participants.'}
  if(status()!=='complete')return r
  const a=summary('manual'),b=summary('assisted')
  r.manual=a;r.assisted=b
  r.comparison={savedMsPerTask:a.meanMs-b.meanMs,relativeReduction:1-b.meanMs/a.meanMs,
   accuracyDelta:b.accuracy-a.accuracy,moreFalseArchives:b.falseArchive>a.falseArchive,
   fasterPairs:observations.filter(x=>x.arm==='assisted'&&x.ms<observations.find(y=>y.arm==='manual'&&y.profile===x.profile).ms).length}
  r.observations=observations.map(x=>({...x,events:x.events.map(([event,ms])=>({event,at:new Date(ms).toISOString()}))}))
  return r
 }
 const rules=()=>tr('末项为「审批通过」、首尾相隔不超过 48 小时且活动无重复时才可归档。其余均需复核。',
  'Archive only when the last event is Approved, elapsed time is at most 48 hours and no activity repeats. Otherwise review.')
 function intro(){
  return section(tr('同一个人，比较两种审核方式','One operator, two review methods'),
   '<p>'+tr('用 12 份不同的模拟审批日志，比较你独立判断和使用 ProcessLens 辅助时的耗时与正确率。系统按难度配对，每种方式各 6 题，顺序随机平衡。','Compare your own speed and accuracy on 12 distinct synthetic approvals. Each method gets six cases, matched by difficulty in a randomized, balanced order.')+'</p>'+
   '<div class="itGuide">'+
   '<div><b>'+tr('人工判断','Manual')+'</b><p>'+tr('阅读活动和时间，独立核对归档条件。','Read events and timestamps and check the rules yourself.')+'</p></div>'+
   '<div><b>'+tr('系统辅助','Assisted')+'</b><p>'+tr('同样查看原始日志，另有系统计算的历时、重复和末项摘要。','Inspect the log plus elapsed time, repeat status and final event from ProcessLens.')+'</p></div></div>'+
   note(rules())+'<p>'+tr('点开始后计时，提交即停。题间可休息。中途离开会作废当前题并换题。只在本页保留本轮，刷新或切换工作区前请导出。','Timing starts with the task and stops on submission. Rest between tasks. Leaving an active task replaces it. Export before reloading or switching workspaces.')+'</p>'+
   btn(tr('开始 12 题计时','Start 12 timed tasks'),'ImpactTimer.start()','primary'),
   tag(tr('模拟题 · 现场计时','Synthetic tasks · Live timing'),'blue'))
 }
 function progress(){
  const n=observations.length
  return '<div class="itProgress"><progress aria-label="'+tr('已完成','Completed')+'" value="'+n+'" max="12"></progress><span>'+n+' / 12</span></div>'
 }
 function task(){
  const x=active,f=x.features
  const button=(v)=>'<button type="button" class="secondary" onclick="ImpactTimer.answer('+x.token+','+v+')">'+action(v)+'</button>'
  const hints=f?'<div class="itAssist"><span>'+tr('总历时','Elapsed')+' <b>'+Math.floor(f.minutes/60)+' h '+f.minutes%60+' min</b></span><span>'+
   tr('重复活动','Repeat')+' <b>'+ (f.repeated?tr('有','Yes'):tr('无','No'))+'</b></span><span>'+tr('末项','Final')+' <b>'+t(labels[f.end])+'</b></span></div>':''
  return section(tr('第 '+(observations.length+1)+' 题','Task '+(observations.length+1))+' · '+group(x.arm),
   progress()+'<p class="itRules">'+rules()+'</p>'+hints+
   '<div class="itEvents">'+x.events.map(([name,ms],i)=>'<div><span>'+(i+1)+'</span><b>'+t(labels[name])+'</b><time>'+stamp(ms)+'</time></div>').join('')+'</div>'+
   '<div class="itAnswer">'+button(true)+button(false)+'</div>'+
   '<div class="row"><small>'+tr('同年同一时区，月-日 时分','Same year and zone · MM-DD hh:mm')+'</small>'+
   btn(tr('中断并换题','Interrupt and replace'),'ImpactTimer.pause()','tiny')+'</div>',
   tag(tr('计时中','Timing'),'blue'))
 }
 const resetButton=()=>btn(tr('清除本轮','Clear session'),'ImpactTimer.restart()','tiny')
 function ready(){
  return section(tr('准备好再继续','Continue when ready'),progress()+
   '<p>'+tr('此刻不计时。全部完成后显示答案和两种方式的结果。','Timing is paused. Answers and comparisons appear after all tasks.')+'</p>'+
   (interruptions?note(tr('本轮已中断 '+interruptions+' 次。中断作答不计入均值，补题保持原难度和审核方式。','Interrupted attempts excluded from averages. Replacements keep the same difficulty and method. Interruptions so far '+interruptions),true):'')+
   (starts.length?btn(tr('开始下一题','Start next task'),'ImpactTimer.next()','primary'):note(tr('本轮已无备用题，请清除后重试。','No replacement tasks left. Clear this session to restart.'),true)),resetButton())
 }
 function result(){
  const r=report(),c=r.comparison
  const risk=c.accuracyDelta<0||c.moreFalseArchives
  const verdict=risk?tr('辅助组正确率下降或误归档增加。先检查错误，再考虑提速。','Assistance reduced accuracy or increased false archives. Inspect errors before prioritizing speed.'):
   c.savedMsPerTask>0?tr('本轮辅助判断更快。每组只有 6 题，无法确定质量是否稳定。','Assisted decisions were faster this time. Six tasks per method cannot establish stable quality.'):
   tr('本轮未观察到辅助判断提速。','No speed gain was observed for assistance this time.')
  return section(tr('本轮计时结果','Session results'),
   stats([[tr('人工每题均耗时','Manual mean'),seconds(r.manual.meanMs)],
    [tr('辅助每题均耗时','Assisted mean'),seconds(r.assisted.meanMs)],
    [tr('每题节省','Time saved per task'),seconds(c.savedMsPerTask),rate(c.relativeReduction,1)],
    [tr('正确率变化','Accuracy change'),points(c.accuracyDelta),tr('辅助减人工','Assisted minus manual')]])+
   note(verdict,risk)+
   table(tr('审核方式|正确|误归档|多余复核|中位耗时|总耗时','Method|Correct|False archive|Excess review|Median|Total'),
    ['manual','assisted'].map(arm=>{const a=r[arm];return [group(arm),a.correct+' / '+a.n+' ('+rate(a.accuracy,1)+')',a.falseArchive,a.unnecessaryReview,seconds(a.medianMs),seconds(a.totalMs)]}))+
   '<p>'+tr('6 对同难度题中，辅助更快 '+c.fasterPairs+' 对。中断 '+r.interruptions+' 次，另计 '+seconds(r.discardedMs)+'，不纳入均值。',
    'Assistance was faster in '+c.fasterPairs+' of 6 matched pairs. Interrupted attempts excluded from averages totaled '+r.interruptions+' and took '+seconds(r.discardedMs)+'.')+'</p>'+
   '<details><summary>'+tr('查看逐题记录','Inspect answers')+'</summary>'+
   table(tr('题号|方式|作答|标准答案|用时','Task|Method|Selected|Expected|Time'),observations.map(o=>[o.position,group(o.arm),action(o.archive),action(o.expected),seconds(o.ms)]))+'</details>'+
   '<p>'+tr('本次浏览器计时来自一位操作者和模拟任务。练习、分心和任务顺序都可能影响结果，不能据此确认企业节省。刷新前可导出本轮记录。','A single browser session on synthetic tasks is sensitive to practice, interruptions and order. Business savings remain unverified. Export this session before reloading.')+'</p>',resetButton())
 }
 function view(){
  return '<div id="itPanel">'+({idle:intro,active:task,ready,complete:result})[status()]()+'</div>'
 }
 return {view,report,start,next,pause,answer,leave,restore,restart}
})()
