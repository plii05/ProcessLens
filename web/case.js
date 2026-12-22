let studyHours=72,studyClean=true
const studyNow=()=>Study.analyze(studyClean,studyHours)
function caseCopy(r,en){
 const t=(a,b)=>en?b:a
 const p=r.policies[1],g=r.policies[0],hi=r.policies[3],other=Study.analyze(!r.clean,r.deadline)
 const excluded=r.testAll-r.earlyClosed-r.test
 const lift=r.mae-r.baseline
 const {low,high,days}=r.interval
 const ci='['+low.toFixed(2)+', '+high.toFixed(2)+'] h'
 const verdict=low<=0&&high>=0?t('区间包含 0，无法确定哪种方法误差更小。','The interval includes zero. Neither method has a clear advantage.'):low>0?t('区间整体高于 0，基线误差更小。','The baseline has lower error in this replay.'):t('区间整体低于 0，分组误差更小。','Grouping has lower error in this replay.')
 return [
 [t('业务问题','Question'),t('在工单出现第二条事件时，能否提前识别最终会超时的工单？只评估第二活动非 A6 且尚未超时的样本。以首个事件起 '+r.deadline+' 小时为假设时限。数据没有合同承诺、人员成本或干预结果。','At the second event, which tickets with a non-A6 second activity warrant review before a '+r.deadline+' h deadline? This is an illustrative target measured from the first event. Contract terms, costs and intervention outcomes are unavailable.')],
 [t('数据与清洗','Data quality'),t('意大利软件公司帮助台日志，2010–2012 年。活动已匿名化，全部工单最后一条为 A6，但去重后有 256 笔更早也出现 A6，不能据此判定结案。预测目标为第二条记录至最后一条记录的时长。保留原始顺序处理同秒事件，原时间没有时区，以统一时钟计算。13,710 条中 91 条在工单、活动、时刻上完全相同。切换去重方式后，测试样本为 '+other.test+' 笔，分组误差为 '+other.mae.toFixed(2)+' 小时。','Italian software help desk, 2010–2012. All traces end at A6, but 256 deduplicated traces also contain an earlier A6. We predict time to the final record, not verified resolution. Activity codes are anonymous. Ties retain file order. The clock lacks a time zone and is treated uniformly. Of 13,710 events, 91 duplicate a ticket, activity and timestamp. The alternate cleaning choice gives '+other.test+' eligible cases and '+other.mae.toFixed(2)+' h MAE.')],
 [t('时间切分','Temporal holdout'),t('按首事件排序，在 70% 位置切分（'+r.cut+'）。切点前结束 '+r.trainAll+' 笔，跨界剔除 '+r.purged+' 笔，切点后开始 '+r.testAll+' 笔。测试期排除缺少第二条记录或第二活动为 A6 的 '+r.earlyClosed+' 笔，再排除已达时限的 '+excluded+' 笔。最终训练 '+r.train+' 笔，测试 '+r.test+' 笔。','Split at the 70th percentile of start times ('+r.cut+'). '+r.trainAll+' ended before the cutoff, '+r.purged+' overlapped it and were removed, and '+r.testAll+' started at or after it. Exclude '+r.earlyClosed+' traces with no second event or A6 as their second event and '+excluded+' already at the deadline. Eligible train / test sizes are '+r.train+' / '+r.test+'.')],
 [t('预测方法','Prediction method'),t('基线使用训练集剩余时长中位数。分组方法按前两个活动和已用时长四分位匹配历史工单，少于 20 笔时依次回退到第二活动、全局。若已用时长加历史分位数超过时限则预警。另比较历史超时率至少 60% 的分组。','The baseline uses the training median remaining time. Match the first two activities and elapsed-time quartile, falling back to the second activity and then the full training set if fewer than 20 observations match. Alert when elapsed time plus the remaining-time quantile exceeds the deadline. Also test a historical breach rate of at least 60%.')],
 [t('运营判断','Operating decision'),t('按 '+days+' 个工单开始日配对重采样 2,000 次，分组减基线的 MAE 差值 95% 区间为 '+ci+'。','Paired bootstrap over '+days+' start dates, 2,000 draws. 95% interval for grouped minus baseline MAE is '+ci+'. ')+verdict+' '+t('分组预测的平均绝对误差比基线'+(lift>0?'高 ':'低 ')+Math.abs(lift).toFixed(2)+' 小时。分组 P50 需复核 '+p.alerts+' 笔，命中 '+p.hits+' 笔。基线需复核 '+g.alerts+' 笔，命中 '+g.hits+' 笔。P90 则需复核 '+hi.alerts+' 笔。此结果仅供回放，建议先并行记录预警，在新时间段验证，再随机分组测试人工跟进对超时率的影响。','Grouped MAE is '+Math.abs(lift).toFixed(2)+' h '+(lift>0?'higher':'lower')+' than baseline. Grouped P50 flags '+p.alerts+' tickets and catches '+p.hits+' breaches. The baseline flags '+g.alerts+' and catches '+g.hits+'. P90 flags '+hi.alerts+'. Log alerts in shadow mode and validate on a later period before randomizing follow-up to measure actual impact.')],
 [t('试点建议','Pilot design'),t('测试期共有 '+r.late+' 笔超过假设时限。分组 P50 漏掉 '+p.misses+' 笔，召回率 '+pct(p.recall)+'。'+(r.deadline===72?'与简单基线相比，多复核 6 笔只多命中 1 笔，暂不建议用分组策略替换基线。':'不同假设时限下的可评估工单不同，不能直接按命中量选择时限。')+'试点时，对符合条件的预警工单随机分配常规处理或提前跟进。以超时率为主指标，同时监测每百笔新增人工分钟和未预警工单的等待时间。','Of '+r.late+' breaches, grouped P50 misses '+p.misses+' (recall '+pct(p.recall)+'). '+(r.deadline===72?'Six additional reviews yield only one extra hit in aggregate. Retain the baseline for comparison. ':'Eligibility changes with the deadline. Do not choose a deadline by total hits alone. ')+'Randomize eligible alerts to usual care or early follow-up. Track breach rate, extra staff minutes per 100 tickets and waiting time for unflagged cases.')]
 ]
}
function studyNames(en){return en?['Global P50','Grouped P50','Grouped P75','Grouped P90','Historical rate ≥ 60%']:['全局 P50','分组 P50','分组 P75','分组 P90','历史超时率 ≥ 60%']}
function studyPage(){
 const r=studyNow(),t=(a,b)=>english?b:a,copy=caseCopy(r,english),names=studyNames(english),val=x=>x===null?'—':pct(x)
 const panel=i=>'<h3>'+copy[i][0]+'</h3><p>'+copy[i][1]+'</p>'
 return '<div class="banner"><div><small>HELPDESK　/　2010 – 2012</small><h2>'+t('工单超时预警能提前发现多少风险？','How many late tickets can we flag early?')+'</h2><p>'+copy[0][1]+'</p></div>'+btn(t('载入工作区','Load log'),'loadStudy()','tiny')+'</div>'+
 '<div class="toolrow">'+switch8(['24 h','48 h','72 h','120 h','168 h'],[24,48,72,120,168].indexOf(studyHours),'selectHours')+switch8([t('去重','Deduplicated'),t('原始','Original')],studyClean?0:1,'selectClean')+btn(t('逐笔预测 CSV','Predictions CSV'),"exportRecords(studyName()+'.csv',studyNow().rows)",'tiny')+btn(t('下载案例报告','Download report'),'studyReport()','tiny')+'</div>'+
 metrics([[t('真实工单','Tickets'),'3,804',r.events.toLocaleString('en')+t(' 条事件',' events'),4],[t('超时工单','Breaches'),r.late,r.test+t(' 笔测试样本',' test cases'),7],[t('基线误差','Baseline MAE'),r.baseline.toFixed(2)+' h','Global P50',1],[t('分组误差','Grouped MAE'),r.mae.toFixed(2)+' h',t('越低越好','Lower is better'),1]])+
 reviewPanel()+
 '<section>'+head(t('复核量与漏报','Review workload and misses'),tag(t('历史回测','Historical replay'),'blue'))+table(t('策略|预警|命中|误报|漏报|精确率|召回率','Policy|Alerts|Hits|False alarms|Misses|Precision|Recall'),r.policies.map((p,i)=>[names[i],p.alerts,p.hits,p.falseAlarms,p.misses,val(p.precision),val(p.recall)]))+'<div class="block">'+panel(4)+panel(5)+'</div></section>'+
 '<div class="pair"><section>'+panel(1)+'<a target="_blank" rel="noopener" href="https://doi.org/10.17632/39bp3vv62t.1">Verenich (2016) · Mendeley Data · MIT ↗</a><br>'+btn(t('查看授权','License'),"showLicense()")+'</section><section>'+panel(2)+panel(3)+'</section></div>'+
 '<section>'+head(t('分组 P50 漏报样本 · 按剩余时长排序','Longest missed cases · grouped P50'))+table(t('工单|第二活动|已用小时|预测剩余小时|实际剩余小时','Ticket|Second event|Elapsed (h)|Predicted (h)|Actual (h)'),r.rows.filter(x=>x.late&&!x.p50).sort((a,b)=>b.remaining-a.remaining).slice(0,8).map(x=>[btn(x.id,'studyTrace('+x.id+')'),x.second,num(x.elapsed),num(x.pred),num(x.remaining)]))+'</section>'
}
function selectHours(i){studyHours=[24,48,72,120,168][i];render()}
function selectClean(i){studyClean=!i;render()}
function studyTrace(id){
 const x=Study.log(studyClean).list.find(x=>+x.id===id)
 popup('Helpdesk · '+id,table(english?'Activity|Source time':'活动|原始时间',x.a.map(e=>[e.n,new Date(e.t).toISOString().slice(0,19).replace('T',' ')])))
}
function loadStudy(){
 if(!confirm(english?'Replace the active log, runs and schedule? Save a snapshot first if needed.':'载入工单将替换当前日志、批次及预约。需要保留时请先存档。确认载入？'))return
 reset(Study.log(studyClean).rows,'Helpdesk · '+(studyClean?'13,619':'13,710')+' events')
 rule.hours=studyHours;rule.end='A6';go(17)
}
function studyName(){return 'Helpdesk-'+studyHours+'h-'+(studyClean?'dedup':'raw')}
function studyReport(){
 const r=studyNow(),names=studyNames(english)
 save(studyName()+'.md',['# Helpdesk · '+r.deadline+' h · '+r.events+' events · '+(r.clean?'Deduplicated':'Original'),...caseCopy(r,english).map(([a,b])=>'## '+a+'\n\n'+b),'MAE (h) · Global '+r.baseline.toFixed(2)+' / Grouped '+r.mae.toFixed(2),[english?'| Policy | Alerts | Hits | False alarms | Misses | Precision | Recall |':'| 策略 | 预警 | 命中 | 误报 | 漏报 | 精确率 | 召回率 |','|---|---:|---:|---:|---:|---:|---:|',...r.policies.map((p,i)=>'| '+[names[i],p.alerts,p.hits,p.falseAlarms,p.misses,p.precision===null?'—':pct(p.precision),pct(p.recall)].join(' | ')+' |')].join('\n'),reviewReport(),'Verenich (2016), Helpdesk V1, MIT · https://doi.org/10.17632/39bp3vv62t.1'].join('\n\n'))
}
function showLicense(){popup('Helpdesk · MIT','<p>'+esc(helpLicense)+'</p>')}
