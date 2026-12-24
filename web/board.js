const detailsOf=k=>({end:completionCaption(rule),hours:'不超过 '+rule.hours+' 小时',spec:'参考路径 '+(standard+1),block:'无重复活动',doc:'材料已确认'})[k]
function pickGate(k){selectedGate=k;render()}
function reorder(i){shiftGate(selectedGate,steps.indexOf(selectedGate)+i)}
function gateSwitch(k,on){
 setGate(k,on);selectedGate=on?k:steps[0];positions={};render()
}
function scaleCanvas(n){
 zoom=Math.min(1.4,Math.max(.6,Math.round((zoom+n)*10)/10));render()
}
function setRuleValue(k,val){
 if(k==='hours'&&(!val.trim()||!Number.isFinite(+val)||+val<0||+val>1e7))return toast('请输入有效时限')
 rule[k]=k==='hours'?+val:val;render()
}
function layout(){
 let p={start:[26,22],ok:[26,102+steps.length*86],review:[334,102+steps.length*86]}
 steps.forEach((k,i)=>p[k]=[26,102+i*86])
 return {...p,...positions}
}
function connectors(){
 const p=layout()
 let markup='<defs>'+['#168f80','#dc9046'].map((c,i)=>'<marker id="arrow'+i+'" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="'+c+'"/></marker>').join('')+'</defs>'
 function link(a,b,fail){
  let [x,y]=p[a],[u,v]=p[b],color=fail?'#dc9046':'#168f80'
  let curve
  if(fail){
   let from=x+218,to=u,mid=from+(to-from)*.48
   curve='M'+from+' '+(y+32)+' C'+mid+' '+(y+32)+' '+mid+' '+(v+32)+' '+(to-3)+' '+(v+32)
  }else{
   let h=(y+64+v)/2
   curve='M'+(x+109)+' '+(y+64)+' C'+(x+109)+' '+h+' '+(u+109)+' '+h+' '+(u+109)+' '+(v-2)
  }
  markup+='<path fill="none" d="'+curve+'" stroke="'+color+'" stroke-width="2" '+(fail?'stroke-dasharray="5 4"':'')+' marker-end="url(#arrow'+Number(fail)+')"/>'
 }
 let route=['start',...steps,'ok']
 route.slice(1).forEach((k,i)=>link(route[i],k,false))
 steps.forEach(k=>link(k,'review',true))
 return markup
}
function dragNode(e,k){
 if(e.button!==0)return
 const node=e.currentTarget,[x,y]=layout()[k],sx=e.clientX,sy=e.clientY
 node.setPointerCapture(e.pointerId)
 let moved=false
 node.onpointermove=ev=>{
 let dx=(ev.clientX-sx)/zoom,dy=(ev.clientY-sy)/zoom
 if(!moved&&Math.hypot(dx,dy)<4)return
 moved=true
 let u=Math.max(4,Math.min(354,x+dx)),v=Math.max(4,Math.min(steps.length*86+126,y+dy))
 positions[k]=[u,v];node.style.left=u+'px';node.style.top=v+'px'
 $('#wires').innerHTML=connectors()
 }
 node.onpointerup=node.onpointercancel=()=>{
  node.onpointermove=null
  if(moved){node.onclick=ev=>{ev.preventDefault();ev.stopPropagation()};setTimeout(()=>node.onclick=()=>pickGate(k),100);dirty()}
 }
}
function board(){
 if(!steps.includes(selectedGate))selectedGate=steps[0]
 let all=routing(),auto=all.filter(x=>!x.reason).length,p=layout(),height=steps.length*86+200
 const held=all.filter(x=>x.first==='completion').length,review=all.length-auto-held
 let k=selectedGate,i=steps.indexOf(k),exceptions=all.map((x,j)=>[x,j]).filter(([x])=>x.first===k)
 const card=(key,t,h,cl)=>'<button class="flowNode '+cl+'" style="left:'+p[key][0]+'px;top:'+p[key][1]+'px" '+(steps.includes(key)?'onpointerdown="dragNode(event,\''+key+'\')" onclick="pickGate(\''+key+'\')"':'disabled')+'><strong>'+esc(t)+'</strong><small>'+esc(short(h,22))+'</small></button>'
 const modes=completionNotice()+'<div class="row tools8">'+switch8(['分流画布','并行会签 · '+ctrl.groups.length,'定时触发'],boardMode,'modeBoard8')+(Lab.completionReady(rule)?tag(auto+' 笔可归档 · '+review+' 笔转人工'+(held?' · '+held+' 笔在途':'')):tag('待确认','warm'))+'</div>'
 if(boardMode===1)return modes+branchPanel()
 if(boardMode===2)return modes+(Lab.completionReady(rule)?scheduleCard():'')
 return modes+'<section class="boardOuter">'+head('规则与流向', '<div class="row">'+btn('−','scaleCanvas(-.1)','tiny')+'<b>'+Math.round(zoom*100)+'%</b>'+btn('＋','scaleCanvas(.1)','tiny')+btn('自动布局','positions={};zoom=1;render()','tiny')+'</div>')+
 '<div class="toolrow">'+['block','spec','doc'].map(key=>'<label class="toggle"><input type="checkbox" '+(steps.includes(key)?'checked':'')+' onchange="gateSwitch(\''+key+'\',this.checked)">'+Lab.gates[key]+'</label>').join('')+'</div>'+
 (rule.policy?'<div class="block">场景强制复核 · '+esc(rule.policy.flag)+' 或缺少 '+esc(rule.policy.required)+'，共 '+all.filter(x=>x.first==='policy').length+' 笔交由'+esc(rule.policy.owner)+'。</div>':'')+'<div class="boardGrid"><div class="boardScroll"><div style="width:'+580*zoom+'px;height:'+height*zoom+'px;margin:auto"><div class="sheet" style="height:'+height+'px;transform:scale('+zoom+')"><svg id="wires" width="580" height="'+height+'">'+connectors()+'</svg>'+
 card('start','读取日志',all.length+' 笔实例','source')+
 steps.map((key,j)=>card(key,'0'+(j+1)+'　'+Lab.gates[key],detailsOf(key),key===k?'activeGate':'')).join('')+
 card('ok','自动归档',auto+' 笔 · '+pct(auto/all.length),'accept')+card('review','人工复核',review+' 笔 · '+pct(review/all.length),'reject')+
 '<div class="keybox"> <b>━　通过，继续检查</b><br><span>┄　未通过，转人工</span></div></div></div></div>'+
 '<div class="inspector">'+head('节点设置',tag((i+1)+' / '+steps.length,'blue'))+'<h2>'+Lab.gates[k]+'</h2><p>拖动节点调整布局。通过下方按钮改变执行次序，首个异常决定分派组。</p><div class="toolrow"><button onclick="reorder(-1)" '+(!i?'disabled':'')+'>↑ 上移</button><button onclick="reorder(1)" '+(i===steps.length-1?'disabled':'')+'>↓ 下移</button></div>'+
 (k==='hours'?'<label>最长历时（小时）<input type="number" min="0" step="any" value="'+rule.hours+'" onchange="setRuleValue(\'hours\',this.value)"></label>':k==='end'&&rule.completion?btn('选择完成节点','go(2)'):k==='end'?select('要求的末节点',d.ns.map(x=>x.n),rule.end,"setRuleValue('end',this.value)"):k==='spec'?btn('选择参考路径 →','go(1)'):k==='doc'?btn('批量处理材料 →','go(10)'):'<p>出现相同活动则转人工。</p>')+
 select('异常分派组',['运营组',...Object.keys(Lab.teams),'人工分拣'],owners[k],"owners['"+k+"']=this.value;render()")+
 '<p>已关联的材料分派优先。已标记风险的材料始终转人工。</p><div class="block">'+head('首项异常',tag(exceptions.length+' 笔','warm'))+
 exceptions.slice(0,3).map(([x,j])=>'<div class="row">'+btn(esc(short(x.id,12)),'trace('+j+')')+'<small>'+esc(x.team)+'</small></div>').join('')+'</div>'+
 btn('查看执行流程 →','go(3)','primary')+'</div></div></section>'
}
function examples(){
 const notes=['付款凭证 发票 报销','质量不合格，包装破损','快递物流 运单查询 发货','供应商资质材料 合同 授权文件','请确认信息','物流延迟 查询发货']
 agentText=d.list.slice(0,6).map((x,i)=>x.id+' | '+notes[i]).join('\n');planNow()
}
function planNow(){
 try{proposal=Planner.prepare(d,config(),training,agentText,floor/100);render()}catch(e){proposal=null;render();toast(e.message)}
}
function invalidate(){proposal=null;document.querySelector('#auditPreview')?.remove();$('#planResult').innerHTML=planResult()}
function runAgent(){
 if(!proposal||!canRun(proposal.next))return
 if(run&&!confirmUI(replayMessage()))return
 const p=proposal
 agentLog={at:new Date().toISOString(),floor,items:p.selected,auto:p.auto,assigned:p.assigned,manual:p.manual}
 holds=p.next.holds;docs=p.next.docs;steps=p.next.steps;positions={};proposal=null;agentText=''
 commitRun(p.next,'自动分派助手')
}
function evidenceTable(items){
 return table('编号|分派组|相似度|处置|工作流结果',items.map(x=>[esc(x.id),esc(x.team),pct(x.score),tag(x.action,x.action==='人工确认'?'warm':''),esc((x.flag?"「"+x.flag+"」 ":"")+(x.reason||x.status))]))
}
function planResult(){
 if(!proposal)return '<section>'+head('执行计划',tag('等待预演','blue'))+'<p>先核对编号并识别文本，再检查现有分派和归档条件。</p>'+['匹配分派组','保留已有记录','将低相似度材料转人工','校验整批日志并生成记录'].map((x,i)=>'<div class="step">0'+(i+1)+'　'+x+'</div>').join('')+'</section>'
 const p=proposal
 return '<section>'+head('材料分派预演',tag(p.selected.length+' 份'))+bar('自动分派',p.assigned+' 份',p.assigned/p.selected.length,'#009884')+bar('人工确认',p.manual+' 份',p.manual/p.selected.length,'#e2933e')+'<p>其余 '+(p.selected.length-p.manual-p.assigned)+' 份沿用原分派。</p><div class="block"><h3>工作流将处理全部 '+p.total+' 笔</h3><p>归档 '+p.auto+' 笔，复核 '+(p.total-p.auto-p.held)+' 笔'+(p.held?'，在途 '+p.held+' 笔':'')+'。将启用材料核对，未关联材料的实例也会转人工。</p></div>'+btn('确认并执行整批','runAgent()','primary')+'</section>'
}
function agentPage(){
 if(!Lab.completionReady(rule))return completionNotice()
 return '<div class="pair"><section>'+head('批量材料',btn('填入 6 条示例','examples()'))+'<p>每行填写“实例编号 | 材料正文”，最多 200 行，每行正文不超过 1,000 字。</p><textarea style="margin-top:16px;height:185px" oninput="agentText=this.value;invalidate()" placeholder="PO-1201 | 发票抬头有误">'+esc(agentText)+'</textarea><label>最低相似度（%）<input type="number" min="16" max="100" value="'+floor+'" oninput="floor=this.valueAsNumber;invalidate()"></label><div class="row">'+btn('单条识别与纠正','go(6)')+btn('生成执行计划','planNow()','primary')+'</div></section><div id="planResult">'+planResult()+'</div></div>'+
 (proposal?'<section id="auditPreview">'+head('逐条核对',tag('未执行','warm'))+evidenceTable(proposal.selected)+'</section>':'')+
 (agentLog?'<section>'+head('最近一次助手执行',btn('导出决策记录','exportAgent()'))+'<p>'+new Date(agentLog.at).toLocaleString()+' · 相似度下限 '+agentLog.floor+'%</p>'+evidenceTable(agentLog.items)+'</section>':'')+
 '<p>本地近邻分类器使用内置样本与人工补充样本。前两组得分差小于 0.035 时转人工。风险词命中会保留给人工复核，关键词可能漏判或误报。相似度不是正确率。助手仅操作当前工作区，不会对外发送消息。</p>'
}
function exportAgent(){csvOut('agent-decisions.csv',[['case_id','team','score','runner_up','action','flag','status','reason'],...agentLog.items.map(x=>[x.id,x.team,x.score,x.next,x.action,x.flag,x.status,x.reason])])}
