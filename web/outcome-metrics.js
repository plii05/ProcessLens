// A tracked batch freezes scores and queue decisions at admission. Later changes
// to thresholds, models or task completion never rewrite that decision.
const OutcomeMetrics=(()=>{
 const tr=(zh,en)=>english?en:zh
 const divide=(a,b)=>b?a/b:null
 const bin=p=>Math.min(9,Math.floor(10*p))
 const known=r=>r.outcome==='late'||r.outcome==='ontime'
 const late=r=>r.outcome==='late'
 function coverage(rows){
  let count=0,delays=0
  for(const row of rows){
   if(known(row))count++
   if(late(row))delays++
  }
  return {total:rows.length,known:count,coverage:divide(count,rows.length),late:delays,lateRate:divide(delays,count)}
 }
 function decisions(rows,include,all){
  const group=coverage(rows.filter(include))
  const hits=group.late,falseAlarms=group.known-hits
  return {total:group.total,known:group.known,hits,falseAlarms,misses:all.late-hits,
   trueNegatives:all.ontime-falseAlarms,precision:divide(hits,group.known),
   recall:divide(hits,all.late),fpr:divide(falseAlarms,all.ontime)}
 }
 // Area under ROC via pairwise concordance. Each positive-negative tie counts half.
 function area(rows,key){
  const order=rows.slice().sort((a,b)=>a[key]-b[key])
  let negatives=0,wins=0
  for(let i=0;i<order.length;){
   let end=i,positives=0
   while(end<order.length&&order[end][key]===order[i][key]){
    if(late(order[end]))positives++
    end++
   }
   const tiedNegatives=end-i-positives
   wins+=positives*(negatives+tiedNegatives/2)
   negatives+=tiedNegatives
   i=end
  }
  return divide(wins,negatives*(order.length-negatives))
 }
 function quality(rows,key){
  const groups=Array.from({length:10},(_,index)=>({index,n:0,sum:0,late:0}))
  let squared=0,total=0,gap=0
  for(const r of rows){
   const p=r[key],y=+late(r),g=groups[bin(p)]
   total+=p;squared+=(p-y)**2
   g.n++;g.sum+=p;g.late+=y
  }
  const bins=groups.filter(g=>g.n).map(g=>{
   gap+=Math.abs(g.sum-g.late)
   return {index:g.index,n:g.n,mean:g.sum/g.n,observed:g.late/g.n}
  })
  return {mean:divide(total,rows.length),auc:area(rows,key),brier:divide(squared,rows.length),ece:divide(gap,rows.length),bins}
 }
 function drift(rows,reference){
  if(!rows.length||!Array.isArray(reference)||reference.length!==10||
     !reference.every(n=>Number.isFinite(n)&&n>=0))return null
  const n=reference.reduce((a,b)=>a+b,0)
  if(!n)return null
  const counts=Array(10).fill(0)
  for(const r of rows)counts[bin(r.raw)]++
  // Use the same half-count correction as the original unlabelled batch.
  return counts.reduce((sum,x,i)=>{
   const a=(x+.5)/(rows.length+5),b=(reference[i]+.5)/(n+5)
   return sum+(a-b)*Math.log(a/b)
  },0)
 }
 function evaluate(batch,model){
  const rows=batch.rows,groups={review:[],overflow:[],routine:[]}
  for(const r of rows){
   if(![r.raw,r.risk].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||!Object.hasOwn(groups,r.status))
    throw RangeError('Invalid saved prediction')
   groups[r.status].push(r)
  }
  const labels=rows.filter(known),all=coverage(rows)
  all.missing=all.total-all.known
  all.ontime=all.known-all.late
  const reference=model?.id&&model.id!==batch.model?null:model?.drift?.reference
  return {...all,groups:Object.fromEntries(Object.entries(groups).map(([k,list])=>[k,coverage(list)])),
   alert:decisions(rows,r=>r.status!=='routine',all),
   assigned:decisions(rows,r=>r.status==='review',all),
   completed:decisions(rows,r=>r.status==='review'&&r.task?.state==='done',all),
   raw:quality(labels,'raw'),selected:quality(labels,'risk'),psi:drift(rows,reference)}
 }
 const count=x=>x.toLocaleString('en-US')
 const pct=x=>x===null?'—':(100*x).toFixed(1)+'%'
 const decimal=x=>x===null?'—':x.toFixed(4)
 function view(batch,model){
  const m=evaluate(batch,model)
  const summary=[[tr('已回填 / 总数','Known / total'),count(m.known)+' / '+count(m.total)],
   [tr('已知逾期率','Observed late rate'),pct(m.lateRate)],
   [tr('名额不足漏掉的逾期','Known late over cap'),m.groups.overflow.known?count(m.groups.overflow.late):m.groups.overflow.total?'—':'0'],
   [tr('已分派召回率','Assigned recall'),pct(m.assigned.recall)]]
  const names=tr(['已分派','名额已满','常规跟踪'],['Assigned','Over cap','Routine'])
  const notes=[]
  if(!m.known)notes.push(tr('先回填实际结果。完成复核不会自动标记为按时。','Record actual outcomes first. Completing a review does not set the outcome.'))
  else if(m.missing)notes.push(tr('仍有 '+count(m.missing)+' 笔结果未知。只回填已复核的记录会造成偏差，请补齐其他组。',count(m.missing)+' outcomes are missing. Recording only reviewed cases can bias results. Include the other groups.'))
  if(m.known&&(!m.late||!m.ontime))notes.push(tr('目前只有一类结果，无法计算 AUC。','Only one outcome class is present. AUC is unavailable.'))
  if(m.known&&m.known<100)notes.push(tr('已知样本不足 100 笔，结果可能波动较大。','Fewer than 100 outcomes. Estimates may fluctuate.'))
  const header='<section>'+head(tr('实际结果评估','Outcome evaluation'),tag(tr('回填率 ','Coverage ')+pct(m.coverage),m.missing?'warm':'blue'))+
   '<div class="reviewStats">'+summary.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'+
   (notes.length?'<p class="riskWarn">'+notes.join(' ')+'</p>':'')+
   table(tr('分派结果|总数|已回填|缺失|回填率|已知逾期|逾期率','Decision|Total|Known|Missing|Coverage|Known late|Late rate'),
    ['review','overflow','routine'].map((k,i)=>{
     const g=m.groups[k]
     return [names[i],count(g.total),count(g.known),count(g.total-g.known),pct(g.coverage),count(g.late),pct(g.lateRate)]
    }))+
   '<p>PSI '+decimal(m.psi)+' · '+tr('全批原始分数与验证期分布比较，和回填进度无关。','All raw scores vs the validation period, regardless of outcome coverage.')+
   (m.total<100?tr(' 批次小，漂移值仅供参考。',' Small batch. Interpret drift cautiously.'):'')+'</p>'
  if(!m.known)return header+'</section>'
  const stageNames=tr(['达到阈值','获配名额','复核完成'],['Above or at threshold','Assigned','Review completed'])
  const stages=table(tr('覆盖阶段|总数|已回填|命中|误报|漏报|精确率|召回率|误报率',
    'Stage|Total|Known|Hits|False alarms|Misses|Precision|Recall|FPR'),
   [m.alert,m.assigned,m.completed].map((x,i)=>[stageNames[i],...[x.total,x.known,x.hits,x.falseAlarms,x.misses].map(count),
    pct(x.precision),pct(x.recall),pct(x.fpr)]))
  const scores=table(tr('评分|平均预测|实际逾期率|AUC|Brier|ECE','Score|Mean risk|Observed late|AUC|Brier|ECE'),
   [m.raw,m.selected].map((x,i)=>[i?tr('分派时采用','At assignment'):tr('原始概率','Raw'),pct(x.mean),pct(m.lateRate),decimal(x.auc),decimal(x.brier),pct(x.ece)]))
  const bins=table(tr('分派时风险|回填数|预测|实际|预测 / 实际','Risk at assignment|Known|Predicted|Observed|Pred. / obs.'),
   m.selected.bins.map(({index,n,mean,observed})=>[index*10+'–'+(index+1)*10+'%',count(n),pct(mean),pct(observed),
    '<div class="riskGap"><i style="width:'+100*mean+'%"></i><i style="width:'+100*observed+'%"></i></div>']))
  return header+'<h3 style="margin-top:18px">'+tr('从预警到复核','From alerts to reviews')+'</h3>'+stages+
   '<p>'+tr('仅用已回填记录计算命中和误报。漏报指该阶段未覆盖的已知逾期。误报率的分母为已知按时记录。复核完成只表示处理进度，无法据此推断避免了多少逾期。','Only known outcomes count toward performance. Misses are late cases outside each stage. FPR uses all known on-time cases as its denominator. Review completion measures progress and cannot establish how many delays were prevented.')+'</p>'+
   '<details><summary>'+tr('评分质量与校准分布','Score quality and calibration')+'</summary>'+scores+bins+
   '<p>'+tr('蓝条为平均预测，绿条为实际逾期率。Brier 和 ECE 越低越好。无有效分母的指标显示为破折号。','Blue shows mean risk and teal shows observed delays. Lower Brier and ECE indicate smaller errors. Undefined metrics appear as dashes.')+'</p></details></section>'
 }
 return {evaluate,view}
})()
