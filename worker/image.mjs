// The public export stays processlens.team.v1. Between the two private
// databases we send a header and bounded arrays, one per line. The digest
// covers the original canonical JSON, independent of page boundaries.
export const ImageCodec=(()=>{
 const limit=32*1024*1024,pageLimit=256*1024
 const keys=['studies','revisions','events','audit']
 const perPage={studies:50,revisions:16,events:64,audit:256}
 const encoder=new TextEncoder()
 const encode=s=>encoder.encode(s)
 const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
 const check=(ok,reason='CORRUPT')=>{if(!ok)throw Error(reason)}
 function hasher(){
  if(typeof crypto.DigestStream==='function'){
   const h=new crypto.DigestStream('SHA-256'),writer=h.getWriter()
   return {write:b=>writer.write(b),async end(){await writer.close();return hex(await h.digest)}}
  }
  // Node 24 loopback adapter. No Node imports in the Workers bundle.
  const h=globalThis.process.getBuiltinModule('node:crypto').createHash('sha256')
  return {write:b=>{h.update(b)},end:()=>h.digest('hex')}
 }
 function header({format,room,at,counts}){return {format,room,at,counts}}
 function* pages(image){
  for(const k of keys){
   for(let i=0;i<image[k].length;i+=perPage[k])
    yield JSON.stringify(image[k].slice(i,i+perPage[k]))
  }
 }
 function stream(chunks){
  const it=chunks[Symbol.asyncIterator]?.()||chunks[Symbol.iterator]()
  return new ReadableStream({
   async pull(controller){
    const next=await it.next()
    if(next.done)controller.close()
    else controller.enqueue(typeof next.value==='string'?encode(next.value):next.value)
   },
   async cancel(){await it.return?.()}
  })
 }
 function* file(image){
  yield '{"file":'+JSON.stringify(header(image)).slice(0,-1)
  for(const k of keys){
   yield ',"'+k+'":['
   for(let i=0;i<image[k].length;i+=perPage[k])
    yield (i?',':'')+JSON.stringify(image[k].slice(i,i+perPage[k])).slice(1,-1)
   yield ']'
  }
  yield ',"sha256":"'+image.sha256+'"}}'
 }
 function wire(image){
  return stream((function*(){
   yield JSON.stringify({...header(image),sha256:image.sha256})+'\n'
   for(const line of pages(image))yield line+'\n'
  })())
 }
 async function* lines(body){
  const reader=body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let tail='',done=false,total=0
  try{
   while(true){
    const item=await reader.read()
    if(item.done){done=true;break}
    total+=item.value.byteLength
    check(total<=limit+65536,'SIZE')
    const parts=(tail+decoder.decode(item.value,{stream:true})).split('\n')
    tail=parts.pop()
    check(tail.length<=pageLimit,'SIZE')
    for(const s of parts){check(s.length<=pageLimit,'SIZE');yield s}
   }
   check(!(tail+decoder.decode()).length)
  }finally{
   if(!done)await reader.cancel().catch(()=>{})
   reader.releaseLock()
  }
 }
 async function scan(meta,iter,visit){
  const h=hasher()
  let bytes=76 // final ,"sha256":"<64 hex characters>"
  const write=s=>{
   const b=encode(s)
   bytes+=b.byteLength
   check(bytes<=limit,'SIZE')
   return h.write(b)
  }
  await write(JSON.stringify(header(meta)).slice(0,-1))
  for(const k of keys){
   const n=meta.counts[k]
   check(Number.isSafeInteger(n)&&n>=0&&n<=100000)
   await write(',"'+k+'":[')
   for(let i=0;i<n;){
    const {value:line,done}=await iter.next()
    check(!done&&typeof line==='string'&&line[0]==='['&&line.at(-1)===']')
    const raw=encode(line)
    check(raw.length<=pageLimit,'SIZE')
    const rows=JSON.parse(line)
    check(rows.length>0&&rows.length<=perPage[k]&&rows.length+i<=n)
    await write((i?',':'')+line.slice(1,-1))
    if(visit)await visit(k,rows,raw)
    i+=rows.length
   }
   await write(']')
  }
  check((await iter.next()).done)
  await write('}')
  return {bytes,sha256:await h.end()}
 }
 async function seal(image){
  const {sha256}=await scan(image,pages(image))
  if(image.sha256!==undefined)check(sha256===image.sha256)
  return {...image,sha256}
 }
 async function receive(body,room,visit){
  const iter=lines(body)
  try{
   const {value,done}=await iter.next()
   check(!done&&value.length<1024)
   const meta=JSON.parse(value)
   check(meta.format==='processlens.team.v1'&&meta.room===room&&meta.counts&&Object.keys(meta.counts).length===4)
   check(Number.isSafeInteger(meta.at)&&meta.at>0&&meta.at<=8640000000000000)
   const result=await scan(meta,iter,visit)
   check(result.sha256===meta.sha256)
   return {...header(meta),...result}
  }finally{await iter.return()}
 }
 async function read(body,room,verifyOnly=false){
  const data={studies:[],revisions:[],events:[],audit:[]}
  const meta=await receive(body,room,verifyOnly?null:(key,rows)=>{data[key].push(...rows)})
  return verifyOnly?meta:{...header(meta),...data,sha256:meta.sha256}
 }
 return {limit,pageLimit,encode,stream,wire,read,receive,seal,download:image=>stream(file(image))}
})()
