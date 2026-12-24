// The archive has its own Durable Object alarm. TeamRoom's alarm remains
// dedicated to expiring WebSocket sessions. Nothing here is a public route.
import {ArchiveStore} from './archive.mjs'

const day=86400000,clock=18*3600000 // 02:00 Asia/Shanghai
export const nextRun=now=>Math.floor((now-clock)/day)*day+clock+day
const retries=[60000,300000,900000,3600000,14400000]
const codes=new Set(['SIZE','CORRUPT','CONTEXT','ARCHIVE_FULL','NOT_FOUND','INVALID','CONFLICT'])
const code=e=>codes.has(e?.message)?e.message:'ARCHIVE_OFFLINE'
const json=data=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
const validRoom=s=>typeof s==='string'&&/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(s)
export class ArchiveService{
 constructor(ctx,source){
  this.db=ctx.storage
  this.source=source
  this.store=new ArchiveStore(ctx)
  this.local=typeof this.db.setAlarm!=='function'
  this.exec=(sql,...args)=>this.db.sql.exec(sql,...args).toArray()
 }
 load(){
  this.exec(`CREATE TABLE IF NOT EXISTS vault_watch (
   singleton INTEGER PRIMARY KEY CHECK(singleton=1),room TEXT NOT NULL,
   due INTEGER NOT NULL,success INTEGER,failure INTEGER,issue TEXT,attempts INTEGER NOT NULL)`)
  return this.exec('SELECT * FROM vault_watch WHERE singleton=1')[0]
 }
 async arm(){
  if(this.local)return
  const due=this.load()?.due
  if(!due)return
  const alarm=await this.db.getAlarm()
  if(alarm===null||alarm>due)await this.db.setAlarm(due)
 }
 async ensure(room){
  if(!validRoom(room))throw Error('INVALID')
  const now=Date.now()
  const prior=this.load()
  if(!prior){
   this.exec('INSERT INTO vault_watch VALUES(1,?,?,NULL,NULL,NULL,0)',room,Math.min(nextRun(now),now+300000))
  }else if(prior.room!==room)throw Error('CONTEXT')
  await this.arm()
 }
 status(room){
  const v=this.load()
  if(!v||v.room!==room)throw Error('CONTEXT')
  return {...this.store.list(room,Date.now()),local:this.local,enabled:!this.local,
   next:this.local?null:v.due,lastSuccess:v.success,lastFailure:v.failure,error:v.issue,retries:v.attempts}
 }
 async alarm(){
  const current=this.load(),now=Date.now()
  if(!current||this.local)return
  if(current.due>now){await this.arm();return}
  // Arm a watchdog *before* the cross-object read, including on the last
  // runtime retry. An interrupted invocation can be safely replayed.
  await this.db.setAlarm(now+10*60000)
  try{
   const body=await this.source(current.room)
   const stamp=Date.now()
   await this.store.putStream(current.room,'daily',body,stamp)
   this.exec('UPDATE vault_watch SET due=?,success=?,attempts=0,issue=NULL WHERE singleton=1',nextRun(stamp),stamp)
  }catch(e){
   const n=current.attempts,stamp=Date.now(),next=nextRun(stamp)
   const due=n<retries.length?Math.min(next,stamp+retries[n]):next
   this.exec('UPDATE vault_watch SET due=?,failure=?,attempts=?,issue=? WHERE singleton=1',
    due,stamp,due===next?0:n+1,code(e))
   // Expire old copies even when the source team cannot be contacted.
   try{this.store.list(current.room,stamp)}catch{}
  }
  await this.db.setAlarm(this.load().due)
 }
 async fetch(request){
  try{
   const url=new URL(request.url)
   if(url.pathname==='/segments'){
    const room=url.searchParams.get('room'),kind=url.searchParams.get('kind')
    if(!['manual','safety'].includes(kind))throw Error('INVALID')
    await this.ensure(room)
    return json(await this.store.putStream(room,kind,request.body))
   }
   const {room,op,id}=await request.json()
   await this.ensure(room)
   if(op==='ensure')return json({ok:true,error:this.load().issue})
   if(op==='list')return json(this.status(room))
   if(op==='get')return new Response(await this.store.open(room,id),{headers:{'Cache-Control':'no-store'}})
   throw Error('INVALID')
  }catch(e){return Response.json({code:code(e)},{status:503})}
 }
}
export function archiveClient(namespace){
 if(!namespace)return null
 return async(room,op,fields={})=>{
  const stub=namespace.get(namespace.idFromName(room))
  const upload=op==='put'
  const url=upload?'https://archive.internal/segments?'+new URLSearchParams({room,kind:fields.kind}):'https://archive.internal/team'
  const res=await stub.fetch(new Request(url,upload?{method:'POST',body:fields.body,duplex:'half'}:
   {method:'POST',body:JSON.stringify({room,op,...fields})}))
  if(op==='get'&&res.ok)return res.body
  const data=await res.json()
  if(!res.ok)throw Error(data.code||'ARCHIVE_OFFLINE')
  return data
 }
}
