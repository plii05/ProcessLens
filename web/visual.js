const sections8=[['工作台',[17,27,25,26,18,12,15,21,4]],['流程分析',[0,16,1,13]],['模拟与决策',[20,22,23,24,19,2,7,14]],['自动化',[5,6,3]],['更多工具',[10,11,8,9]]]
const paths8=[
'M4 3h6v5H4zM14 16h6v5h-6zM4 16h6v5H4zM7 8v8m0-5h10v5',
'M4 20V5m0 15h17M8 16v-5m5 5V6m5 10v-3',
'M3 7h12m4 0h2M3 17h4m4 0h10M15 5h4v4h-4zM7 15h4v4H7z',
'M13 2L4 14h7l-1 8 10-13h-8z',
'M3 12a9 9 0 1 0 2-6L3 9m0-6v6h6m3-2v6l3 2',
'M3 3h6v6H3zM15 15h6v6h-6zM9 6h9v9M6 9v9h9',
'M3 5h7l2 3h9v12H3z',
'M12 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M4 21a8 7 0 0 1 16 0',
'M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM8 11l3 3 5-5',
'M9 14l6-6M8 10L5 13a4 4 0 0 0 6 6l3-3m2-2 3-3a4 4 0 0 0-6-6l-3 3',
'M4 4v16M4 8h15l-4-4m4 4-4 4M4 16h8',
'M3 4h18v13H9l-5 4V4m4 6h8',
'M3 4h18v16H3zM3 10h18m-12 0v10',
'M9 3h6m-5 0v7L4 20h16l-6-10V3M7 15h10',
'M5 5l7 8 7-8M7 12h10M7 16h10m-5-4v9',
'M3 4h18v16H3zM9 4v16M15 4v16',
'M3 6h13m-3-3 3 3-3 3M21 18H8m3-3-3 3 3 3',
'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
'M4 5h16M4 12h16M4 19h16',
'M5 9l7 7 7-7','M12 3v18M3 12h18',
'M5 4h14v17H5zM8 2v5m8-5v5M5 10h14',
'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
'M3 16l6-6 4 4 8-9m-6 0h6v6','M4 8h4V4M4 8a9 9 0 1 1 0 8m4-4h3l2-3 2 6 2-3h2','M4 4h7v6H4zM14 14h6v6h-6zM3 14h6v6H3zM8 10v2h9v2M6 12v2','M3 6h18M3 12h18M3 18h18M8 4v4M16 10v4M11 16v4','M4 4h16v16H4zM8 15v-3m4 3V8m4 7v-5','M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M6 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M16 4a3.5 3.5 0 0 1 0 6.5M18 14a5 5 0 0 1 3 4.5V20']
function glyph(i){return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths8[i]+'"/></svg>'}
let pages8=[0,0,0]
let folded=new Set([4]),trendMode=0,boardMode=0,taskMode=0
function menu8(){
 const pending=run?.rows.filter(isOpen).length,reviewPending=RiskDesk.openCount()
 return sections8.map(([n,items],j)=>{
 const open=!folded.has(j)||items.includes(page)
 return '<div class="navset"><button class="caption" aria-expanded="'+open+'" onclick="toggleSection('+j+')">'+n+glyph(19)+'</button><div '+(open?'':'hidden')+'>'+items.map(i=>'<button '+(page===i?'class="sel" aria-current="page"':'')+' onclick="go('+i+')">'+glyph(i===27?8:i===26?28:i===25?27:i===24?26:i===22?24:i===23?25:i===20?13:i===19?1:i===18?4:i)+tabs[i]+(i===15&&pending?'<em>'+pending+'</em>':i===21&&reviewPending?'<em>'+reviewPending+'</em>':'')+'</button>').join('')+'</div></div>'
 }).join('')
}
function toggleSection(j){
 const box=$('nav').children[j],b=box.firstElementChild,hide=!box.lastElementChild.hidden
 if(hide)folded.add(j);else folded.delete(j)
 box.lastElementChild.hidden=hide;b.setAttribute('aria-expanded',!hide)
}
function mobileNav(){document.body.classList.toggle('navopen')}
function switch8(items,active,fn){
 return '<div class="switch8">'+items.map((s,i)=>'<button aria-pressed="'+(i===active)+'" onclick="'+fn+'('+i+')">'+s+'</button>').join('')+'</div>'
}
function buckets8(list){
 const starts=list.map(x=>Math.floor(x.a[0].t/864e5)),lo=Math.min(...starts),hi=Math.max(...starts)
 const step=Math.ceil((hi-lo+1)/30)
 const bins=Array.from({length:Math.floor((hi-lo)/step)+1},(_,j)=>({day:lo+j*step,ids:[],sum:0}))
 starts.forEach((v,i)=>{const b=bins[Math.floor((v-lo)/step)];b.ids.push(i);b.sum+=list[i].h})
 return {bins,step,lo,hi}
}
const day8=n=>new Date(n*864e5).toISOString().slice(0,10)
function dayInfo(i){
 const {bins,step,hi}=buckets8(d.list),b=bins[i]
 popup(day8(b.day)+(step>1?' 至 '+day8(Math.min(hi,b.day+step-1)):''),'<p>按 UTC 开始时间 · '+b.ids.length+' 笔，显示历时最长的前 30 笔</p>'+table('编号|历时|末节点',b.ids.sort((a,b)=>d.list[b].h-d.list[a].h).slice(0,30).map(j=>[btn(esc(d.list[j].id),'trace('+j+')'),num(d.list[j].h)+' h',esc(d.list[j].a.at(-1).n)])))
}
function trend8(bins){
 const values=bins.map(b=>trendMode?(b.ids.length?b.sum/b.ids.length:null):b.ids.length)
 const tick=Math.max(1,Math.ceil(Math.max(...values)/4)),x=i=>bins.length===1?317:36+i*556/(bins.length-1),y=v=>182-40*v/tick
 let svg='',line='',start=null
 for(let i=0;i<=4;i++)svg+='<path d="M36 '+y(i*tick)+'H592" stroke="#e4eaf0" stroke-dasharray="4 4"/><text x="23" y="'+(y(i*tick)+4)+'" text-anchor="end">'+(i*tick)+'</text>'
 values.forEach((v,i)=>{
 if(v===null)return
 if(start===null)start=x(i)
 line+=(line?' L':'M')+x(i)+' '+y(v)
 if(values[i+1]==null){
 svg+='<path d="'+line+' V182 H'+start+' Z" fill="#e1f6f3"/><path d="'+line+'" fill="none" stroke="#008b80" stroke-width="2.6" stroke-linejoin="round"/>'
 start=null;line=''
 }
 })
 const span=Math.ceil(bins.length/7)
 values.forEach((v,i)=>{
 let b=bins[i],label=day8(b.day),w=556/Math.max(1,bins.length-1)
 if(i%span===0)svg+='<text x="'+x(i)+'" y="207" text-anchor="middle">'+label.slice(5).replace('-','/')+'</text>'
 if(v!=null)svg+='<g tabindex="0" role="button" onclick="dayInfo('+i+')" onkeydown="if(event.key===\'Enter\')dayInfo('+i+')"><title>'+label+' · '+(trendMode?num(v)+' h':v+' 笔')+'</title><rect x="'+Math.max(31,x(i)-w/2)+'" y="12" width="'+Math.min(w,594-Math.max(31,x(i)-w/2))+'" height="175" fill="transparent"/><circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.4" fill="white" stroke="#008b80" stroke-width="2"/></g>'
 })
 return '<svg class="trend8" viewBox="0 0 620 218" aria-label="流程开始时间趋势">'+svg+'</svg>'
}
function changeTrend(i){trendMode=i;render()}
function allocation8(rows){
 const parts=run?['自动归档','人工批准','待复核','已退回']:['自动归档','待复核']
 const colors=run?['#008b80','#72d2c7','#f0aa48','#cf6262']:['#008b80','#f0aa48']
 for(const status of ['在途','待确认'])if(rows.some(x=>x.status===status)){parts.push(status);colors.push('#75889c')}
 let pos=0,legend='',arc=''
 parts.forEach((s,i)=>{
 const count=rows.filter(x=>x.status===s).length,ratio=count/rows.length
 arc+='<circle cx="80" cy="80" r="64" fill="none" stroke="'+colors[i]+'" stroke-width="17" pathLength="100" stroke-dasharray="'+Math.max(0,ratio*100-(ratio===1?0:.6))+' 100" stroke-dashoffset="'+(-pos)+'"/>'
 pos+=ratio*100
 legend+='<div><i style="background:'+colors[i]+'"></i>'+(run?s:s==='自动归档'?'可自动归档':s==='待复核'?'需人工复核':s)+'<b>'+count+'</b><small>'+pct(ratio)+'</small></div>'
 })
 return '<section class="split8">'+head(run?'批次分流':'分流预览',btn(run?'查看记录 →':'调整规则 →',run?'go(4)':'go(2)'))+'<p>'+(run?'批次 #'+run.id+' · 当前状态':'按当前规则模拟，尚未执行')+'</p><div class="ring8"><svg viewBox="0 0 160 160" aria-hidden="true"><g transform="rotate(-90 80 80)">'+arc+'</g></svg><div><b>'+pct(rows.filter(x=>x.status==='自动归档').length/rows.length)+'</b><small>自动归档率</small></div></div><div class="legend8">'+legend+'</div></section>'
}
function dashboard(){
 const rows=run?run.rows:routing(),{bins,step,lo,hi}=buckets8(d.list)
 const cards=[['流程实例',d.list.length,d.rows.length+' 条事件',12,0],['平均历时',num(d.avg)+' h','P90 为 '+num(d.list.map(x=>x.h).sort((a,b)=>a-b)[Math.ceil(.9*d.list.length)-1])+' h',22,1],['重复活动率',pct(d.repeat/d.list.length),d.repeat+' 笔含重复活动',23,16],['流程变体',d.paths.length,d.ns.length+' 个活动节点',5,16]]
 return completionNotice()+'<div class="row homeTitle"><div><h1>流程总览</h1><p>'+esc(short(title,54))+'</p></div><div class="date8">'+glyph(21)+day8(lo)+'　–　'+day8(hi)+'</div></div>'+
 '<div class="decisionStrip"><div><b>'+(english?'What changes when the deadline moves?':'调整时限后，多少流程需要人工复核？')+'</b><p>'+(english?'Compare rules on this log or explore a separate historical dataset.':'用当前日志模拟分流，或打开独立的真实工单案例。')+'</p></div><div class="row">'+btn(english?'Simulate rules':'模拟分流','go(2)','primary')+btn(english?'Helpdesk study':'查看真实工单','go(18)','secondary')+btn(english?'Industry risk':'行业预测','go(20)','secondary')+btn(english?'Field experiments':'真实实验','go(24)','secondary')+btn(english?'Validate impact':'业务验证','ImpactDesk.open(0)','secondary')+btn(english?'Decision cases →':'决策案例 →','DecisionDesk.open(0)','secondary')+'</div></div>'+
 '<div class="kpis8">'+cards.map(([n,v,h,i,p])=>'<button onclick="go('+p+')"><span>'+n+'</span><i>'+glyph(i)+'</i><b>'+v+'</b><small>'+h+'</small></button>').join('')+'</div>'+
 '<div class="grid8"><section>'+head('流程趋势',switch8(['实例数','平均历时'],trendMode,'changeTrend'))+'<p>按开始时间统计 · UTC · '+(step===1?'每天':'每 '+step+' 天')+' · '+(trendMode?'小时':'笔')+'（点击数据点查看明细）</p>'+trend8(bins)+'</section>'+allocation8(rows)+'</div>'+
 '<div class="grid8"><section>'+head('耗时最长的流转',btn('瓶颈诊断 →','go(1)'))+'<p>按相邻活动的平均间隔排序</p><div class="rank8">'+(d.es.slice(0,5).map((e,i)=>'<button onclick="showEdge('+i+')"><span>'+esc(e.from+' → '+e.to)+'</span><i><em style="width:'+100*e.avg/(d.es[0].avg||1)+'%"></em></i><b>'+num(e.avg)+' h</b></button>').join('')||'<p>暂无相邻事件</p>')+'</div></section>'+
 '<section>'+head(run?'复核任务':'工作流操作',run?btn('任务看板 →','go(15)'):'')+'<div class="links8">'+(run?[[15,'未结事项',rows.filter(isOpen).length+' 笔'],[4,'批次详情','#'+run.id],[3,'重新执行','预览变化']]:[[0,'流程发现','查看路径'],[5,'工作流编排','配置会签'],[14,'收益测算','比较方案'],[3,'自动化执行','预览分流']]).map(([i,n,v])=>'<button onclick="go('+i+')">'+glyph(i)+n+'<small>'+v+'　›</small></button>').join('')+'</div></section></div>'
}
function modeBoard8(i){boardMode=i;render()}
function modeTasks8(i){taskMode=i;lanePage=0;render()}
function lanes8(result){
 const groups=[['待分配',0],['处理中',1],['已退回',2]]
 const lane=x=>x.status==='已退回'?2:x.task.owner?1:0
 return '<div class="lanes8">'+groups.map(([n,k])=>{
 const a=result.filter(({x})=>lane(x)===k)
 const last=Math.max(0,Math.ceil(a.length/5)-1)
 const at=pages8[k]=Math.min(last,Math.max(0,pages8[k]))
 const pager=last?'<div class="row paging8"><button class="tiny" aria-label="'+n+'上一页" '+(!at?'disabled':'')+' onclick="pages8['+k+']--;render()">‹</button><small>'+(at+1)+' / '+(last+1)+'</small><button class="tiny" aria-label="'+n+'下一页" '+(at===last?'disabled':'')+' onclick="pages8['+k+']++;render()">›</button></div>':''
 return '<div><h3>'+n+' <span>'+a.length+'</span></h3>'+pager+a.slice(at*5,at*5+5).map(({x,i})=>'<div class="ticket8"><div class="row"><b>'+esc(x.id)+'</b>'+tag(overdue(x)?'已超时':x.task.priority,overdue(x)||x.task.priority!=='普通'?'warm':'blue')+'</div><p>'+esc(x.reason)+'</p><small>'+esc(x.task.owner||x.team)+' · '+'截止 '+localTime(x.task.due).slice(5).replace('T',' ')+'</small><div class="row">'+btn('分配','taskEdit('+i+')','tiny')+btn('处理 →','trace('+i+')')+'</div></div>').join('')+(!a.length?'<p>暂无任务</p>':'')+'</div>'
 }).join('')+'</div>'
}
