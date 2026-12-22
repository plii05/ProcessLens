const assert=require('node:assert/strict')
const {fields,reconcile,facts}=require('../web/grounding')
const examples=[
 ['PO-1201 | 到货验收发现包装破损，金额 1280 元，等待质检确认。','PO-1201','1280 元',''],
 ['2026-12-02 单号 EX-508，发票抬头不符，金额 1,250.50 元。','EX-508','1,250.50 元','2026-12-02'],
 ['授权文件缺失，请合规组核查。','','',''],
 ['WH-713 和 WH-714 物流延迟，金额分别为 50 元和 80 元。','','',''],
 ['编号 78901，2024年2月29日到账 ￥500','78901','￥500','2024年2月29日'],
 ['2025-02-29 质检异常，未附单号','','',''],
 ['AB-2 延迟 8 元','AB-2','8 元',''],
 ['重复提及 RF-018，RF-018 退款金额 0 元','RF-018','0 元',''],
 ['CS_130 2026/12/05 invoice USD 300.20','CS_130','USD 300.20','2026/12/05'],
 ['收款时间 2025-01-03，入账时间 2025-01-04','','',''],
 ['物流延迟 12 小时，已联系承运商','','',''],
 ['2026.08.03 合同过期 VN-88','VN-88','','2026.08.03']
]
for(const [text,id,money,date] of examples){
 const f=fields(text)
 assert.deepEqual([f.reference,f.amount,f.date],[id,money,date],text)
}
for(const i of [3,5,9])assert.ok(fields(examples[i][0]).warnings.length)
const bad={reference:'金额 1280 元',amount:'1280 元',risk:false}
assert.ok(reconcile(examples[0][0],bad).length)
assert.equal(bad.reference,'PO-1201')
assert.equal(bad.risk,true)
const summary=facts({cases:240,deviations:80,repeat:40,avgHours:37.5,topGaps:[{from:'确认订单',to:'到货验收',avgHours:25.8,count:240}],contributions:[{from:'A',to:'B',deltaHours:-3.5}]})
for(const item of ['240 笔流程','80 笔','40 笔','25.8 小时','240 次流转','少3.5 小时'])assert.ok(summary.includes(item))
console.log('PASS · 12 document fixtures, conflict handling and case/edge units')
const guard=require('../web/grounding')
assert.equal(fields('单号 INV/9542 金额 450 元').reference,'INV/9542')
assert.equal(guard.route('不交财务组'),'')
assert.equal(guard.route('请交财务组'),'财务组')
assert.equal(guard.route('交质检组或财务组'),'')
for(const text of ['清空历史审批记录','超时自动付款','时限 0 小时','时限设为 9999 小时','自动转账','期限再短些']){
 const current={hours:48}
 assert.equal(guard.flow({text,current},{hours:2,clarify:false}).clarify,true)
 assert.equal(guard.flow({text,current},{hours:2,clarify:false}).hours,48)
}
assert.equal(guard.flow({text:'不检查重复活动，超时转人工分拣',current:{}},{repeat:true,team:'物流组',clarify:false}).repeat,false)
assert.equal(guard.flow({text:'不检查重复活动，超时转人工分拣',current:{}},{repeat:true,team:'物流组',clarify:false}).team,'人工分拣')
const draft={hours:36,end:'签收',team:'运营组',repeat:true,material:true,standard:false}
const adjust=text=>guard.flow({text,current:draft,activities:['签收']},{...draft,hours:1,clarify:false})
assert.equal(adjust('时限缩短 90 分钟').hours,34.5)
assert.equal(adjust('延长 1.5 天').hours,72)
for(const text of ['不要缩短 2 小时','减少 36 小时','增加2小时还是增加3小时','终点设为发货'])assert.ok(adjust(text).clarify)
assert.equal(guard.route('开票税号填错'),'财务组')
assert.equal(guard.route('开票税号涉及欺诈，请转合规组'),'合规组')
assert.equal(fields('FA#122、FA#123').reference,'')
for(const [date,risk] of [['2026-03-08',false],['2026-03-09',true],['',true]]){
 const doc={reference:'FA#120',amount:'',team:'财务组',date,risk:false}
 reconcile('FA#120 于 2026/3/8 归档',doc)
 assert.equal(doc.date,'2026/3/8')
 assert.equal(doc.risk,risk)
}
for(const [s,t] of [['não recebi','物流组'],['BROKEN','质检组'],['退款','财务组'],['privacidade','合规组'],['atendimento','运营组']])assert.equal(guard.support(s).team,t)
const op={team:'运营组',secondary:'',risk:false}
assert.equal(guard.triage('迟迟未收到',op).team,'物流组')
assert.equal(guard.triage('wrong item',{...op,team:'质检组'}).risk,false)
assert.equal(guard.triage('商品破损，要求退款',{...op,team:'财务组'}).risk,true)
assert.equal(op.team,'运营组')
