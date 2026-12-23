import {DurableObject} from 'cloudflare:workers'
import app,{TeamRoom as SQLiteService} from './index.js'

// The portable server bundle and local Node adapter share the same handlers.
export class TeamRoom extends DurableObject{
 constructor(ctx,env){
  super(ctx,env)
  this.service=new SQLiteService(ctx)
 }
 fetch(request){return this.service.fetch(request)}
}
export default app
