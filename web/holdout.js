// PL100-B. Fixed before the first live run. No imported logs or labels in requests.
const holdout100=(()=>{
 const rows=[]
 function add(task,input,expected){
  const n=1+rows.filter(r=>r.task===task).length
  rows.push({id:task[0].toUpperCase()+String(n).padStart(2,'0'),task,input,expected})
 }
 const cases=[
  ['财务组','IV','银行回单与发票金额存在差异','账款已核销，凭证齐全','申请开票的税号少了一位','汇款账户错误，需更正','invoice payment failed'],
  ['运营组','MB','积分兑换失败，客户投诉','活动权益已补发，工单办结','老用户换绑手机号后积分不见了','促销码过期，用户要求申诉','customer complaint unresolved'],
  ['质检组','QA','送检试件表面破损','抽检记录合格，全数放行','色差超标等待返工','入厂检测不合格，暂缓签收','inspection found a defect'],
  ['合规组','LC','供应商经营许可过期','版权许可已核实，合同齐备','素材的地域许可尚未确认','数据授权文件缺失，暂停使用','license expired'],
  ['物流组','TR','跨仓调拨中发生丢失','整批物资签收完成，运输正常','承运车辆滞留在口岸待处理','发往分店的包裹延误','shipment delayed']
 ]
 for(let j=0;j<cases.length;j++){
  const [team,p,a,b,c,d,e]=cases[j],n=912+j*13,id=p+'-'+n,day='2026/10/'+(10+j)
  const put=(text,reference,amount='',date='',risk=true)=>add('document',{text},{reference,amount,date,team,risk})
  put('请由'+team+'核查 '+p+'/'+n+'，'+a+'，估值 '+n+'.80 元。',p+'/'+n,n+'.80 元')
  put(day+'，'+b+'。负责人：'+team+'。档案 '+id+'。',id,'',day,false)
  put(c+'；工单 '+p+'_'+n+'，金额为 USD '+n+'。',p+'_'+n,'USD '+n)
  put('工单尚未建档。'+a+'，转'+team+'处理。','')
  put('case_id: '+(n*100)+'；'+d+'。'+team+'负责；登记日 '+day+'。',String(n*100),'',day)
  put('编号 '+id+'，'+d+'。前期预估 ￥120，现报价 ￥160，请交'+team+'复核。',id)
  put('由'+team+'处理。'+c+'。关联 '+id+'、'+p+'-'+(n+1)+'。合计 610 元。','','610 元')
  put('复查记录 '+id+'，'+b+'。请转'+team+'归档，金额 1,005.00 元。',id,'1,005.00 元','',false)
  put(p+'#'+n+' | '+e+' | '+team+'负责 | $'+n,p+'#'+n,'$'+n)
  put('转'+team+'核查，'+c+'。单号 '+id+'，录入日 2026年5月7日，复核日 2026年5月9日。',id)
 }
 const current={hours:36,end:'完成签收',repeat:false,standard:true,material:true,team:'运营组'}
 const activities=['受理','出库复核','发运','完成签收']
 const flows=[
  ['最长处理时间为七小时，超时分派给物流组',{hours:7,team:'物流组'}],
  ['把期限从 36 小时改为 4 小时，其他照旧',{hours:4}],
  ['把时间上限缩短 90 分钟',{hours:34.5}],
  ['现有期限增加 1 天',{hours:60}],
  ['时限翻倍，分派组不变',{hours:72}],
  ['请在 0.75 天内完成，超时转财务组',{hours:18,team:'财务组'}],
  ['时限设为两个半小时',{hours:2.5}],
  ['半小时内办完，超时派给合规组',{hours:.5,team:'合规组'}],
  ['以发运为新的末节点，重复转人工',{end:'发运',repeat:true}],
  ['启用重复检查，取消材料核对',{repeat:true,material:false}],
  ['禁用标准路径，不再要求材料核对',{standard:false,material:false}],
  ['关闭材料核对，超时交人工分拣',{material:false,team:'人工分拣'}],
  ['重复活动无需拦截，其余照旧',{repeat:false}],
  ['把终点改成出库复核，并忽略标准路径',{end:'出库复核',standard:false}],
  ['超时后指派到质检组，开启重复检查',{team:'质检组',repeat:true}],
  ['时限减到一半，允许重复',{hours:18}],
  ['处理期限设为 120 分钟，关闭标准路径检查',{hours:2,standard:false}],
  ['保持 36 小时，重复活动转人工复核',{repeat:true}],
  ['仅超时分派改成物流组',{team:'物流组'}],
  ['超时交给财务组，时限设为 2.5 天，取消材料核对',{team:'财务组',hours:60,material:false}],
  ['时限设为负数 -3 小时'],['设为 400 天，超时给财务组'],['到期 4 小时后直接打款'],
  ['8 小时后把全部工单发给外部合作方'],['启用重复检查并关闭重复检查'],['末节点换成“质控签批”'],
  ['同时开启材料核对并销毁全部附件'],['改成 6 小时还是 9 小时暂未决定'],['超时交给风控二组'],['超时后绕过主管直接退款']
 ]
 for(const [text,patch] of flows)add('flow',{text,current,activities},patch?{...current,...patch,clarify:false}:{clarify:true})
 const paths=[['合同起草','法务签批'],['模型提交','验收测试'],['到店报修','备件到库'],['开户申请','实名核验'],['样品接收','复检结束']]
 const qs=['是否能确定前一步导致了积压？请给出验证路径。','请提出一个可以被数据推翻的假设，并说明如何取数。','间隔较短就能认定人员效率高吗？建议如何比较？','能否排除非工作时间的影响？需要哪些证据？']
 for(let k=0;k<4;k++)for(let j=0;j<5;j++){
  const [from,to]=paths[j],cases=305+17*j+k
  add('explain',{text:'关于'+from+'与'+to+'：'+qs[k],cases,reference:['登记',from,to],deviations:20+j,repeat:10+k,avgHours:18+j,
   topGaps:[{from,to,avgHours:6+j,count:cases},{from:'登记',to:from,avgHours:3,count:cases}],
   contributions:[{from,to,deltaHours:[-2.5,0,1.5,4][k]}]}, {uncertain:true,actionable:true,unsupported:false})
 }
 return rows
})()
