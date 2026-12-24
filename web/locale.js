let english=false
try{english=localStorage.getItem('pl-lang')==='en'}catch{}
const extraUI={
'调整时限后，多少流程需要人工复核？':'What changes when the deadline moves?',
'用当前日志模拟分流，或打开独立的真实工单案例。':'Compare rules on this log or explore a separate historical dataset.',
'模拟分流':'Simulate rules','查看真实工单':'Helpdesk study',
'预览模型请求':'Preview model request','确认本次模型请求':'Review model request','发送并生成建议':'Send once and generate suggestions',
'已配置':'Configured','点击预览可核对外发字段。确认后才调用模型。':'Review the payload first. The model runs only after confirmation.',
'以下内容将发送至 OpenAI API，可能产生费用。请先去除敏感信息。每次点击只发起一次请求。':'The following data will go to OpenAI and may incur charges. Remove sensitive information before sending. One request per confirmation.',

 "提交报销": "Submit claim",
 "票据校验": "Validate receipt",
 "完成打款": "Payment issued",
 "补交发票": "Attach invoice",
 "大额审批": "High-value approval",
 "退回修改": "Return for changes",
 "申请退款": "Request refund",
 "核对订单": "Verify order",
 "退货验收": "Inspect return",
 "原路退款": "Refund to original account",
 "退款到账": "Refund received",
 "补交凭证": "Attach evidence",
 "平台介入": "Platform mediation",
 "退款驳回": "Refund declined",
 "提交准入": "Apply for onboarding",
 "资质核验": "Verify credentials",
 "样品评估": "Assess sample",
 "合同审核": "Review contract",
 "准入通过": "Approved",
 "法务复审": "Legal review",
 "准入驳回": "Application declined",
 "工单创建": "Open ticket",
 "问题分类": "Classify issue",
 "分派处理": "Assign ticket",
 "客户确认": "Customer confirmation",
 "工单关闭": "Close ticket",
 "再次跟进": "Follow up",
 "升级专家": "Escalate to specialist",
 "等待回复": "Await response",
 "需求确认": "Confirm requirements",
 "样例评估": "Review example",
 "批次交付": "Deliver batch",
 "抽样质检": "Sample inspection",
 "授权核验": "Verify rights",
 "验收入库": "Accept dataset",
 "专项复检": "Additional inspection",
 "数据返修": "Data rework",
 "授权缺失": "Missing authorization",
 "拒收": "Rejected",
 "需求登记": "Register request",
 "渠道核实": "Verify channel",
 "技术联调": "Integration test",
 "稳定性测试": "Stability test",
 "合规确认": "Compliance review",
 "接入完成": "Integration complete",
 "安全复审": "Security review",
 "重新联调": "Retest integration",
 "渠道待核实": "Unverified channel",
 "暂缓接入": "Integration on hold",
 "生产报工": "Report production",
 "首件检测": "First article inspection",
 "批次检验": "Batch inspection",
 "质量签核": "Quality sign-off",
 "成品入库": "Stock finished goods",
 "加严抽检": "Tighter sampling",
 "返工": "Rework",
 "检验超差": "Out of tolerance",
 "隔离待检": "Quarantine",
 "订单确认": "Confirm order",
 "库存分配": "Allocate stock",
 "拣货": "Pick items",
 "出库复核": "Dispatch check",
 "承运交接": "Carrier handoff",
 "签收": "Delivery confirmed",
 "跨仓调拨": "Warehouse transfer",
 "重新拣货": "Pick again",
 "温控异常": "Temperature exception",
 "故障报修": "Report fault",
 "派工": "Dispatch technician",
 "现场诊断": "On-site diagnosis",
 "维修作业": "Repair",
 "复机验收": "Restart check",
 "维修关闭": "Close repair",
 "等待备件": "Await parts",
 "二次检修": "Second repair",
 "安全项未通过": "Safety check failed",
 "停机待修": "Equipment offline",
 "签约交接": "Contract handoff",
 "需求调研": "Gather requirements",
 "环境配置": "Set up environment",
 "数据迁移": "Migrate data",
 "试运行": "Trial run",
 "上线确认": "Confirm launch",
 "客户变更": "Customer change",
 "重新迁移": "Repeat migration",
 "数据核验失败": "Data validation failed",
 "延期上线": "Launch delayed",
 "模型": "Model",
 "准入": "onboarding",
 "导出案例 MD": "Export study MD",
 "核对末节点": "Verify end activity",
 "检查历时": "Check duration",
 "拦截重复活动": "Flag repeats",
 "末节点为": "Final activity",
 "手动": "Manual",
 "末节点": "End activity",
 "恢复示例并清空当前执行记录？": "Restore the demo and clear current runs?",
 "替换该实例的现有材料分派？": "Replace the existing assignment for this case?",
 "移除下次执行的统计异常标记？历史批次不变。": "Clear anomaly flags for the next run? Past batches will stay unchanged.",
 "载入公开日志将替换当前日志、材料、定时和运行记录。继续？": "Replace the log, materials, schedule and runs with public data?",
 "恢复快照会替换当前工作区并取消定时。快照之后新增的预警批次、复核、回填、模型版本和干预实验也会被替换。继续吗？": "Replace this workspace and cancel scheduled runs? This also replaces risk batches, reviews, outcomes, models and trials added since the snapshot.",
 "删除此快照？": "Delete this snapshot?",
 "永久清除本机的 ProcessLens 工作区和全部快照，恢复示例？": "Permanently clear local ProcessLens workspaces and snapshots and restore the demo?",
 "请检查 CSV 表头": "Check CSV headers",
 "CSV 列名或映射重复": "Duplicate column names or mappings",
 "引号未闭合": "Unclosed CSV quote",
 "请使用有效的 UTF-8 CSV 文件": "Use a valid UTF-8 CSV file",
 "没有可导出的记录": "No records to export",
 "已恢复快照": "Snapshot restored",
 "快照保存失败，请检查存储空间": "Cannot save snapshot. Check available space.",
 "读取存档失败": "Cannot read snapshots",
 "请先删除一个旧快照": "Delete an older snapshot first",
 "需要允许浏览器本地存储": "Allow local storage in your browser",
 "关闭": "Close",
 "日期或时间无效": "Invalid date or time",
 "编号为空": "Missing ID",
 "活动为空": "Missing activity",
 "导入预检": "Import preview",
 "下载全部错误": "Download all errors",
 "重新选择": "Choose another file",
 "请修正后重新选择文件。当前工作区未改变。": "Correct errors and choose the file again. Workspace unchanged.",
 "确认后替换当前工作区、全部批次和定时任务。手动快照保留。": "This replaces the workspace, runs and schedule. Named snapshots are kept.",
 "仅保留编号、活动、时刻相同的第一条": "Keep only the first occurrence of each ID, activity and timestamp",
 "条事件": "events",
 "笔有效编号": "valid case IDs",
 "乱序": "out of order",
 "条": "rows",
 "无效": "Invalid",
 "乱序将按时间排列": "Events will be sorted by time",
 "条时间按本机时区解析": "timestamps use local time",
 "通用流程": "General workflow",
 "事件序号": "Event no.",
 "问题": "Issue",
 "前": "First",
 "已导入": "Imported",
 "笔已关联": "linked cases",
 "人配置": "staff",
 "分流": "Route",
 "人": "staff",
 "共": "Total",
 "保留已选项": "Keep selection",
 "个选项": "options",
 "小时": "hours",
 "笔": "cases"
,
'流程开始时间趋势':'Case start trend','已完成':'Completed','按开始时间统计':'By start time',
'模型迭代':'Model training','业务验证':'Impact validation','团队协作':'Team workspace','决策案例':'Decision cases','真实实验':'Field experiments','干预实验':'Intervention trial','预警复核':'Risk reviews','行业预测':'Industry risk','订单预警':'Delivery risk','工单案例':'Helpdesk study','默认工作区':'Default workspace','切换工作区':'Switch workspace','本机存档':'Snapshots','已保存到本机':'Saved locally','正在保存':'Saving','连接中':'Connecting','仅本次会话':'Session only','日志保存在本机':'Local storage','使用说明':'Help','打开导航':'Open navigation','关闭菜单':'Close menu','关闭':'Close','模拟数据':'simulated','预览变化':'Preview changes','查看记录':'View run','工作区样本':'Workspace data','返回工作区样本':'Return to workspace','新工作区名称':'Workspace name','创建并切换':'Create and switch','打开':'Open','新建快照':'Save snapshot','快照名称':'Snapshot name','历史快照':'Saved snapshots','恢复':'Restore','删除':'Delete','当前工作区':'Current workspace','清空所有本机工作区和快照':'Clear all workspaces and snapshots','还没有手动快照':'No snapshots yet',
'导入事件日志':'Import event log','预检文件':'Check file','恢复示例':'Reset demo','确认替换并导入':'Replace and import','重新选择':'Choose again','导入预检':'Import checks','下载全部错误':'Download errors','通用流程 · 自动识别末节点':'Generic · detect end event','应用业务规则（按活动名精确匹配）':'Business template (exact activity match)','载入模板':'Load scenario','活动关键词':'Activity','按活动筛选备选路径':'Filter by activity','任务检索':'Search tasks','编号、负责人或处理组':'ID, owner or team','处理组':'Team','状态筛选':'Status','搜索编号':'Search ID','搜索实例编号':'Search case ID','否':'No','间隔':'Delay','时间（UTC）':'Time (UTC)','已退回':'Returned','退回':'Return','批准归档':'Approve','转派':'Reassign','补正':'Correct','补正提交':'Resubmit','重新打开':'Reopen','复核':'Review','未分配':'Unassigned','处理中':'In progress','暂无任务':'No tasks','高':'High','紧急':'Urgent','负责人':'Owner','截止时间（本地）':'Due (local)','保存任务':'Save task','经办人':'Operator','处理说明或补正依据':'Decision notes or evidence','接收组（仅转派时填写）':'New team (reassignment only)','确认通过':'Sign off','已通过':'Signed','待补正':'Awaiting changes','移除':'Remove','出现重复':'Repeated event','缺少材料':'Missing documents','材料风险待复核':'Flagged document','上批未结':'Carried forward','统计异常待核查':'Statistical flag','会签':'Sign-off','截止':'Due','超时升级':'Overdue','分配任务':'Assign task','节点设置':'Node settings','已启用路径核对':'Path check enabled','全局':'Global','路径与历时':'Path + time','当前环节':'Current step','路径':'Path','预警分位数':'Alert quantile','加入下次复核':'Queue for review','活动重复':'Repeated activity','仅转派时填写':'For reassignment','末节点':'Last event','手动':'Manual','定时':'Scheduled','预览':'Preview','当前方案':'Current plan','模拟结果':'Simulation','仍需人工复核':'Manual review','预计释放工时':'Hours released','对应人工成本':'Labor value','基础复核建议人数':'Suggested staff','重复':'Repeat','处理说明':'Notes','导出变化清单':'Export changes','下载变化清单':'Download changes','本机工作区':'Local workspace','时间':'Time','成功':'Success','创建':'Created','多个工作区':'Workspaces','当前':'Current','下一页':'Next','上一页':'Previous','复核队列':'Review queue','批次':'Batch','自动分派':'Auto routing','待确认':'Pending','差异':'Gap','工作流结果':'Result','保留原分派':'Keep team','分派组':'Team','相似度':'Similarity','处置':'Decision','试算结果':'Estimate','时间（小时）':'Time (hours)','下载 JSON':'Download JSON','执行时间':'Run time','未结':'Open','历史批次':'Previous runs','完整记录':'Records','下载 CSV':'Download CSV','笔流程实例':'cases','条事件':'events','笔含重复活动':'with repeats','个活动节点':'activities','种活动':'activities','笔模拟实例':'simulated cases','笔实例':'cases','次失败':'failures','次新增会签':'additional approvals','次':'occurrences','种变体':'variants','笔可归档':'eligible','笔转人工':'for review','笔偏离':'deviations','种路径':'paths','种':'types','种活动':'activities','笔':'cases','小时':'h','分钟':'min','分':'min','人':'staff','批':'batches','组':'teams','多出':'Extra','缺少':'Missing','不超过':'Up to','为':'','阈值':'Threshold','实际间隔':'Actual gap','历史中位数':'Median','分数':'Score','证据':'Evidence','注入标签':'Injected label','无':'None','测试集占比':'Test share','误差减少':'MAE reduction','平均历时差':'Mean gap','偏离组':'Variants','参考组':'Reference','覆盖率':'Coverage','转人工':'Review','总时限':'Deadline','截止时间':'Due time','一致':'match','当前状态':'Current status','会签组':'Approvals','活动节点':'activities','节点':'node','操作说明':'Instructions','无可行解':'No feasible plan','执行流程':'Execution','无重复':'No repeats','推荐':'Recommended','天':'days','每天':'daily','请选择条件并填写未使用的组名，最多 6 组。':'Select criteria and enter a unique name. Up to six teams.','请填写经办人和处理说明':'Enter an operator and a note.','请先完成所有会签':'Complete all sign-offs first.'
}
const words=Object.assign(Object.create(null),englishUI,extraUI)
function translate9(s){
 const k=s.trim()
 if(!/[一-鿿]/.test(k))return s
 if(Object.hasOwn(words,k))return s.replace(k,words[k])
 if(k.startsWith('新建批次并'))return 'Re-evaluate closed cases and keep open reviews? '+(k.includes('最早')?'The oldest run will be removed. Export it first if needed.':'The last five runs are retained.')
 const patterns=[
 [/^CSV 引号位置错误 · (\d+)$/,'Misplaced CSV quote in record $1'],
 [/^CSV 数据行列数不符 · (\d+)$/,'Wrong number of columns in data row $1'],
 [/^将 (\d+) 笔异常加入/,'Flag $1 anomalies for review in the next run? Existing evidence will be updated.'],
 [/^漏掉 ([\d.]+%) 的失败$/,'Missed $1 of failures'],
 [/^总时限 ([\d.]+) h · 预警 (\d+) 笔，其中命中 (\d+) 笔，实际超时 (\d+) 笔。$/,'Deadline $1 h · $2 alerts · $3 hits · $4 breaches'],
 [/^未找到模板末节点「(.+)」，请核对活动名。$/,'Missing required final activity “$1”. Check activity names.'],
 [/^按开始时间统计/,'Start date · UTC · select a point for details'],
 [/^按开始时间排序/,'Chronological split at the 70th percentile. Overlapping cases excluded.'],
 [/^第 (\d+) 步$/,'Step $1'],[/^完成第 (\d+) 步时/,'After step $1'],
 [/^按每笔 (\d+) 分钟、复核期限 (\d+)/,'$1 minutes per case, $2 minute deadline. Excludes extra approvals.'],
 [/^每笔人工归档 ([\d.]+) 分钟，每小时 ¥ ([\d.]+)。/,'$1 min per case at CNY $2/h. Estimates assume the same mix and exclude misclassification losses.'],
 [/^扣除 (\d+) 次新增会签/,'After $1 sign-offs'],[/^当前剩余 (\d+) 笔未结/,'$1 open cases. Returned tickets may be corrected and resubmitted.'],
 [/^按 UTC 开始时间 · (\d+) 笔/,'$1 starts (UTC). Up to 30 longest cases.'],
 [/^会签组 (\d+) 个 · 新任务期限 ([\d.]+) 小时/,'$1 approval groups · $2 h for new tasks. Existing deadlines stay unchanged.'],
 [/^对比参考组平均历时 ([\d.]+)/,'Reference duration $1 h. Total gap is weighted by volume.'],
 [/^选择 UTF-8 CSV/,'UTF-8 CSV · 50,000 events, 8 MB maximum. Confirmation replaces the current log, assignments, schedule and run history.'],
 [/^无时区时/,'Timestamps without offsets use local time. One activity per row.'],
 [/^切换前自动保存/,'Switching saves the current project and cancels scheduled runs. Snapshots are shared locally.'],
 [/^自动保存当前日志/,'Logs, rules, decisions, tracked batches, models and trials are saved in this browser. Timers and drafts are not saved.'],
 [/^载入 (\d+) 笔模拟/,'Loading $1 simulated cases replaces the current log, rules, schedule and runs. Save a snapshot first.'],
 [/^选择已走过的 (\d+) 个节点/,'Select $1 observed steps and enter elapsed hours.'],
 [/^共 (\d+) 笔，按/,'$1 cases by status. Returned cases take precedence.'],
 [/^在下方填写经办人/,'Enter the operator and note before signing. Returns and reopens reset sign-offs.'],
 [/^业务场景可导入/,'Choose a scenario or upload a CSV. Explore paths, compare rules, run the workflow and review exceptions. Open the Helpdesk study for a real historical replay.'],
 [/^默认通过 IndexedDB/,'Data is local to this browser. Export reports before switching devices.'],
 [/^按原到达日/,'Paired bootstrap by arrival day · 500 resamples.'],
 [/^仅使用本机/,'Runs locally without model requests.']]
 for(const [p,v] of patterns)if(p.test(k))return k.match(p)[0].replace(p,v)
 return s.replace(/共 (\d+) 笔 · 第 (\d+) 页/g,'$1 cases · Page $2').replace(/第 (\d+) 页/g,'Page $1').replace(/[一-鿿]+/g,x=>words[x]??x)
}
const original9=new WeakMap(),attrs9=new WeakMap()
let observer9
function translateTree(root){
 if(!english||!root)return
 const nodes=[]
 if(root.nodeType===3)nodes.push(root)
 else{
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 while(w.nextNode())nodes.push(w.currentNode)
 }
 for(const n of nodes){
 const el=n.parentElement
 if(!el||el.closest('script,style,textarea,pre,[data-original],#spaceLabel')||!/[一-鿿]/.test(n.data))continue
 if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.value=el.value
 const label=translate9(n.data)
 if(label!==n.data){original9.set(n,n.data);n.data=label}
 }
 if(root.querySelectorAll)for(const el of root.querySelectorAll('[placeholder],[aria-label]'))for(const a of ['placeholder','aria-label'])if(el.hasAttribute(a)){
 const values=attrs9.get(el)||{}
 if(!values[a])values[a]=el.getAttribute(a)
 attrs9.set(el,values);el.setAttribute(a,translate9(values[a]))
 }
}
function lang9(){
 if(typeof document==='undefined'||!document.documentElement)return
 document.documentElement.lang=english?'en':'zh-CN'
 document.title='ProcessLens · '+(english?'Operations workspace':'流程工作台')
 $('#lang').textContent=english?'中文':'EN'
 if(english){
 translateTree(document.body)
 observer9=new MutationObserver(list=>{for(const m of list)for(const child of m.addedNodes)translateTree(child)})
 observer9.observe(document.body,{subtree:true,childList:true})
 }
}
function toggleLanguage(){
 if(page===27)ImpactDesk.leave()
 observer9?.disconnect()
 if(english){
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 while(walker.nextNode()){const n=walker.currentNode;if(original9.has(n))n.data=original9.get(n)}
 for(const el of document.querySelectorAll('[placeholder],[aria-label]'))for(const [k,v] of Object.entries(attrs9.get(el)||{}))el.setAttribute(k,v)
 }
 english=!english
 try{localStorage.setItem('pl-lang',english?'en':'zh')}catch{}
 if([11,17,18,19,20,21,22,23,24,25,26,27].includes(page))render()
 lang9()
}

function confirmUI(message){return confirm(english?translate9(message):message)}
