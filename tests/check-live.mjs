// Exercise the Cloudflare entrypoint using real SQLite transactions and fake
// hibernating peers. This test runs before worker/index.js is built.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {registerHooks} from 'node:module'
const script=source=>'data:text/javascript,'+encodeURIComponent(source)
const source=file=>JSON.stringify(new URL('../worker/'+file,import.meta.url).href)
const hooks=registerHooks({resolve(specifier,context,next){
 if(specifier==='cloudflare:workers')return {shortCircuit:true,url:script('export class DurableObject {}')}
 if(specifier==='./index.js'&&context.parentURL?.endsWith('/worker/cloud.mjs'))
  return {shortCircuit:true,url:script('export {default} from '+source('service.mjs')+';export {TeamRoom} from '+source('team.mjs'))}
 return next(specifier,context)
}})
const {default:app,TeamRoom}=await import('../worker/cloud.mjs')
hooks.deregister()

const NativeResponse=Response,now=Date.now
let clock=now()
Date.now=()=>clock
class Socket{
 readyState=1
 frames=[]
 close(code){this.closed=code;this.readyState=2}
 send(data){
  if(this.broken)throw Error('Peer disconnected')
  assert.equal(this.readyState,1)
  this.frames.push(JSON.parse(data))
 }
 serializeAttachment(a){this.a=structuredClone(a)}
 deserializeAttachment(){return structuredClone(this.a)}
 get last(){return this.frames.at(-1)}
}
globalThis.WebSocketPair=class{constructor(){const server=new Socket();return [{peer:server},server]}}
globalThis.WebSocketRequestResponsePair=class{constructor(ping,pong){assert.equal(ping,'ping');assert.equal(pong,'pong')}}
globalThis.Response=class extends NativeResponse{
 constructor(body,opts){
  if(opts?.status!==101){super(body,opts);return}
  super(null)
  Object.defineProperty(this,'status',{value:101})
  this.webSocket=opts.webSocket
 }
}
function makeRoom(){
 const db=new DatabaseSync(':memory:'),sockets=[]
 const storage={
  sql:{exec(query,...args){const rows=db.prepare(query).all(...args);return {toArray:()=>rows}}},
  transactionSync(fn){
   db.exec('BEGIN')
   try{const data=fn();db.exec('COMMIT');return data}
   catch(error){db.exec('ROLLBACK');throw error}
  },
  alarm:null,getAlarm(){return this.alarm},setAlarm(t){this.alarm=t}
 }
 const ctx={
  storage,acceptWebSocket(ws,tags){ws.tags=tags;sockets.push(ws)},
  getWebSockets(tag){return sockets.filter(ws=>!tag||ws.tags.includes(tag))},
  setWebSocketAutoResponse(){},getWebSocketAutoResponseTimestamp(ws){return ws.ping||null}
 }
 let room=new TeamRoom(ctx,{})
 return {db,storage,sockets,
  fetch(req){
   if(req.method==='GET'){
    assert.equal(req.url,'https://room.internal/live')
    assert.equal(req.headers.has('cookie'),false)
    assert.match(req.headers.get('x-pl-proof'),/^[a-f0-9]{64}$/)
   }
   return room.fetch(req)
  },
  wake(){room=new TeamRoom(ctx,{});return room},
  async sweep(){storage.alarm=null;await room.alarm()}
 }
}
const origin='https://live.invalid',password='Only for the offline test'
const rooms=new Map()
const env={PROCESSLENS_PASSWORD:password,LOGIN_LIMIT:{limit:()=>({success:true})},
 TEAM_ROOMS:{idFromName:x=>x,get(id){
  if(!rooms.has(id))rooms.set(id,makeRoom())
  return rooms.get(id)
 }}
}
async function action(user,action,data={},status=200){
 const res=await app.fetch(new Request(origin+'/api/team',{method:'POST',
  headers:{origin,'content-type':'application/json','x-processlens':'1',cookie:user?.cookie||''},
  body:JSON.stringify({action,room:user?.room,actor:user?.id,...data})}),env)
 const result=await res.json()
 assert.equal(res.status,status,action+' '+(result.code||''))
 if(result.actor)Object.assign(result,{id:result.actor.id,room:result.team.id,cookie:res.headers.get('set-cookie')?.split(';')[0]||user.cookie})
 return result
}
const handshake=(cookie='',headers={},url=origin+'/api/team/live')=>app.fetch(
 new Request(url,{headers:{origin,upgrade:'websocket',cookie,...headers}}),env)
async function open(user,headers={}){
 const r=await handshake(user.cookie,headers)
 assert.equal(r.status,101)
 const ws=r.webSocket.peer
 assert.equal(ws.last.type,'ready')
 assert.equal(ws.last.actor,user.id)
 assert.equal(ws.last.room,user.room)
 assert(!JSON.stringify(ws.a).includes(user.cookie.split('=')[1]))
 return ws
}
try{
 assert.equal((await handshake()).status,401)
 assert.equal((await handshake('',{upgrade:''})).status,426)
 assert.equal((await handshake('',{origin:'https://foreign.invalid'})).status,403)
 assert.equal((await handshake('',{},origin+'/api/team/live?extra=1')).status,403)
 assert.equal((await handshake('',{origin:'http://live.invalid'},'http://live.invalid/api/team/live')).status,403)
 assert.equal(rooms.size,0)
 const create=()=>action(null,'create',{password,name:'Owner',team:'Test team'})
 const a=await create(),b=await create()
 const home=rooms.get(a.room)
 assert.equal((await handshake(a.cookie+'; '+a.cookie)).status,401)
 assert.equal((await handshake(a.cookie.replace(a.room,b.room))).status,401)
 const owner=await open(a,{'x-pl-room':b.room,'x-pl-proof':'untrusted'})
 assert.equal(home.storage.alarm,clock+180000)
 assert.equal(owner.last.online,1)
 const copy=await open(a),other=await open(b)
 assert.deepEqual(copy.last.onlineIds,[a.id])
 assert.equal(owner.last.type,'presence')
 assert.equal(owner.last.online,1)
 const invitation=(await action(a,'invite',{role:'editor'})).invitation
 const e=await action(null,'join',{name:'Editor',key:invitation})
 const editor=await open(e)
 assert.equal(editor.last.online,2)
 assert.deepEqual(owner.last.onlineIds,[a.id,e.id])
 assert.deepEqual(Object.keys(editor.last).sort(),['actor','online','room','seq','type'])
 assert.equal(other.frames.length,1)
 const wake=home.wake() // hibernation loses instance state; socket attachments survive
 const fields={title:'Private campaign',base:0,note:'Secret note',
  payload:{kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}}
 const first=await action(e,'publish',fields)
 assert.equal(owner.last.type,'change')
 assert.equal(editor.last.seq,first.stamp)
 assert(!/Secret|Private|coverage/.test(JSON.stringify(editor.frames)))
 const count=owner.frames.length
 await action(e,'sync')
 await action(e,'publish',fields,409)
 assert.equal(owner.frames.length,count,'a read or rejected write must not broadcast')
 copy.broken=true
 const ref={id:first.experiment.id,base:1}
 await action(a,'review',{...ref,note:'Private decision',stage:'approved'})
 assert.equal(copy.closed,1011)
 assert.equal(editor.last.seq,first.stamp+1)
 assert.equal(other.frames.length,1)
 const oldCount=editor.frames.length
 await action(a,'role',{id:e.id,previous:'editor',role:'viewer'})
 assert.equal(editor.closed,4403)
 assert.equal(editor.frames.length,oldCount)
 assert.equal(owner.last.online,1)
 const viewer=await open(e)
 await action(a,'revoke',{id:e.id,previous:'viewer'})
 assert.equal(viewer.closed,4401)
 assert.equal((await handshake(e.cookie)).status,401)
 const rotated=await action(a,'rotate')
 assert.equal(owner.closed,4401)
 assert.equal((await handshake(a.cookie)).status,401)
 const replacement=await open(rotated),bad=await open(rotated)
 wake.webSocketMessage(bad,'not an HTTP action')
 assert.equal(bad.closed,4001)
 const another=await open(rotated)
 wake.webSocketClose(another,1000)
 assert.equal(another.closed,1000)
 await action(rotated,'logout')
 assert.equal(replacement.closed,4401)
 assert.equal((await handshake(rotated.cookie)).status,401)
 const login=await action(null,'login',{key:rotated.personal})
 const idle=await open(login),active=await open(login)
 clock+=180001
 active.ping=new Date(clock-45000)
 await home.sweep()
 assert.equal(idle.closed,4000)
 assert.equal(active.readyState,1)
 assert.equal(home.storage.alarm,clock+135000)
 clock+=12*3600*1000
 active.ping=new Date(clock)
 await home.sweep()
 assert.equal(active.closed,4401)
 assert.equal(home.storage.alarm,null)
 assert.equal((await handshake(login.cookie)).status,401)
 console.log('PASS · same-origin upgrades, session isolation, post-commit changes, unique presence, hibernation, revocation, expiry and stale sockets')
}finally{
 for(const room of rooms.values())room.db.close()
 Date.now=now
 globalThis.Response=NativeResponse
 delete globalThis.WebSocketPair
 delete globalThis.WebSocketRequestResponsePair
}
