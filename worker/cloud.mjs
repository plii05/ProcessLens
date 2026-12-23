import {DurableObject} from 'cloudflare:workers'
import app,{TeamRoom as SQLiteService} from './index.js'
import {ArchiveService,archiveClient} from './schedule.mjs'
import {liveEndpoint,LiveRoom} from './live.mjs'

// The portable server bundle and local Node adapter share HTTP handlers.
// Only the Cloudflare entrypoint owns hibernatable WebSocket connections.
export class TeamRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.live=new LiveRoom(ctx)
  this.service=new SQLiteService(ctx,()=>this.live.changed(),archiveClient(env?.TEAM_ARCHIVES))
 }
 fetch(request){
  if(new URL(request.url).pathname==='/live')return this.live.accept(request)
  return this.service.fetch(request)
 }
 // Only ping is accepted, via the runtime's automatic response. All writes
 // require the normal HTTP transaction, authorization and version checks.
 webSocketMessage(ws){this.live.disconnect(ws,4001)}
 webSocketClose(ws,code){this.live.disconnect(ws,code)}
 webSocketError(ws){this.live.disconnect(ws,4002)}
 alarm(){return this.live.alarm()}
}
// Only the private TEAM_ARCHIVES binding reaches this class. A scheduled
// read addresses the corresponding TeamRoom, never a user-supplied URL.
export class TeamArchive extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.vault=new ArchiveService(ctx,async room=>{
   const stub=env.TEAM_ROOMS.get(env.TEAM_ROOMS.idFromName(room))
   const response=await stub.fetch(new Request('https://room.internal/snapshot',{
    method:'POST',body:JSON.stringify({room})
   }))
   if(!response.ok)throw Error((await response.json()).code)
   return response.text()
  })
 }
 fetch(req){return this.vault.fetch(req)}
 alarm(){return this.vault.alarm()}
}
export default {
 fetch(request,env,ctx){
  if(new URL(request.url).pathname==='/api/team/live')return liveEndpoint(request,env)
  return app.fetch(request,env,ctx)
 }
}
