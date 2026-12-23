// Only this outer Worker sees the browser's HttpOnly cookie. The URL, a
// client-supplied room, and client-supplied upgrade headers are never trusted.
const deny=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const sessionPattern=/^S\.([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\.[a-f0-9]{64}$/
const isUpgrade=req=>req.method==='GET'&&req.headers.get('upgrade')?.toLowerCase()==='websocket'
export async function liveEndpoint(req,env){
 try{
  const url=new URL(req.url)
  if(url.protocol!=='https:'||url.search||url.pathname!=='/api/team/live'||req.headers.get('origin')!==url.origin)return deny(403)
  if(!isUpgrade(req))return deny(426)
  const match=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('__Host-pl_team='))
  if(match.length!==1)return deny(401)
  const session=match[0].slice('__Host-pl_team='.length)
  const room=sessionPattern.exec(session)?.[1]
  if(!room||room==='00000000-0000-4000-8000-000000000000')return deny(401)
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(session))
  const proof=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  const stub=env.TEAM_ROOMS.get(env.TEAM_ROOMS.idFromName(room))
  return await stub.fetch(new Request('https://room.internal/live',{
   headers:{Upgrade:'websocket','X-Pl-Room':room,'X-Pl-Proof':proof}
  }))
 }catch{return deny(503)}
}

// A client sends "ping" every 45s. Cloudflare replies without waking the room.
// A single alarm sweeps silent peers and ends idle sessions at their deadlines.
const silentMs=180000
const close=(ws,code)=>{
 try{ws.close(code)}catch{/* Peer already gone. */}
}
export class LiveRoom{
 constructor(ctx){
  this.ctx=ctx
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'))
 }
 rows(sql,...args){return this.ctx.storage.sql.exec(sql,...args).toArray()}
 async accept(req){
  const room=req.headers.get('X-Pl-Room'),proof=req.headers.get('X-Pl-Proof')
  if(!isUpgrade(req)||!room||!proof)return deny(401)
  if(!this.rows("SELECT 1 FROM sqlite_master WHERE type='table' AND name='team_space'").length)return deny(401)
  const now=Date.now()
  const [member]=this.rows(`SELECT id,role FROM team_members
   WHERE session=? AND active=1 AND until_ms>? AND EXISTS(SELECT 1 FROM team_space WHERE id=?)`,proof,now,room)
  if(!member)return deny(401)
  // One member can have multiple tabs but cannot exhaust the room's sockets.
  if(this.ctx.getWebSockets(member.id).filter(ws=>ws.readyState===1).length>=8)return deny(429)
  const [client,server]=Object.values(new WebSocketPair())
  const id=crypto.randomUUID()
  this.ctx.acceptWebSocket(server,[member.id])
  try{
   server.serializeAttachment({id,room,actor:member.id,role:member.role,proof,since:now})
   const deadline=this.fanout('presence',id)
   const alarm=await this.ctx.storage.getAlarm()
   if(Number.isFinite(deadline)&&(alarm===null||alarm>deadline))await this.ctx.storage.setAlarm(deadline)
   return new Response(null,{status:101,webSocket:client})
  }catch{
   close(server,1011)
   return deny(503)
  }
 }
 // Re-read active sessions before every dispatch, including after hibernation.
 // The hibernation attachment alone never grants access. Business data and
 // detailed audit entries stay behind the role-checked HTTP endpoints.
 fanout(type,opening,ignore){
  const peers=this.ctx.getWebSockets().filter(ws=>ws!==ignore&&ws.readyState===1)
  if(!peers.length)return Infinity
  const now=Date.now()
  const members=new Map(this.rows(`SELECT m.id,m.role,m.session,m.until_ms,t.id AS room
   FROM team_members m CROSS JOIN team_space t WHERE m.active=1 AND m.until_ms>? AND m.session IS NOT NULL`,now)
   .map(m=>[m.id,m]))
  const [{seq}]=this.rows('SELECT COALESCE(MAX(seq),0) AS seq FROM team_log')
  const allowed=[],ids=new Set()
  let deadline=Infinity
  for(const ws of peers){
   try{
    const a=ws.deserializeAttachment(),m=members.get(a?.actor)
    if(!m||m.room!==a.room||m.session!==a.proof){close(ws,4401);continue}
    if(m.role!==a.role){close(ws,4403);continue}
    const lastPing=this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime()??a.since
    if(lastPing+silentMs<=now){close(ws,4000);continue}
    deadline=Math.min(deadline,lastPing+silentMs,m.until_ms)
    ids.add(a.actor)
    allowed.push([ws,a])
   }catch{close(ws,1011)}
  }
  for(const [ws,a] of allowed){
   const notice={type:opening===a.id?'ready':type,room:a.room,actor:a.actor,online:ids.size,seq}
   if(a.role==='owner')notice.onlineIds=[...ids]
   try{ws.send(JSON.stringify(notice))}catch{close(ws,1011)}
  }
  return deadline
 }
 changed(){this.fanout('change')}
 disconnect(ws,code){
  // With the project's compatibility date, the server must finish the close
  // handshake. Reserved peer codes such as 1006 cannot go on the wire.
  if(code!==1006)close(ws,code===1000||code>=3000&&code<=4999?code:1000)
  this.fanout('presence',null,ws)
 }
 async alarm(){
  const next=this.fanout('presence')
  if(Number.isFinite(next))await this.ctx.storage.setAlarm(next)
 }
}
