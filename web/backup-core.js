// Owner-only, data-only JSON. Files never leave this browser for comparison.
// The SHA-256 checksum detects damage; it is not proof of who created a file.
const TeamBackup=(()=>{
 const format='processlens.team.v1',maxBytes=64*1024*1024
 const caps={studies:50,revisions:1500,events:11500,audit:100000}
 const parts=Object.keys(caps)
 const check=(ok,code='INVALID')=>{if(!ok)throw Error(code)}
 const exact=(obj,keys)=>check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  keys.length===Object.keys(obj).length&&keys.every(k=>Object.hasOwn(obj,k)))
 const positive=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>0&&x<=max
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)
 const timestamp=x=>positive(x,8640000000000000)
 const label=(x,n=32)=>typeof x==='string'&&x===x.trim()&&!!x&&[...x].length<=n&&
  !/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(x)
 // Mirror versions.mjs: discussion text may contain newlines, tabs and
 // literal comparison signs. Rendering escapes the title independently.
 const note=x=>typeof x==='string'&&x===x.trim()&&[...x].length<=500&&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(x)
 const title=x=>note(x)&&!!x&&[...x].length<=80&&!/[\t\n\r\u2028\u2029]/.test(x)
 const assets=()=>typeof TeamAssets==='undefined'?backupAssetImports:TeamAssets
 function checkCounts(counts){
  exact(counts,parts)
  for(const k of parts){
   check(counts[k]===0||positive(counts[k]))
   check(counts[k]<=caps[k],'SIZE')
  }
 }
 function unsigned(data){
  if(!data||!Object.hasOwn(data,'sha256'))return data
  const {sha256,...body}=data
  check(typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256))
  return body
 }
 function validate(data,room){
  data=unsigned(data)
  exact(data,['format','room','at','counts',...parts])
  check(data.format===format&&uuid(data.room)&&timestamp(data.at))
  check(data.room===room,'CONTEXT')
  checkCounts(data.counts)
  for(const k of parts)check(Array.isArray(data[k])&&data[k].length===data.counts[k])
  const studies=new Map(),titles=new Set(),expected=new Map()
  // One audit entry per mutation, including same-millisecond comments.
  const entry=(r,action,detail)=>{
   const k=JSON.stringify([r.at,r.author,r.name,action,r.eid,detail])
   expected.set(k,(expected.get(k)||0)+1)
  }
  for(const s of data.studies){
   exact(s,['id','title','kind','head','updated'])
   check(uuid(s.id)&&!studies.has(s.id)&&title(s.title)&&timestamp(s.updated)&&positive(s.head,30))
   check(['field','trial','targeting'].includes(s.kind))
   const key=s.title.normalize('NFC').toLowerCase()
   check(!titles.has(key));titles.add(key)
   studies.set(s.id,{header:s,revisions:[],events:[],comments:0,reviews:new Set()})
  }
  for(const r of data.revisions){
   exact(r,['eid','v','at','author','name','note','source','payload'])
   const s=studies.get(r.eid)
   check(s&&r.v===s.revisions.length+1&&r.v<=s.header.head&&timestamp(r.at)&&uuid(r.author)&&label(r.name)&&note(r.note))
   check(r.payload?.kind===s.header.kind)
   assets().validate(r.payload)
   if(r.source!==null){
    check(positive(r.source,r.v-1))
    check(JSON.stringify(s.revisions[r.source-1].payload)===JSON.stringify(r.payload))
   }
   s.revisions.push(r)
   entry(r,r.source?'restore':'publish','v'+r.v+(r.source?' from v'+r.source:''))
  }
  for(const s of studies.values())check(s.revisions.length===s.header.head)
  let seq=0
  for(const e of data.events){
   exact(e,['seq','eid','v','at','author','name','note','type'])
   const s=studies.get(e.eid)
   check(s&&e.seq===++seq&&positive(e.v,s.header.head)&&timestamp(e.at)&&uuid(e.author)&&label(e.name)&&e.note&&note(e.note))
   if(e.type==='comment'){
    check(++s.comments<=200)
    entry(e,'comment','v'+e.v)
   }else{
    check(['changes','approved'].includes(e.type)&&!s.reviews.has(e.v)&&s.revisions[e.v-1].author!==e.author)
    s.reviews.add(e.v)
    entry(e,'review','v'+e.v+' '+e.type)
   }
   s.events.push(e)
  }
  seq=0
  for(const a of data.audit){
   exact(a,['seq','at','actor','name','role','action','subject','detail'])
   check(a.seq===++seq&&timestamp(a.at)&&uuid(a.actor)&&label(a.name))
   check(['owner','editor','reviewer','viewer'].includes(a.role))
   if(['publish','restore','comment','review'].includes(a.action)){
    check(a.role!=='viewer'&&(a.action==='comment'||a.role==='owner'||a.role===(a.action==='review'?'reviewer':'editor')))
    const k=JSON.stringify([a.at,a.actor,a.name,a.action,a.subject,a.detail])
    const n=expected.get(k)
    check(n)
    if(n===1)expected.delete(k)
    else expected.set(k,n-1)
   }else{
    if(['inactive_publish','inactive_restore','inactive_comment','inactive_review'].includes(a.action)){
     // Historical branch metadata only. It cannot satisfy an active audit link.
     const action=a.action.slice(9)
     check(uuid(a.subject)&&typeof a.detail==='string'&&a.role!=='viewer'&&
      (action==='comment'||a.role==='owner'||a.role===(action==='review'?'reviewer':'editor')))
     const v='(?:[1-9]|[12][0-9]|30)'
     const suffix=action==='review'?' (?:approved|changes)':action==='restore'?' from v'+v:''
     check(new RegExp('^v'+v+suffix+'$').test(a.detail))
     continue
    }
    check(['create','join','login','logout','invite','cancel','role','revoke','rotate','backup','recover','dispatch'].includes(a.action))
    check(a.subject===''&&a.detail==='')
   }
  }
  check(data.audit[0]?.action==='create'&&data.audit[0].role==='owner'&&!expected.size)
  return studies
 }
 async function digest(data){
  const bytes=new TextEncoder().encode(JSON.stringify(unsigned(data)))
  check(bytes.length+76<=maxBytes,'SIZE')
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
 }
 async function current(fetchPage,room,record){
  const {room:id,at,counts,mark,studies}=await fetchPage({action:'backup',record})
  check(id===room,'CONTEXT')
  checkCounts(counts)
  check(positive(mark)&&Array.isArray(studies)&&studies.length===counts.studies)
  const data={format,room,at,counts,studies,revisions:[],events:[],audit:[]}
  for(const part of ['revisions','events','audit']){
   const rows=data[part]
   while(rows.length<counts[part]){
    const offset=rows.length
    const page=await fetchPage({action:'backup',part,offset,mark})
    check(page.room===room,'CONTEXT')
    check(page.mark===mark&&page.part===part&&page.offset===offset&&Array.isArray(page.rows)&&
     page.rows.length>0&&page.rows.length<=Math.min(800,counts[part]-offset),'CONFLICT')
    rows.push(...page.rows)
   }
  }
  return data
 }
 async function collect(fetchPage,room,record=true){
  const data=await current(fetchPage,room,record)
  validate(data,room)
  return {...data,sha256:await digest(data)}
 }
 async function preview(file,fetchPage,room){
  check(file&&typeof file.text==='function'&&positive(file.size))
  check(file.size<=maxBytes,'SIZE')
  let parsed
  try{parsed=JSON.parse(await file.text())}catch{throw Error('INVALID')}
  check(parsed&&typeof parsed.sha256==='string'&&/^[a-f0-9]{64}$/.test(parsed.sha256))
  const {sha256,...backup}=parsed
  const after=validate(backup,room)
  check(sha256===await digest(backup))
  // Only ask for a live snapshot after the local file passes every check.
  const live=await current(fetchPage,room,false)
  return impactOf(backup,live,after,validate(live,room))
 }
 function compare(backup,live,room){
  return impactOf(backup,live,validate(backup,room),validate(live,room))
 }
 // Only the validated, bounded study payloads reach these comparisons. Do not
 // stringify a whole experiment (or retain discussion text in the response).
 function equal(a,b){
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
 }
 function parameters(p){
  const map=new Map()
  if(!p)return map
  const body=p.settings||p.design||p
  for(const [key,value] of Object.entries(body)){
   if(key==='kind')continue
   if(key==='arms'){
    value.forEach((arm,i)=>{
     for(const [field,n] of Object.entries(arm)){
      if(field!=='id')map.set(String.fromCharCode(65+i)+'.'+field,n)
     }
    })
   }else map.set(key,value)
  }
  if(p.kind==='field'){map.set('source',p.source);map.set('study',p.study)}
  return map
 }
 function details(a,b){
  // Count removed comments even when another thread has exactly as many.
  // The sequence number can be re-used after a restore, so match by content.
  const comments=new Map(),reviews=[new Map(),new Map()]
  const signature=e=>JSON.stringify([e.v,e.at,e.author,e.name,e.note])
  let removed=0,added=0
  for(const [i,s] of [a,b].entries()){
   for(const e of s?.events||[]){
    if(e.type!=='comment'){reviews[i].set(e.v,e);continue}
    const key=signature(e),n=comments.get(key)||0
    if(!i){comments.set(key,n+1);removed++}
    else if(n){comments.set(key,n-1);removed--}
    else added++
   }
  }
  const stage=(i,v)=>v?reviews[i].get(v)?.type||'pending':null
  const reviewChanges=[],replaced=[]
  const from=a?.header.head||0,to=b?.header.head||0
  for(let v=1;v<=Math.max(from,to);v++){
   const left=reviews[0].get(v),right=reviews[1].get(v)
   if(left?.type!==right?.type||left&&signature(left)!==signature(right))
    reviewChanges.push([v,stage(0,v<=from?v:0),stage(1,v<=to?v:0)])
   if(v<=Math.min(from,to)&&!equal(a.revisions[v-1],b.revisions[v-1]))replaced.push(v)
  }
  // Compare the current heads even when the revision numbers are identical.
  // Additional fields on large multi-arm studies are counted, not serialized.
  const changes=[]
  let total=0
  if(a&&b){
   const x=parameters(a.revisions.at(-1).payload),y=parameters(b.revisions.at(-1).payload)
   for(const key of new Set([...x.keys(),...y.keys()])){
    if((x.get(key)??null)===(y.get(key)??null))continue
    total++
    if(changes.length<32)changes.push([key,x.get(key)??null,y.get(key)??null])
   }
  }
  return {kind:(b||a).header.kind,changes,total,replaced,
   comments:[a?.comments||0,b?.comments||0],removed,added,
   stages:[stage(0,from),stage(1,to)],reviewChanges}
 }
 function impactOf(backup,live,after,before){
  const impact={at:backup.at,counts:backup.counts,liveCounts:live.counts,added:0,removed:0,changed:0,unchanged:0,rows:[],details:[]}
  for(const id of new Set([...before.keys(),...after.keys()])){
   const a=before.get(id),b=after.get(id)
   const status=!a?'added':!b?'removed':equal(a.header,b.header)&&equal(a.revisions,b.revisions)&&equal(a.events,b.events)?'unchanged':'changed'
   impact[status]++
   impact.rows.push({title:(b??a).header.title,before:a?.header.head??null,after:b?.header.head??null,status})
   impact.details.push(status==='unchanged'?null:details(a,b))
  }
  return impact
 }
 return {collect,preview,maxBytes,compare,digest,validate}
})()
if(typeof module!=='undefined'){
 var backupAssetImports=require('./team-assets.js')
 module.exports=TeamBackup
}
