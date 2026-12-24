// Pair-level operational validation, independent of the case-level ITT ledger.
// One row per batch x workflow. Parsing drops pair IDs before returning anything.
// Fee inputs are billed amounts; token counts are never converted into charges.
const ImpactCore=(()=>{
 const arms=['baseline','assisted']
 const metrics=['total','reviewed','correct','minutes','input_tokens','output_tokens','api_cost','other_cost']
 const names=['pair','arm',...metrics,'currency']
 const header=names.join(',')
 const defaults=Object.freeze({hourly:null,fixed:null,marginPP:2,independent:false,verified:false})
 const limits=Object.freeze({bytes:5000000,pairs:5000,minPairs:10})
 const units={minutes:1000,api_cost:1000000,other_cost:1000000}
 const scale=k=>units[k]||1
 const money=key=>key==='api_cost'||key==='other_cost'
 const valid=(v,s=1)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e9&&Math.round(v*s)/s===v
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
 const currencyOK=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v)
 const error=(en,line=0)=>(zh,eng)=>{
  throw Error((line?(en?'Record '+line+' · ':'记录 '+line+' · '):'')+(en?eng:zh))
 }
 // Every group must describe the full workload, including unreviewed tasks.
 // All metrics except total may be unknown. Do not convert blanks to zeros.
 function validatePair(pair,fail){
  const invalid=()=>fail('请检查计数、金额及分钟数，复核量和正确量不得超过总量。','Check counts, costs and minutes. Reviewed and correct cannot exceed total.')
  if(!exact(pair,arms))fail('每对批次都要有 baseline 和 assisted。','Each pair requires baseline and assisted.')
  for(const arm of arms){
   const a=pair[arm]
   if(!exact(a,metrics)||!valid(a.total)||a.total<1)invalid()
   for(const k of metrics)if(a[k]!==null&&!valid(a[k],scale(k)))invalid()
   if(a.correct>a.total||a.reviewed>a.total)invalid()
  }
  if(pair.baseline.total!==pair.assisted.total)
   fail('同一配对中的任务总数必须一致。','The two arms must cover the same number of tasks in each pair.')
 }
 function options(settings,fail){
  if(!settings||typeof settings!=='object'||Array.isArray(settings)||
   Object.keys(settings).some(k=>!Object.hasOwn(defaults,k)))fail('请核对分析参数。','Check analysis settings.')
  const o={...defaults,...settings}
  if(![o.hourly,o.fixed].every(x=>x===null||valid(x,1e6))||!valid(o.marginPP,1000)||o.marginPP>100||
    typeof o.independent!=='boolean'||typeof o.verified!=='boolean')
   fail('请核对时薪、固定投入、质量容许差和核验选项。','Check hourly rate, fixed spend, margin and verification settings.')
  return o
 }

 // RFC-style quoting, including double quotes and CRLF. Reject stray quotes,
 // trailing junk, duplicate columns and unknown columns rather than guessing.
 function *records(text,fail){
  let cells=[],field='',quoted=false,closed=false
  for(let i=text.charCodeAt(0)===0xfeff?1:0;i<=text.length;i++){
   const c=i===text.length?'\n':text[i]
   if(quoted){
    if(c==='"'){
     if(text[i+1]==='"'){field+='"';i++}
     else{quoted=false;closed=true}
    }else field+=c
   }else if(c===','||c==='\n'||c==='\r'){
    cells.push(field);field='';closed=false
    if(c!==','){
     if(cells.length>1||cells[0].trim()!=='')yield cells
     cells=[]
     if(c==='\r'&&text[i+1]==='\n')i++
    }
   }else if(c==='"'&&!field&&!closed)quoted=true
   else if(c==='"'||closed)fail()
   else field+=c
   if(field.length>256||cells.length>names.length)fail()
  }
  if(quoted)fail()
 }
 function parse(text,en=false){
  const fail=error(en)
  if(typeof text!=='string'||text.length>limits.bytes||/[\x00\uFFFD]/.test(text)||
    text.length>limits.bytes/3&&new TextEncoder().encode(text).length>limits.bytes)
   fail('请使用 5 MB 以内的 UTF-8 CSV。','Use UTF-8 CSV up to 5 MB.')
  const rows=records(text,()=>fail('请检查 CSV 引号、列数和字段长度。','Check CSV quoting, number of columns and field length.'))
  const keys=(rows.next().value||[]).map(k=>k.trim().toLowerCase())
  if(keys.length!==names.length||names.some(k=>!keys.includes(k)))
   fail('请使用模板的全部字段，每列只出现一次。','Include each template column once and no other columns.')
  const byId=new Map()
  let currency='',line=0,synthetic=false
  for(const cells of rows){
   const bad=error(en,++line)
   if(line>limits.pairs*2)bad('最多允许 5,000 对批次。','Limit 5,000 batch pairs.')
   if(cells.length!==keys.length)bad('数据列数与表头不一致。','Row width does not match the header.')
   const get=k=>cells[keys.indexOf(k)]
   const id=get('pair')
   if(!id||id.trim()!==id||id.length>80||/^[=+@-]|[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\uFEFF]/.test(id))
    bad('请使用 1 至 80 字符的匿名配对编号，不含控制字符或首尾空格。','Use a safe anonymous pair label of 1 to 80 characters without surrounding spaces.')
   const arm=get('arm').trim().toLowerCase()
   if(!arms.includes(arm))bad('arm 仅允许 baseline 或 assisted。','Use baseline or assisted as arm.')
   const unit=get('currency').trim().toUpperCase()
   if(!currencyOK(unit)||currency&&currency!==unit)
    bad('每行须填写相同的三字母币种。','Specify the same three-letter currency on every row.')
   currency=unit
   const p=byId.get(id)||{}
   if(Object.hasOwn(p,arm))bad('同一配对中的组别重复。','Duplicate arm in a pair.')
   const a={}
   for(const key of metrics){
    const s=get(key).trim()
    if(s===''&&key!=='total'){a[key]=null;continue}
    const format=money(key)?/^\d+(?:\.\d{1,6})?$/:key==='minutes'?/^\d+(?:\.\d{1,3})?$/:/^\d+$/
    if(!format.test(s)||!valid(Number(s),scale(key)))bad(key+' 数值或精度无效。','Invalid value or precision for '+key+'.')
    a[key]=Number(s)
   }
   p[arm]=a
   if(p.baseline&&p.assisted)validatePair(p,bad)
   byId.set(id,p)
   if(/^(?:demo|synthetic)-/i.test(id))synthetic=true
  }
  if(!byId.size)fail('至少需要一对批次。','Provide at least one pair.')
  const pairs=[...byId.values()]
  for(const p of pairs)validatePair(p,fail)
  return {currency,pairs,synthetic:synthetic||isExample(pairs)}
 }

 // Integer micro-units (money) and thousandths of a minute until the final
 // division. Bounds also protect restored JSON and prevent float overflows.
 const integer=(a,k)=>Math.round(a[k]*scale(k))
 const complete=(a,k)=>k==='direct'?a.api_cost!==null&&a.other_cost!==null:a[k]!==null
 const raw=(a,k)=>k==='direct'?integer(a,'api_cost')+integer(a,'other_cost'):integer(a,k)
 const divisor=k=>k==='direct'?1e6:scale(k)
 function sumArm(pairs,arm,fail){
  const out={}
  for(const k of [...metrics,'direct']){
   let count=0,known=true
   for(const p of pairs){
    const a=p[arm]
    if(!complete(a,k))known=false
    else count+=raw(a,k)
   }
   if(!Number.isSafeInteger(count))fail('汇总值超出安全精度，请分批核算。','Aggregate exceeds safe precision. Use smaller batches.')
   out[k]=known?count:null
  }
  return out
 }
 function display(s){
  const out={}
  for(const [k,x] of Object.entries(s))out[k]=x===null?null:x/divisor(k)
  out.accuracy=out.correct===null?null:out.correct/out.total
  out.reviewRate=out.reviewed===null?null:out.reviewed/out.total
  return out
 }
 // Conservative 97.5th t quantiles, df = number of independent pairs - 1.
 // Match TrialCore's rounded-up lookup. Never treat tasks within a batch as
 // independent replicates. For differing sizes, the CI targets the mean
 // *batch* contrast. It does not target the task-weighted overall accuracy.
 const t95=[0,12.707,4.303,3.183,2.777,2.571,2.447,2.365,2.307,2.263,2.229,2.201,2.179,2.161,
  2.145,2.132,2.120,2.110,2.101,2.094,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.049,2.046,2.043]
 function critical(df){
  for(const [min,c] of [[1000,1.963],[500,1.965],[200,1.972],[120,1.980],[100,1.984],[80,1.991],[60,2.001],[40,2.022]])
   if(df>=min)return c
  return t95[Math.min(df,30)]
 }
 function contrast(p,k){
  const {baseline:a,assisted:b}=p
  if(k==='accuracy')return (b.correct-a.correct)/a.total
  return (raw(a,k)-raw(b,k))/divisor(k)
 }
 function intervals(pairs,d,opt){
  const ci={method:'Paired Student t, two-sided 95%, unweighted mean per independent batch pair',mean:{},df:pairs.length-1}
  for(const k of ['accuracy','minutes','direct']){
   ci.mean[k]=ci[k]=null
   if(d[k]===null)continue
   let n=0,mean=0,ss=0
   for(const p of pairs){
    const v=contrast(p,k),step=v-mean
    mean+=step/(++n);ss+=step*(v-mean)
   }
   ci.mean[k]=mean
   if(!opt.independent||n<2||!(ss>0))continue
   const half=critical(n-1)*Math.sqrt(ss/(n*(n-1)))
   ci[k]=k==='accuracy'?[Math.max(-1,mean-half),Math.min(1,mean+half)]:[mean-half,mean+half]
  }
  return ci
 }
 function evaluate(parsed,settings={},en=false){
  const fail=error(en)
  if(!parsed||!currencyOK(parsed.currency)||!Array.isArray(parsed.pairs)||!parsed.pairs.length||
   parsed.pairs.length>limits.pairs||typeof parsed.synthetic!=='boolean')
   fail('配对汇总格式无效，请重新导入。','Invalid paired summary. Import again.')
  const {pairs,currency}=parsed,n=pairs.length
  const opt=options(settings,fail)
  for(const p of pairs)validatePair(p,fail)
  const a=sumArm(pairs,'baseline',fail),b=sumArm(pairs,'assisted',fail)
  const baseline=display(a),assisted=display(b),total=a.total
  const delta={}
  for(const k of Object.keys(a)){
   const ok=a[k]!==null&&b[k]!==null
   delta[k]=ok?(k==='correct'?b[k]-a[k]:a[k]-b[k])/divisor(k):null
  }
  delta.accuracy=delta.correct===null?null:delta.correct/total
  delta.reviewRate=delta.reviewed===null?null:delta.reviewed/total
  const ci=intervals(pairs,delta,opt)
  const {hourly,fixed,independent,verified,marginPP}=opt
  const timeValue=delta.minutes===null||hourly===null?null:delta.minutes*hourly/60
  const net=timeValue===null||fixed===null||delta.direct===null?null:delta.direct+timeValue-fixed
  const scenario={timeValue,net}
  const synthetic=parsed.synthetic||isExample(pairs),flags=[]
  if(synthetic)flags.push('synthetic')
  if(!independent)flags.push('dependent')
  if(!verified)flags.push('unverified')
  if(n<limits.minPairs)flags.push('small')
  if(delta.accuracy===null)flags.push('qualityMissing')
  else if(!ci.accuracy)flags.push('qualityNoInterval')
  if(delta.minutes===null)flags.push('minutesMissing')
  if(delta.direct===null)flags.push('costMissing')
  if(delta.reviewed===null)flags.push('reviewMissing')
  if(delta.input_tokens===null||delta.output_tokens===null)flags.push('tokensMissing')
  if(pairs.some(p=>p.baseline.total!==pairs[0].baseline.total))flags.push('unequalBatchSizes')
  if(hourly===null||fixed===null)flags.push('scenarioMissing')
  // 10 is an operational reporting floor, not a power calculation. One-sided
  // alpha .025 via the lower two-sided 95% bound. Never infer failure from a
  // nonsignificant result. Require a separately verified quality reference.
  let quality='descriptive'
  const floor=-marginPP/100
  if(delta.accuracy===null)quality='missing'
  else if(verified&&independent&&n>=limits.minPairs&&ci.accuracy)
   quality=ci.accuracy[0]>floor?'pass':ci.accuracy[1]<floor?'fail':'uncertain'
  return {currency,n,total,baseline,assisted,delta,ci,scenario,quality,synthetic,flags,settings:opt}
 }

 // Replayable illustrative data. Identity is checked even after sorting or
 // relabeling pairs, and the reserved ID prefixes mark edited demos as well.
 const exampleRows=Array.from({length:12},(_,i)=>{
  const baseline={total:100,reviewed:100,correct:95+i%3,minutes:42+i%4,
   input_tokens:90000+i*100,output_tokens:15000+i*50,api_cost:(1250+i*12)/1000,other_cost:.2}
  const assisted={total:100,reviewed:55+i%7,correct:baseline.correct+[1,-1,0,1][i%4],minutes:26+i%5,
   input_tokens:62000+i*100,output_tokens:8200+i*50,api_cost:(820+i*5)/1000,other_cost:.25}
  return {baseline,assisted}
 })
 function example(){
  return [header,...exampleRows.flatMap((p,i)=>arms.map(arm=>
   ['demo-'+String(i+1).padStart(2,'0'),arm,...metrics.map(k=>p[arm][k]),'USD'].join(',')))].join('\r\n')+'\r\n'
 }
 function isExample(pairs){
  return pairs.length===exampleRows.length&&pairs.every(p=>exampleRows.some(q=>
   arms.every(a=>metrics.every(k=>p[a][k]===q[a][k]))))
 }
 return {header,limits,defaults,parse,evaluate,example}
})()
if(typeof module!=='undefined')module.exports=ImpactCore
