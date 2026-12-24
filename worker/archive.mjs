import {ImageCodec} from './image.mjs'
// One archive SQLite object per team, separate from its live database. The
// caller validates the business schema and supplies a canonical TeamBackup v1.
// Only the storage boundary can write here. No external requests or timers.
export class ArchiveStore{
 static maxBody=8*1024*1024
 static chunk=256*1024
 static maxItems=4096
 static day=86400000
 // Match the 02:00 Asia/Shanghai run in schedule.mjs. A bootstrap before
 // that boundary must not suppress the following scheduled backup.
 static boundary=18*3600000
 constructor(ctx,limit=768000000){
  this.storage=ctx.storage
  this.limit=limit
 }
 sql(query,...args){return this.storage.sql.exec(query,...args).toArray()}
 one(...args){return this.sql(...args)[0]}
 static check(condition,code='CORRUPT'){if(!condition)throw Error(code)}
 static validId(s){return typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s)}
 static async digest(bytes){
  const result=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,'0')).join('')
 }
 // Never keep a transaction open across an await. Concurrent alarms can
 // prepare in parallel, but the unique day and capacity test are atomic.
 transaction(room,now,fn){
  ArchiveStore.check(ArchiveStore.validId(room),'CONTEXT')
  ArchiveStore.check(Number.isSafeInteger(now)&&now>=0&&now<=8640000000000000,'INVALID')
  try{
   return this.storage.transactionSync(()=>{
    if(!this.one("SELECT name FROM sqlite_master WHERE type='table' AND name='archive_room'")){
     this.sql('CREATE TABLE archive_room (id INTEGER PRIMARY KEY CHECK(id=1), room TEXT NOT NULL)')
     this.sql('INSERT INTO archive_room VALUES(1,?)',room)
     this.sql(`CREATE TABLE archive_snapshots (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL, day INTEGER UNIQUE,
      source_at INTEGER NOT NULL, bytes INTEGER NOT NULL, counts TEXT NOT NULL,
      sha256 TEXT NOT NULL, content TEXT NOT NULL, packed INTEGER NOT NULL)`)
     this.sql('CREATE INDEX archive_age ON archive_snapshots(at)')
     this.sql('CREATE INDEX archive_content ON archive_snapshots(content)')
     this.sql(`CREATE TABLE archive_chunks (
      content TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(content,part))`)
    }
    ArchiveStore.check(this.one('SELECT room FROM archive_room WHERE id=1')?.room===room,'CONTEXT')
    const cutoff=now-90*ArchiveStore.day
    const expired=this.sql('SELECT DISTINCT content FROM archive_snapshots WHERE at<=?',cutoff)
    if(expired.length){
     this.sql('DELETE FROM archive_snapshots WHERE at<=?',cutoff)
     for(const {content} of expired){
      if(!this.one('SELECT 1 FROM archive_snapshots WHERE content=? LIMIT 1',content))
       this.sql('DELETE FROM archive_chunks WHERE content=?',content)
     }
    }
    return fn()
   })
  }catch(e){
   if(/SQLITE_FULL|database or disk is full/i.test(e.message))throw Error('ARCHIVE_FULL')
   throw e
  }
 }
 // Charge each unique gzip stream once, reserving headroom for SQLite
 // metadata, page overhead and indexes. This is an application budget.
 footprint(){
  const {size,objects}=this.one(`SELECT COALESCE(SUM(n),0) AS size, COUNT(*) AS objects
    FROM (SELECT MAX(packed) AS n FROM archive_snapshots GROUP BY content)`)
  const {items}=this.one('SELECT COUNT(*) AS items FROM archive_snapshots')
  return {used:size+objects*4096+items*1024,items}
 }
 meta(row){
  const {id,kind,at,bytes,sha256}=row
  let counts
  try{counts=JSON.parse(row.counts)}catch{throw Error('CORRUPT')}
  ArchiveStore.check(ArchiveStore.validId(id)&&['daily','manual','safety'].includes(kind)&&
   Number.isSafeInteger(at)&&at>=0&&at<=8640000000000000&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=ImageCodec.limit&&
   /^[a-f0-9]{64}$/.test(sha256)&&counts&&Object.keys(counts).length===4&&
   ['studies','revisions','events','audit'].every(k=>Number.isSafeInteger(counts[k])&&counts[k]>=0))
  return {id,kind,at,bytes,counts,sha256}
 }
 list(room,now=Date.now()){
  return this.transaction(room,now,()=>{
   const {used,items:count}=this.footprint()
   const items=this.sql('SELECT * FROM archive_snapshots ORDER BY at DESC,rowid DESC').map(row=>this.meta(row))
   return {items,used,limit:this.limit,warning:used>=this.limit*.8||count>=ArchiveStore.maxItems*.8}
  })
 }
 // v2.7.5 compatibility codec for replay and format-migration tests.
 // Exclude volatile file timestamp and checksum when storing the payload.
 // Each row keeps its original timestamp and checksum for exact reconstruction.
 static async encode(room,body){
  const {check,maxBody,digest}=ArchiveStore
  check(typeof body==='string','INVALID')
  check(body.length<=maxBody,'SIZE')
  const encoder=new TextEncoder()
  const bytes=encoder.encode(body).length
  check(bytes<=maxBody,'SIZE')
  let data
  try{data=JSON.parse(body)}catch{throw Error('INVALID')}
  check(data?.room===room,'CONTEXT')
  const {at,counts,sha256}=data
  const parts=['studies','revisions','events','audit']
  check(data.format==='processlens.team.v1'&&Object.keys(data).length===9&&counts&&Object.keys(counts).length===4&&
   Number.isSafeInteger(at)&&at>0&&at<=8640000000000000&&parts.every(k=>Array.isArray(data[k])&&counts[k]===data[k].length)&&
   typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256),'INVALID')
  check(body===JSON.stringify(data)&&Object.keys(data).at(-1)==='sha256','INVALID')
  delete data.sha256
  check(await digest(encoder.encode(JSON.stringify(data)))===sha256)
  data.at=0
  const stream=new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))
  const buffer=await new Response(stream).arrayBuffer()
  return {at,bytes,counts:JSON.stringify(counts),sha256,buffer,content:await digest(buffer)}
 }
 readChunks(row){
  const {check,maxBody,chunk}=ArchiveStore
  check(Number.isSafeInteger(row.packed)&&row.packed>0&&row.packed<=maxBody+65536)
  const parts=this.sql('SELECT part,data FROM archive_chunks WHERE content=? ORDER BY part',row.content)
  check(parts.length===Math.ceil(row.packed/chunk))
  const bytes=new Uint8Array(row.packed)
  for(const [i,p] of parts.entries()){
   check(p.part===i&&p.data?.byteLength===Math.min(chunk,row.packed-i*chunk))
   bytes.set(new Uint8Array(p.data),i*chunk)
  }
  return bytes
 }
 async put(room,kind,body,now=Date.now()){
  const {check,chunk}=ArchiveStore
  check(['daily','manual','safety'].includes(kind),'INVALID')
  const file=await ArchiveStore.encode(room,body)
  const chunks=[]
  for(let i=0;i<file.buffer.byteLength;i+=chunk)chunks.push(file.buffer.slice(i,i+chunk))
  return this.commit(room,kind,now,file,chunks,file.buffer.byteLength)
 }
 // v2 pages are independently compressed. The manifest binds their order,
 // compressed digests and decoded lengths. Only a complete, digest-checked
 // transfer can reach the SQLite transaction. Interrupted transfers write
 // neither a visible snapshot nor orphaned chunks.
 async putStream(room,kind,body,now=Date.now()){
  const {check,digest}=ArchiveStore
  check(['daily','manual','safety'].includes(kind),'INVALID')
  const frames=[],sizes=[]
  let total=0
  const meta=await ImageCodec.receive(body,room,async(_key,_rows,raw)=>{
   const gzip=new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))
   const buf=await new Response(gzip).arrayBuffer()
   total+=buf.byteLength
   check(total<=this.limit,'ARCHIVE_FULL')
   sizes.push([raw.byteLength,buf.byteLength,await digest(buf)])
   frames.push(buf)
  })
  const manifest=ImageCodec.encode(JSON.stringify({v:2,counts:meta.counts,parts:sizes}))
  check(manifest.byteLength<=ImageCodec.pageLimit,'SIZE')
  const content='v2-'+await digest(manifest)
  const chunks=[manifest,...frames]
  return this.commit(room,kind,now,{...meta,content,counts:JSON.stringify(meta.counts)},chunks,total+manifest.byteLength)
 }
 commit(room,kind,now,file,chunks,packed){
  const {check,day,maxItems}=ArchiveStore
  const daily=kind==='daily'?Math.floor((now-ArchiveStore.boundary)/day):null
  return this.transaction(room,now,()=>{
   const duplicate=daily!==null&&this.one('SELECT * FROM archive_snapshots WHERE day=?',daily)
   if(duplicate)return this.meta(duplicate)
   const {used,items}=this.footprint()
   const match=this.one('SELECT content,packed FROM archive_snapshots WHERE content=? LIMIT 1',file.content)
   check(items<maxItems&&used+1024+(match?0:packed+4096)<=this.limit,'ARCHIVE_FULL')
   if(match){
    // Reuse only after checking every existing frame. In particular, do
    // not link a new pre-restore copy to a corrupt payload.
    check(match.packed===packed)
    const existing=this.sql('SELECT part,data FROM archive_chunks WHERE content=? ORDER BY part',file.content)
    check(existing.length===chunks.length)
    for(const [i,p] of existing.entries()){
     const seen=new Uint8Array(p.data),expected=new Uint8Array(chunks[i])
     check(p.part===i&&seen.length===expected.length&&seen.every((b,j)=>b===expected[j]))
    }
   }else{
    for(const [part,data] of chunks.entries()){
     this.sql('INSERT INTO archive_chunks(content,part,data) VALUES(?,?,?)',file.content,part,data)
    }
   }
   const id=crypto.randomUUID()
   this.sql('INSERT INTO archive_snapshots VALUES(?,?,?,?,?,?,?,?,?,?)',
    id,kind,now,daily,file.at,file.bytes,file.counts,file.sha256,file.content,packed)
   return this.meta(this.one('SELECT * FROM archive_snapshots WHERE id=?',id))
  })
 }
 async open(room,id,now=Date.now()){
  const {check,digest,page}=ArchiveStore
  check(ArchiveStore.validId(id),'NOT_FOUND')
  const {row,parts}=this.transaction(room,now,()=>{
   const row=this.one('SELECT * FROM archive_snapshots WHERE id=?',id)
   if(!row)return {}
   this.meta(row)
   if(!row.content.startsWith('v2-'))return {row}
   const parts=this.sql('SELECT part,data FROM archive_chunks WHERE content=? ORDER BY part',row.content)
   return {row,parts}
  })
  check(row,'NOT_FOUND')
  if(!parts){
   // Pre-v2.7.6 snapshot. Its original checksum is preserved on export.
   return ImageCodec.wire(JSON.parse(await this.get(room,id,now)))
  }
  check(parts.length>1&&parts[0].part===0&&parts[0].data.byteLength<=ImageCodec.pageLimit)
  check('v2-'+await digest(parts[0].data)===row.content)
  const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(parts[0].data))
  check(manifest.v===2&&JSON.stringify(manifest.counts)===row.counts&&manifest.parts.length+1===parts.length)
  check(parts.reduce((n,p)=>n+p.data.byteLength,0)===row.packed)
  const head={format:'processlens.team.v1',room,at:row.source_at,counts:manifest.counts,sha256:row.sha256}
  const base={...head,studies:[],revisions:[],events:[],audit:[]}
  const size=ImageCodec.encode(JSON.stringify(base)).byteLength+
   manifest.parts.reduce((n,[len])=>n+len-1,0)-Object.values(head.counts).filter(n=>n>0).length
  check(size===row.bytes)
  return ImageCodec.stream((async function*(){
   yield JSON.stringify(head)+'\n'
   for(let i=1;i<parts.length;i++){
    const [length,packed,hash]=manifest.parts[i-1],p=parts[i]
    check(p.part===i&&p.data.byteLength===packed&&await digest(p.data)===hash)
    yield await page(p.data,length)
   }
  })())
 }
 static async page(data,n){
  const {check}=ArchiveStore
  check(Number.isSafeInteger(n)&&n>0&&n<=ImageCodec.pageLimit)
  const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const line=new Uint8Array(n+1)
  let cursor=0
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if(cursor+value.length>n){await reader.cancel();throw Error('CORRUPT')}
   line.set(value,cursor)
   cursor+=value.length
  }
  check(cursor===n)
  line[n]=10
  return line
 }
 async get(room,id,now=Date.now()){
  const {check,digest,maxBody}=ArchiveStore
  check(ArchiveStore.validId(id),'NOT_FOUND')
  const result=this.transaction(room,now,()=>{
   const row=this.one('SELECT * FROM archive_snapshots WHERE id=?',id)
   if(row)return {row,bytes:this.readChunks(row)}
  })
  check(result,'NOT_FOUND')
  const {row,bytes}=result
  this.meta(row)
  check(await digest(bytes)===row.content)
  try{
   const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
   const decoder=new TextDecoder('utf-8',{fatal:true})
   let raw='',size=0
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>maxBody){await reader.cancel();throw Error('CORRUPT')}
    raw+=decoder.decode(value,{stream:true})
   }
   const data=JSON.parse(raw+decoder.decode())
   check(data.room===room&&data.at===0&&JSON.stringify(data.counts)===row.counts)
   data.at=row.source_at
   const encoder=new TextEncoder()
   check(await digest(encoder.encode(JSON.stringify(data)))===row.sha256)
   data.sha256=row.sha256
   const body=JSON.stringify(data)
   check(encoder.encode(body).length===row.bytes)
   return body
  }catch{throw Error('CORRUPT')}
 }
}
