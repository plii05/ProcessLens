// One operator, matched profiles, no external side effects. Scores are held until completion.
const ImpactABC=(()=>{
 const {tr,number,rate,points,section,note}=StudyUI
 const arms=['A','B','C'],planned=24
 const name=a=>({A:tr('A 人工判断','A Manual'),B:tr('B 信息辅助','B Summary'),C:tr('C 自动建议','C Recommendation')})[a]
 const names={start:['提交申请','Submitted'],check:['核对材料','Check documents'],budget:['核对预算','Check budget'],manager:['主管审批','Manager'],finance:['财务复核','Finance'],approved:['审批通过','Approved'],hold:['等待补件','Pending'],legal:['法务审核','Legal'],audit:['风险检查','Risk check'],cost:['成本核算','Costing'],dept:['部门会签','Department'],missing:['补充说明','Supplement']}
 const label=k=>tr(...names[k]),action=b=>b?tr('归档','Archive'):tr('复核','Review')
 const pick=n=>Math.floor(Math.random()*n)
 function shuffle(items){
  const a=items.slice()
  for(let i=a.length-1;i>0;i--){const j=pick(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a
 }
 function schedule(){
  const profiles=shuffle(['short','near','boundary','late','repeat','pending']),order=shuffle(arms)
  const batches=[['short','near','missing','late'],['boundary','repeat','pending','short']]
  const list=[]
  for(let round=0;round<3;round++){
   const pos=shuffle([0,1,2]),other=shuffle([3,4,5])
   for(let i=0;i<6;i++){
    const j=(i<3?pos:other)[i%3]
    list.push({arm:order[(j+round)%3],profiles:[profiles[j]]})
   }
  }
  for(let i=0;i<2;i++)for(let j=0;j<3;j++)list.push({arm:order[i?2-j:j],profiles:shuffle(batches[i])})
  return list
 }
 // Only event data enters the policy. Truth is assigned independently from the generator.
 function inspect(events){
  const x=mine(events.map(([k,t])=>['case',k,new Date(t).toISOString()])).list[0]
  const seq=x.a.map(e=>e.n),reasons=[]
  if(x.h>48)reasons.push('late')
  if(x.re)reasons.push('repeat')
  if(seq.at(-1)!=='approved')reasons.push('pending')
  if(!seq.includes('finance'))reasons.push('missing')
  return {minutes:Math.round(x.h*60),repeat:x.re,finance:seq.includes('finance'),end:seq.at(-1),reasons,recommend:reasons.length===0}
 }
 let plan=[],entries=[],live=null,serial=0,starts=[],interruptions=0,discardedMs=0
 const here=()=>page===27&&ImpactDesk.tab()===4
 const status=()=>!plan.length?'idle':live?'active':entries.length===planned?'complete':'ready'
 function task(profile,batch,arm){
  const seq=['start','check','budget',...(batch?['legal','cost','dept','audit']:[]),'manager','finance','approved']
  const duration={short:960+pick(1500),near:2840+pick(40),boundary:2880,late:2881+pick(45),repeat:1240+pick(1350),pending:1300+pick(1300),missing:1430+pick(1100)}[profile]
  if(profile==='pending')seq[seq.length-1]='hold'
  if(profile==='repeat')seq[seq.length-3]='check'
  if(profile==='missing')seq[seq.length-2]='missing'
  const start=starts.pop()
  const events=seq.map((n,i)=>[n,start+60000*Math.floor(duration*(i+(i&&i<seq.length-1?(pick(9)-4)/20:0))/(seq.length-1))])
  const features=arm==='A'?null:inspect(events)
  return {profile,events,expected:['short','near','boundary'].includes(profile),features,choice:batch&&arm==='C'&&features.recommend?true:null,opened:false,clicks:0}
 }
 function restore(){plan=[];entries=[];live=null;serial++;starts=[];interruptions=discardedMs=0}
 function refresh(){render();document.getElementById?.('abcPanel')?.scrollIntoView?.({block:'start'})}
 function start(){
  if(!here()||status()!=='idle'||document.hidden)return
  plan=schedule()
  starts=shuffle(Array.from({length:340},(_,i)=>Date.UTC(2026,0,i+1,8+pick(9),pick(60))))
  next()
 }
 function next(){
  if(!here()||status()!=='ready'||document.hidden||starts.length<4)return
  const slot=plan[entries.length],batch=slot.profiles.length>1,since=performance.now()
  live={arm:slot.arm,batch,id:++serial,since,items:slot.profiles.map(p=>task(p,batch,slot.arm))}
  refresh()
 }
 function leave(){if(live){discardedMs+=Math.max(0,performance.now()-live.since);live=null;interruptions++}}
 function pause(){if(live){leave();if(here())refresh()}}
 if(typeof window!=='undefined')for(const k of ['blur','pagehide'])window.addEventListener?.(k,pause)
 if(typeof document!=='undefined')document.addEventListener?.('visibilitychange',()=>{if(document.hidden)pause()})
 const valid=id=>here()&&live?.id===id&&!!live&&!document.hidden
 function opened(id,i){if(valid(id)&&live.items[i])live.items[i].opened=true}
 function choose(id,i,b){
  if(!valid(id)||typeof b!=='boolean'||!live.items[i])return
  const item=live.items[i];item.choice=b;item.clicks++
  if(!live.batch)return submit(id)
  const box=document.getElementById('abc'+i)
  box?.querySelectorAll('button').forEach((button,j)=>button.setAttribute('aria-pressed',String(b===(j===0))))
  const button=document.getElementById('abcSubmit')
  if(button){button.disabled=live.items.some(x=>x.choice===null);button.textContent=submitText()}
 }
 function submit(id){
  if(!valid(id)||live.items.some(x=>x.choice===null))return
  const ms=performance.now()-live.since
  if(!Number.isFinite(ms)||ms<=0)return
  entries.push({round:entries.length+1,arm:live.arm,batch:live.batch,ms,items:live.items.map(x=>({...x,correct:x.expected===x.choice}))})
  live=null;refresh()
 }
 function restart(){if(here()&&!live&&confirmUI(tr('确定清除此轮全部记录？','Discard the entire run?'))){restore();refresh()}}
 function summarize(batch){
  const values=arms.map(arm=>{
   const group=entries.filter(e=>e.arm===arm&&e.batch===batch),items=group.flatMap(e=>e.items),n=items.length
   const totalMs=group.reduce((s,e)=>s+e.ms,0),correct=items.filter(x=>x.correct).length
   return {arm,n,rounds:group.length,totalMs,msPerCase:totalMs/n,correct,accuracy:correct/n,
    falseArchive:items.filter(x=>x.choice&&!x.expected).length,unnecessaryReview:items.filter(x=>!x.choice&&x.expected).length,
    overrides:arm==='C'?items.filter(x=>x.features.recommend!==x.choice).length:null}
  })
  return values.map(v=>({...v,savedMs:values[0].msPerCase-v.msPerCase,reduction:1-v.msPerCase/values[0].msPerCase,accuracyDelta:v.accuracy-values[0].accuracy}))
 }
 function report(){
  const done=status()==='complete'
  return {version:'2.9.1',design:'ABC / single operator / synthetic approvals / local rules / no external actions',status:status(),completed:entries.length,planned,interruptions,discardedMs,
   single:done?summarize(false):null,batch:done?summarize(true):null,observations:done?JSON.parse(JSON.stringify(entries)):[]}
 }
 function download(){
  if(status()==='complete')save('processlens-abc.json',JSON.stringify({version:'2.9.1',generatedAt:new Date().toISOString(),abc:report()},null,2))
 }
 const rules=()=>tr('归档须同时满足四项：末项为审批通过、历时不超过 48 小时、活动无重复、包含财务复核。否则选复核。','Archive only if the final event is Approved, duration is at most 48 h, no step repeats and Finance appears. Otherwise review.')
 const summary=x=>Math.floor(x.minutes/60)+'h '+x.minutes%60+'m · '+(x.repeat?tr('有重复','Repeat'):tr('无重复','Unique'))+' · '+label(x.end)+' · '+(x.finance?tr('含财务复核','Finance present'):tr('缺财务复核','Finance missing'))
 const reasons={late:['超过 48 小时','Over 48 h'],repeat:['活动重复','Repeated step'],missing:['缺财务复核','Missing Finance'],pending:['末项未批准','Not approved']}
 function card(x,i){
  const {arm,id,batch}=live,f=x.features
  const raw='<div class="itEvents">'+x.events.map(([k,t],j)=>{
   const flag=arm==='C'&&((j===x.events.length-1&&(f.minutes>2880||k!=='approved'))||x.events.filter(e=>e[0]===k).length>1)
   return '<div class="'+(flag?'abcWarn':'')+'"><span>'+(j+1)+'</span><b>'+label(k)+'</b><time>'+new Date(t).toISOString().slice(5,16).replace('T',' ')+'</time></div>'
  }).join('')+'</div>'
  let info=''
  if(arm==='B')info='<div class="itAssist">'+summary(f)+'</div>'
  if(arm==='C'){
   const reason=f.recommend?tr('四项均通过','All four checks passed'):f.reasons.map(k=>tr(...reasons[k])).join(' · ')
   info='<div class="'+(f.recommend?'abcOk':'abcWarn')+'"><b>'+tr('建议','Suggested ')+action(f.recommend)+'</b>　'+reason+'</div>'
  }
  const buttons=[true,false].map(b=>'<button type="button" aria-pressed="'+(x.choice===b)+'" onclick="ImpactABC.choose('+id+','+i+','+b+')">'+(arm==='C'&&!batch&&b===f.recommend?tr('确认','Confirm '):'')+action(b)+'</button>').join('')
  return '<div class="abcCase" id="abc'+i+'">'+(batch?'<b>#0'+(i+1)+'</b>':'')+info+
   (arm==='C'?'<details ontoggle="if(this.open)ImpactABC.opened('+id+','+i+')"><summary>'+tr('展开原始记录','Inspect events')+'</summary>'+raw+'</details>':raw)+
   '<div class="itAnswer">'+buttons+'</div></div>'
 }
 function submitText(){
  const missing=live.items.filter(x=>x.choice===null).length
  return missing?tr('还有 '+missing+' 单待判断',missing+' pending'):tr('确认提交 4 单','Confirm all 4')
 }
 const restartBtn=()=>btn(tr('清除本轮','Clear run'),'ImpactABC.restart()','tiny')
 function results(batch){
  const rows=summarize(batch),[a,b,c]=rows
  const text=c.savedMs>0?tr('C 组每单节省 ','C saves per case '):tr('C 组每单增加 ','C adds per case ')
  return section(batch?tr('批量审核 · 每组 2 批 × 4 单','Batch · 2 × 4 per arm'):tr('单笔审核 · 每组 6 单','Single · 6 per arm'),
   note(text+number(Math.abs(c.savedMs)/1000,2)+tr(' 秒，正确率变化 ',' s. Accuracy change ')+points(c.accuracyDelta),c.falseArchive>a.falseArchive||c.accuracy<a.accuracy)+
   table(tr('方式|秒 / 单|较 A 节时|正确|误归档|多余复核','Arm|s / case|Time saved vs A|Correct|False archive|Excess review'),
    rows.map(v=>[name(v.arm),number(v.msPerCase/1000,2),v.arm==='A'?'—':rate(v.reduction,1),v.correct+'/'+v.n+' · '+rate(v.accuracy,1),v.falseArchive,v.unnecessaryReview])))
 }
 function view(){
  const wrap=s=>'<div id="abcPanel">'+s+'</div>'
  if(!plan.length)return wrap(section(tr('三组审核实验','Three-arm approval test'),
   '<p>'+tr('先做 18 道单笔判断，再做 6 批，每批 4 单。三种方式交替出现，题目难度配平。','Complete 18 single decisions followed by six batches of four. All arms cover matched difficulty profiles.')+'</p>'+
   '<div class="abcIntro">'+[tr('只看活动和时间','Events and times only'),tr('增加历时、重复、末项和财务摘要','Adds a computed summary'),tr('先看建议，可查看原文并改判','Inspect or override suggestions')].map((x,i)=>'<div><b>'+name(arms[i])+'</b><br>'+x+'</div>').join('')+'</div>'+
   note(rules())+'<p>'+tr('先读规则。单笔点选即提交。批量可改选，C 组自动勾选低风险单，异常须逐笔判断。题间休息不计时，切出窗口会换题。完成后请先导出再关闭。','Read the rule first. Single decisions submit immediately. In batches, C preselects low-risk cases and exceptions need individual decisions. Rest between rounds. Leaving interrupts the task. Export before closing.')+'</p>'+
   btn(tr('开始三组实验','Start ABC test'),'ImpactABC.start()','primary'),tag(tr('模拟审批 · 本地计时','Synthetic · local timing'),'blue')))
  if(live){
   const batch=live.batch
   return wrap(section(name(live.arm)+' · '+(batch?tr('批量','Batch'):tr('单笔','Single'))+' '+(entries.length+1)+' / '+planned,
    '<p class="itRules">'+rules()+'</p>'+(batch?note(live.arm==='C'?tr('低风险已预选，可修改。请逐笔处理剩余异常后提交。','Low risk preselected. Confirm exceptions individually.'):tr('每笔选择后，统一提交。','Choose for each case, then submit.')):'')+
    '<div class="'+(batch?'abcBatch':'')+'">'+live.items.map(card).join('')+'</div>'+
    (batch?'<button id="abcSubmit" class="primary" onclick="ImpactABC.submit('+live.id+')" '+(live.items.some(x=>x.choice===null)?'disabled':'')+'>'+submitText()+'</button>':'')+
    btn(tr('中断并换题','Replace round'),'ImpactABC.pause()','tiny'),tag(tr('计时中 · 月-日 时:分','Timed · MM-DD hh:mm'),'blue')))
  }
  if(entries.length===planned)return wrap(section(tr('实验完成','Experiment complete'),
   btn(tr('导出三组报告 JSON','Export ABC JSON'),'ImpactABC.download()','primary')+note(tr('单人模拟任务。节时为负表示更慢。请结合误归档解读，不能推算企业实际收益。','Synthetic single-user trial. Negative savings mean slower decisions. Check errors before drawing conclusions.'))+
   '<small>'+tr('中断次数 ','Interruptions ')+interruptions+' · '+tr('中断耗时未计入均值','Interrupted time excluded')+'</small>',restartBtn())+results(false)+results(true)+
   section(tr('逐笔核查','Audit decisions'),'<details><summary>'+tr('查看 42 笔判断','Inspect 42 decisions')+'</summary>'+table(tr('轮次|方式|序号|判断|标准|轮次秒数','Round|Arm|Case|Choice|Expected|Round seconds'),entries.flatMap(e=>e.items.map((x,i)=>[e.round,e.arm,i+1,action(x.choice),action(x.expected),i?'—':number(e.ms/1000,2)])))+'</details>'))
  return wrap(section(tr('已完成 ','Completed ')+entries.length+' / '+planned,note(tr('此时不计时。准备好再继续。','Clock stopped. Continue when ready.'))+
   (starts.length>=4?btn(entries.length===18?tr('进入批量审核','Start batches'):tr('开始下一轮','Next round'),'ImpactABC.next()','primary'):note(tr('备用题已用完，请重新开始。','Restart to replenish tasks.'))),restartBtn()))
 }
 return {start,next,choose,submit,pause,leave,restore,restart,report,view,opened,download,inspect}
})()
