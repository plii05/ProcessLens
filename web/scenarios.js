const scenarios=[
 {title:'费用报销',prefix:'EX',seq:['提交报销','主管审批','票据校验','财务复核','完成打款'],redo:'补交发票',fail:'退回修改',hours:24,team:'财务组',extra:'大额审批',note:'发票抬头不符，金额 860 元，请补交正确票据。'},
 {title:'电商退款',prefix:'RF',seq:['申请退款','核对订单','退货验收','原路退款','退款到账'],redo:'补交凭证',fail:'退款驳回',hours:48,team:'运营组',extra:'平台介入',note:'退货验收发现包装破损，退款金额 329 元，等待客服确认。'},
 {title:'供应商准入',prefix:'VN',seq:['提交准入','资质核验','样品评估','合同审核','准入通过'],redo:'补交材料',fail:'准入驳回',hours:72,team:'合规组',extra:'法务复审',note:'供应商授权文件已过期，合同金额 5600 元，需重新核验。'},
 {title:'客户工单',prefix:'CS',seq:['工单创建','问题分类','分派处理','客户确认','工单关闭'],redo:'再次跟进',fail:'等待回复',hours:12,team:'运营组',extra:'升级专家',note:'客户反馈物流延迟，已等待三天，要求核实运单并回电。'}
]
const additions=[
 ['训练数据交付','DS','需求确认|样例评估|批次交付|抽样质检|授权核验|验收入库','数据返修','拒收','专项复检','授权缺失',96,'质检组',[.08,.34,.21,.09,.06],.22,.13,'字段缺失或重复率超标的批次需返修。缺少授权的批次即使入库也要复核。','供应商交付的 12 万条语音缺失授权文件，需重新提供。'],
 ['模型 API 准入','MA','需求登记|渠道核实|技术联调|稳定性测试|合规确认|接入完成','重新联调','暂缓接入','安全复审','渠道待核实',48,'合规组',[.12,.16,.28,.12,.05],.16,.22,'联调返工与渠道不明分别处理，跟踪测试耗时及接入风险。','服务渠道不明，授权证明缺失，需复核上游资质。'],
 ['生产质检','QC','生产报工|首件检测|批次检验|质量签核|成品入库','返工','隔离待检','加严抽检','检验超差',16,'质检组',[.14,.31,.17,.07],.27,.09,'对超差批次执行隔离复核，比较返工和加严抽检占用的工时。','抽检发现产品质量不合格，申请返工。'],
 ['仓储履约','WH','订单确认|库存分配|拣货|出库复核|承运交接|签收','重新拣货','拒收','跨仓调拨','温控异常',36,'物流组',[.06,.15,.08,.11,.4],.09,.24,'拆分仓内等待和在途时长，签收后仍要核查温控异常。','冷链运单温控异常，请复核运输记录。'],
 ['设备维修','MT','故障报修|派工|现场诊断|维修作业|复机验收|维修关闭','二次检修','停机待修','等待备件','安全项未通过',24,'质检组',[.04,.1,.32,.14,.04],.21,.29,'识别备件等待和二次检修，保留安全项未通过的工单。','复机验收安全项未通过，设备再次停机。'],
 ['企业客户上线','CSM','签约交接|需求调研|环境配置|数据迁移|试运行|上线确认','重新迁移','延期上线','客户变更','数据核验失败',168,'运营组',[.12,.17,.19,.19,.06],.14,.21,'追踪客户变更与迁移返工，核查上线前的数据完整性。','数据核验失败，客户要求重新迁移。']
]
for(const [title,prefix,path,redo,fail,extra,flag,hours,team,weights,rework,escalate,brief,note] of additions){
 const seq=path.split('|')
 scenarios.push({title,prefix,seq,redo,fail,extra,flag,hours,team,weights,rework,escalate,brief,note,count:300})
}
const procurement={title:'采购验收流程',prefix:'PO',seq:['采购申请','主管审批','确认订单','到货验收','完成入库'],hours:48,team:'物流组',count:240,redo:'补交材料',extra:'财务复核',brief:'核查订单到货时长与补交材料后的复验。'}
const catalogue=[procurement,...scenarios]
function generated(s){
 let seed=17
 for(let c of s.prefix)seed=seed*31+c.charCodeAt(0)
 function random(){seed=seed*16807%2147483647;return seed/2147483647}
 const rows=[],labels=[],n=s.seq.length
 for(let i=1;i<=s.count;i++){
  const id=s.prefix+'-'+(1000+i)
  let t=Date.UTC(2026,8,1)+Math.floor((i-1)/10)*86400000+Math.floor(random()*90)*60000
  const emit=(name,ratio)=>{t+=Math.round(ratio*s.hours*36e5);rows.push([id,name,new Date(t).toISOString()])}
  const difficult=random()<s.escalate,fail=random()<.075,redo=random()<s.rework,flag=random()<.045
  const speed=(.62+random()*.61)*(difficult?1.22:1)
  const slow=i%17===0,skip=i%29===0
  if(slow||skip)labels.push([id,slow?'长间隔':'缺少步骤'])
  emit(s.seq[0],0)
  for(let j=1;j<n;j++){
   if(j===n-2&&skip)continue
   if(j===2&&difficult)emit(s.extra,.07+random()*.14)
   if(j===n-1&&flag)emit(s.flag,.04)
   emit(j===n-1&&fail?s.fail:s.seq[j],s.weights[j-1]*speed*(.78+.44*random())+(slow&&j===2?1.55:0))
   if(j===2&&redo){emit(s.redo,.1+random()*.18);emit(s.seq[j],s.weights[j-1]*.6)}
  }
 }
 return {rows,labels}
}
function scenarioRules(s){
 return {template:s.prefix,end:s.seq.at(-1),hours:s.hours,block:true,min:6,cost:80,
  policy:s.flag?{flag:s.flag,required:s.seq.at(-2),owner:s.team}:null}
}

function makeCases(s){
 if(s.prefix==='PO')return typeof module==='undefined'?demo():require('./engine').demo()
 if(s.weights)return generated(s).rows
 const rows=[]
 const n=scenarios.findIndex(x=>x.prefix===s.prefix)+1
 for(let i=1;i<=120;i++){
  const id=s.prefix+'-'+(1000+i)
  let t=Date.UTC(2026,10,1)+Math.floor((i-1)/6)*86400000+(i%6)*300000
  const add=(name,h)=>{t+=Math.round(h*3600000);rows.push([id,name,new Date(t).toISOString()])}
  add(s.seq[0],0)
  add(s.seq[1],s.hours*.08)
  add(s.seq[2],s.hours*(.12+(i*(31+n*2)%(55+5*n))/100))
  if(i%(4+n)===0){add(s.redo,s.hours*.28);add(s.seq[2],s.hours*.14)}
  if(i%(6+n)===0)add(s.extra,s.hours*.35)
  add(s.seq[3],s.hours*.12)
  add(i%11?s.seq[4]:s.fail,s.hours*.09)
 }
 return rows
}
function templateFor(title){return catalogue.find(s=>title===s.title+' · 模拟数据')}
function plainRules(text,current,activities){
 // Normalize duration phrases before applying the existing rule grammar.
 const digits='零一二三四五六七八九'
 const normalized=text.replace(/两/g,'二').replace(/半小时/g,'30分钟').replace(/([零一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])(?=\s*(?:小时|天|分钟))/g,(_,v)=>{
  if(!v.includes('十'))return digits.indexOf(v)
  const [a,b]=v.split('十')
  return 10*(a?digits.indexOf(a):1)+(b?digits.indexOf(b):0)
 }).replace(/(\d+)天半/g,(_,v)=>(Number(v)+0.5)+'天')
 const change=normalized.match(/(?:改为|调整为|改成|缩至|延长至|设为)\s*(\d+(?:\.\d+)?)\s*(小时|天|分钟|h\b)/i)
 let hours=change||normalized.match(/(\d+(?:\.\d+)?)\s*(小时|天|分钟|h\b)/i)
 let team=['运营组','财务组','合规组','物流组','质检组','人工分拣'].find(k=>text.includes(k))
 let end=activities.find(x=>text.includes(x))
 let out={...current,clarify:false,summary:'本地解析仅支持明确的时限、活动名、复核条件和超时分派组。请核对规则后再应用。'}
 if(hours)out.hours=+hours[1]*(hours[2]==='天'?24:hours[2]==='分钟'?1/60:1)
 if(!change&&hours&&/(延长|增加|缩短|减少)\s*\d/.test(normalized))out.hours=current.hours+(/缩短|减少/.test(normalized)?-1:1)*out.hours
 if(!hours&&/(?:减少|缩短|减到|缩至)一半/.test(text)){out.hours=current.hours/2;hours=true}
 if(team)out.team=team
 if(end)out.end=end
 const checks=[['repeat','重复'],['standard','标准路径'],['material','材料核对']]
 for(let [key,k] of checks)if(text.includes(k))out[key]=!new RegExp('(关闭|不要求|忽略|取消|允许|不检查|禁用)'+k).test(text)
 if(!(out.hours>0&&out.hours<=8760)||(!hours&&!team&&!end&&!checks.some(x=>text.includes(x[1])))||/金额|预算|元以上|自动付款|转账|发送|删除|自动退款/.test(text)){
  out.clarify=true;out.summary='该要求需要进一步说明。请指定 0 至 8760 小时内的正时限、末节点、超时分派组，或启用重复检查、标准路径、材料核对。'
 }
 return out
}
if(typeof module!=='undefined')module.exports={catalogue,generated,scenarioRules,makeCases,scenarios,plainRules}
