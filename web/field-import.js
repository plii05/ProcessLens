// Existing assignments only. Return arm totals, never unit identifiers or raw input.
const FieldImport=(()=>{
 const rowKeys=['id','arm','outcome'],summaryKeys=['arm','n','events','missing']
 const cash=['revenue','cogs','cost','loss']
 const optional=['control','weight','direction','randomized','currency',...cash,'fixed']

 // Stream CSV records so columns not used by the evaluator need not be retained.
 function* decode(text,fail){
  const bad=()=>fail('CSV 引号或列格式有误。','Malformed CSV quoting or columns.')
  let cells=[],value='',quoted=false,closed=false
  for(let i=text.charCodeAt(0)===0xfeff?1:0;i<=text.length;i++){
   const ch=i===text.length?'\n':text[i]
   if(quoted){
    if(ch!=='"')value+=ch
    else if(text[i+1]==='"'){value+=ch;i++}
    else{closed=true;quoted=false}
   }else if(ch===','||ch==='\r'||ch==='\n'){
    cells.push(value.trim());value='';closed=false
    if(cells.length>256)bad()
    if(ch!==','){
     if(cells.length>1||cells[0])yield cells
     cells=[]
     if(ch==='\r'&&text[i+1]==='\n')i++
    }
   }else if(ch==='"'&&!value&&!closed)quoted=true
   else if(ch==='"'||closed)bad()
   else value+=ch
   if(value.length>65536)bad()
  }
  if(quoted)bad()
 }

 function parse(text,lang=false){
  let line=0
  const fail=(zh,en)=>{
   const where=line?(lang?'Record '+line+' · ':'第 '+line+' 条数据 · '):''
   throw Error(where+(lang?en:zh))
  }
  if(typeof text!=='string'||text.length>20000000||/[\x00\uFFFD]/.test(text)||
     text.length>6666666&&new TextEncoder().encode(text).length>20000000)
   fail('请使用不超过 20 MB 的 UTF-8 CSV。','Use a UTF-8 CSV up to 20 MB.')
  const records=decode(text,fail)
  const keys=(records.next().value||[]).map(v=>v.toLowerCase())
  if(!keys.length||keys.includes('')||new Set(keys).size!==keys.length)
   fail('缺少表头或列名为空、重复。','Missing, blank or duplicate headers.')
  const has=k=>keys.includes(k)
  const rows=rowKeys.every(has),summary=summaryKeys.every(has)
  if(rows===summary||rows&&['n','events','missing'].some(has)||summary&&has('outcome'))
   fail('明细表需要 id,arm,outcome，汇总表需要 arm,n,events,missing。请勿混用。',
    'Use id,arm,outcome for rows or arm,n,events,missing for summaries. Do not mix schemas.')
  const pos=Object.fromEntries(keys.map((k,i)=>[k,i]))
  const groups=new Map(),seen=new Set()
  let direction='',currency='',randomized='',total=0,hasMoney=false,hasBinary=false
  const invalid=k=>fail(k+' 格式、范围或取值不一致。','Invalid or inconsistent '+k+'.')
  const count=(v,k)=>{
   if(!/^\d+$/.test(v)||+v>1e9)invalid(k)
   return +v
  }
  const cents=(v,k)=>{
   if(!/^\d+(?:\.\d{1,2})?$/.test(v))invalid(k)
   const [d,f='']=v.split('.')
   const x=Number(d)*100+Number(f.padEnd(2,'0'))
   if(x>1e14)invalid(k)
   return x
  }
  for(const cells of records){
   line++
   if(line>150000)fail('明细最多 150,000 条。','Limit 150,000 records.')
   if(cells.length!==keys.length)fail('列数与表头不符。','Column count differs from the header.')
   const get=k=>Object.hasOwn(pos,k)?cells[pos[k]]:''
   const id=get('arm')
   if(!id||id.length>80||/^[=+@-]|[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(id))
    fail('组名须为 1 至 80 个安全字符。','Use 1–80 plain characters for the arm.')
   if(summary&&groups.has(id))fail('汇总表每组只能有一行。','Duplicate summary arm.')
   if(!groups.has(id)){
    if(groups.size===12)fail('最多支持 12 个组。','At most 12 arms.')
    groups.set(id,{id,n:0,events:0,missing:0,weight:null,revenue:0,cogs:0,cost:0,loss:0,fixed:null,flag:''})
   }
   const g=groups.get(id)
   const dir=get('direction').toLowerCase(),unit=get('currency').toUpperCase(),rnd=get('randomized')
   if(dir){
    if(!['higher','lower','money'].includes(dir)||direction&&direction!==dir)invalid('direction')
    direction=dir
   }
   if(unit){
    if(!/^[A-Z]{3}$/.test(unit)||currency&&currency!==unit)invalid('currency')
    currency=unit
   }
   if(rnd){
    if(!/^[01]$/.test(rnd)||randomized&&randomized!==rnd)invalid('randomized')
    randomized=rnd
   }
   const flag=get('control'),w=get('weight')
   if(flag){
    if(!/^[01]$/.test(flag)||g.flag&&g.flag!==flag)invalid('control')
    g.flag=flag
   }
   if(w){
    if(!/^(?:\d+|\d*\.\d+)$/.test(w)||+w<1e-8||+w>1e9||g.weight!=null&&g.weight!==+w)invalid('weight')
    g.weight=+w
   }
   if(rows){
    const key=get('id'),x=get('outcome')
    if(!key||key.length>256||seen.has(key))fail('编号为空、过长或重复。','Blank, oversized or duplicate ID.')
    seen.add(key)
    if(x!==''&&!/^[01]$/.test(x))fail('outcome 限 0、1 或空白。','Use 0, 1 or blank for outcome.')
    g.n++;total++
    if(x==='')g.missing++
    else{g.events+=+x;hasBinary=true}
   }else{
    g.n=count(get('n'),'n')
    total+=g.n
    g.missing=count(get('missing'),'missing')
    g.events=get('events')===''?null:count(get('events'),'events')
    if(!g.n||g.events+g.missing>g.n)fail('请检查人数、事件数与缺失数。','Check n, events and missing counts.')
    if(g.events!=null||g.missing)hasBinary=true
   }
   if(total>1e9)fail('合计人数不可超过 10 亿。','At most one billion assigned units.')
   // Once a variable is missing, that whole arm total is unknown, even after later entries.
   for(const k of cash){
    const v=get(k)
    if(v===''){g[k]=null;continue}
    const x=cents(v,k)
    hasMoney=true
    if(g[k]!=null){
     g[k]+=x
     if(g[k]>1e14)invalid(k)
    }
   }
   if(get('fixed')){
    const x=cents(get('fixed'),'fixed')
    if(g.fixed!=null&&g.fixed!==x)invalid('fixed')
    g.fixed=x
    hasMoney=true
   }
  }
  line=0
  const arms=[...groups.values()]
  if(arms.length<2)fail('请至少提供两个组。','Provide at least two arms.')
  if(arms.some(g=>g.weight==null)&&arms.some(g=>g.weight!=null))
   fail('请为全部组提供计划权重，或全部留空。','Give all arms planned weights or omit them all.')
  const flags=arms.filter(g=>g.flag==='1')
  if(flags.length>1||!flags.length&&arms.some(g=>g.flag))
   fail('用 control=1 指定唯一对照组。','Set control=1 for exactly one arm.')
  const control=flags[0]?.id??arms[0].id
  if(hasMoney&&!currency)fail('有金额时须填写三字母币种 currency。','Money requires a three-letter currency.')
  if(direction==='money'&&(hasBinary||!hasMoney))
   fail('金额模式须提供金额，结果列留空，汇总缺失数填 0。','Money mode needs amounts, blank outcomes or events, and zero summary missing.')
  for(const g of arms){
   delete g.flag
   if(direction==='money'){g.events=null;g.missing=0}
   else if(g.events==null)fail('汇总表须填写 events，零事件请填 0。','Fill events in every summary arm, including explicit zeros.')
   for(const k of [...cash,'fixed'])if(g[k]!=null)g[k]/=100
  }
  return {mode:rows?'rows':'summary',direction:direction||'higher',currency,arms,control,randomized:randomized==='1'}
 }

 // Both templates represent the same synthetic campaign. Fixed expenses are per arm.
 function example(mode='rows'){
  const summary=mode==='summary',lines=[[...summary?summaryKeys:rowKeys,...optional]]
  for(const [arm,n,y,w,cost,fixed] of [['A',600,120,2,0,0],['B',300,96,1,1,50],['C',300,30,1,2,20]]){
   const meta=[+(arm==='A'),w,'higher',1,'CNY']
   if(summary)lines.push([arm,n,y,0,...meta,y*60,y*30,n*cost,0,fixed])
   else for(let i=1;i<=n;i++){
    const event=Math.floor(i*y/n)-Math.floor((i-1)*y/n)
    lines.push(['SYN-'+arm+i,arm,event,...meta,event*60,event*30,cost,0,fixed])
   }
  }
  return lines.map(r=>r.join(',')).join('\r\n')+'\r\n'
 }
 return {parse,example}
})()
if(typeof module!=='undefined')module.exports=FieldImport
