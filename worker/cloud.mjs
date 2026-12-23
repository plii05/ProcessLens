import {DurableObject} from 'cloudflare:workers'
import app,{TeamRoom as SQLiteService} from './index.js'
import {liveEndpoint,LiveRoom} from './live.mjs'

// The portable server bundle and local Node adapter share HTTP handlers.
// Only the Cloudflare entrypoint owns hibernatable WebSocket connections.
export class TeamRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.live=new LiveRoom(ctx)
  this.service=new SQLiteService(ctx,()=>this.live.changed())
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
export default {
 fetch(request,env,ctx){
  if(new URL(request.url).pathname==='/api/team/live')return liveEndpoint(request,env)
  return app.fetch(request,env,ctx)
 }
}
