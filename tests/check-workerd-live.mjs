// Additional CI-only check on Linux. Run after npm run build and a temporary
// npm install --no-save --no-package-lock wrangler@4 ws@8. No cloud account,
// existing persistence directory, local credentials or production URL is used.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {request} from 'node:https'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import WebSocket from 'ws'

const host='127.0.0.1'
const port=await new Promise((ok,fail)=>{
 const s=createServer()
 s.on('error',fail).listen(0,host,()=>{const p=s.address().port;s.close(()=>ok(p))})
})
const origin='https://'+host+':'+port,password=crypto.randomUUID()
const dir=mkdtempSync(join(tmpdir(),'processlens-live-')),sockets=[]
let child,ca,logs='',startup=''
// This function is compiled only into the temporary worker below. Seed a
// second, isolated room via its existing SQLite transaction instead of making
// 10,000 network calls. Never change the worker source or any live binding.
function seedLargeRoom(exec,actor,now){
 const body=JSON.stringify({kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}})
 const text='复核记录'.repeat(125)
 const seq='WITH RECURSIVE ids(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM ids WHERE i<200) '
 for(let i=0;i<50;i++){
  const eid=crypto.randomUUID(),title='Study '+i
  exec("INSERT INTO exp_studies VALUES(?,?,?,'targeting',1,?)",eid,title,title.toLowerCase(),now)
  exec("INSERT INTO exp_revisions VALUES(?,1,?,?,?,'',NULL,?)",eid,now,actor.id,actor.name,body)
  const audit='INSERT INTO team_log(at,actor,display_name,role,action,subject,detail) '
  exec(audit+"VALUES(?,?,?,'owner','publish',?,'v1')",now,actor.id,actor.name,eid)
  exec(seq+"INSERT INTO exp_events(eid,v,at,author,display_name,note,type) SELECT ?,1,?,?,?,?,'comment' FROM ids",eid,now,actor.id,actor.name,text)
  exec(seq+audit+"SELECT ?,?,?,'owner','comment',?,'v1' FROM ids",now,actor.id,actor.name,eid)
 }
}
async function until(check,label,ms=8000){
 const end=Date.now()+ms
 while(Date.now()<end){
  if(child.exitCode!==null||child.signalCode)throw Error('wrangler exited before '+label)
  const value=await check()
  if(value)return value
  await pause(50)
 }
 throw Error('Timed out waiting for '+label)
}
function call(user,action,fields={},expected=200){
 return new Promise((ok,fail)=>{
  const req=request(origin+'/api/team',{method:'POST',ca,agent:false,timeout:30000,headers:{
   origin,cookie:user?.cookie||'','content-type':'application/json','x-processlens':'1'
  }},res=>{
   let text=''
   res.setEncoding('utf8')
   res.on('error',fail).on('data',chunk=>{text+=chunk}).on('end',()=>{
    try{
     assert.equal(res.statusCode,expected,action+' returned '+res.statusCode)
     const data=JSON.parse(text)
     const cookie=res.headers['set-cookie']?.[0]?.split(';')[0]
     if(cookie)data.cookie=cookie
     ok(data)
    }catch(error){fail(error)}
   })
  })
  req.on('error',fail).on('timeout',()=>req.destroy(Error('HTTPS timeout')))
  req.end(JSON.stringify({action,room:user?.team.id,actor:user?.actor.id,...fields}))
 })
}
async function connect(user){
 const ws=new WebSocket('wss://'+host+':'+port+'/api/team/live',{
  ca,origin,headers:{Cookie:user.cookie},handshakeTimeout:5000
 })
 sockets.push(ws)
 const client={ws,events:[]}
 ws.on('error',e=>{client.error=e.message}).on('close',code=>{client.closed=code})
 ws.on('message',data=>{
  const s=data.toString()
  if(s==='pong'){client.pong=true;return}
  try{client.events.push(JSON.parse(s))}catch{client.error='Malformed socket frame'}
 })
 const ready=await until(()=>{
  if(client.error)throw Error(client.error)
  return client.events.find(x=>x.type==='ready')
 },'WebSocket ready')
 assert.equal(ready.room,user.team.id)
 assert.equal(ready.actor,user.actor.id)
 ws.send('ping')
 await until(()=>client.pong,'WebSocket auto-response')
 return client
}
try{
 mkdirSync(join(dir,'worker'))
 for(const name of ['index.js','cloud.mjs','live.mjs','schedule.mjs','archive.mjs','image.mjs'])copyFileSync('worker/'+name,join(dir,'worker',name))
 const probe=join(dir,'worker','index.js')
 const match='const stamp=()=>one(\'SELECT COALESCE(MAX(seq),0) AS n FROM team_log\').n'
 const bundle=readFileSync(probe,'utf8')
 assert.equal(bundle.split(match).length,2)
 writeFileSync(probe,bundle.replace(match,()=>match+"\n if(action==='create'&&input.team==='Size fixture')("+seedLargeRoom.toString()+")(exec,actor,now)\n"))
 // Only the isolated test copy shortens the initial five-minute delay.
 const schedule=join(dir,'worker','schedule.mjs')
 const source=readFileSync(schedule,'utf8')
 assert(source.includes('now+300000'))
 writeFileSync(schedule,source.replace('now+300000','now+1800'))
 const config=readFileSync('wrangler.toml','utf8').replace(/\[build\]\s*command\s*=.*\n/,'')
 assert(!/\bremote\s*=\s*true/.test(config),'Test may only use local bindings')
 writeFileSync(join(dir,'wrangler.toml'),config)
 writeFileSync(join(dir,'.dev.vars'),'PROCESSLENS_TEAM_PASSWORD='+password+'\n',{mode:0o600})
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
  '-subj','/CN='+host,'-addext','subjectAltName=IP:'+host,'-keyout','key.pem','-out','cert.pem'],
  {cwd:dir,stdio:'ignore'})
 ca=readFileSync(join(dir,'cert.pem'))
 child=spawn(resolve('node_modules/.bin/wrangler'),['dev','--local','--ip',host,'--port',String(port),
  '--local-protocol','https','--https-cert-path','cert.pem','--https-key-path','key.pem',
  '--persist-to','./test-state'],{
   cwd:dir,detached:true,stdio:['ignore','pipe','pipe'],env:{
    PATH:process.env.PATH,HOME:dir,CI:'true',CLOUDFLARE_CF_FETCH_ENABLED:'false',
    WRANGLER_SEND_METRICS:'false',WRANGLER_SEND_ERROR_REPORTS:'false',NO_UPDATE_NOTIFIER:'1'
   }
  })
 child.on('error',e=>{startup=e.message})
 for(const stream of [child.stdout,child.stderr])stream.on('data',s=>{logs=(logs+s).slice(-3000)})
 await until(async()=>{
  try{return (await call(null,'status')).ready}catch(e){startup=e.message;return false}
 },'temporary HTTPS worker',45000)
 const owner=await call(null,'create',{team:'Local verification',name:'Owner',password})
 const initial=await call(owner,'database')
 assert(initial.archive?.enabled&&initial.archive.next>0,'Expected independent archive binding')
 const first=await connect(owner)
 const invite=await call(owner,'invite',{role:'editor'})
 const editor=await call(null,'join',{key:invite.invitation,name:'Editor'})
 const second=await connect(editor)
 await until(()=>first.events.some(x=>x.online===2&&x.onlineIds?.includes(editor.actor.id)),'two live members')
 assert.equal(second.events[0].onlineIds,undefined)
 const event=(client,seq)=>until(()=>client.events.some(x=>x.type==='change'&&x.seq===seq),'change '+seq)
 const published=await call(editor,'publish',{title:'Local campaign',base:0,
  payload:{kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}})
 await event(first,published.stamp)
 const inbox=await call(owner,'inbox')
 assert.equal(inbox.unread,1)
 assert.equal(inbox.inbox.items[0].pending,true)
 const manual=(await call(owner,'snapshot')).item
 assert.equal(manual.kind,'manual')
 await call(editor,'recoveryPreview',{id:manual.id},403)
 const approved=await call(owner,'review',{id:published.experiment.id,base:1,stage:'approved',note:'Local review'})
 await event(second,approved.stamp)
 assert.equal((await call(editor,'inbox')).inbox.items[0].type,'approved')
 assert(!/Local review|Local campaign/.test(JSON.stringify(second.events)))
 const stats=(await call(owner,'database')).database
 assert(stats.healthy&&stats.bytes>0)
 const snapshot=(await call(owner,'backup',{record:true})).database
 const page=(await call(owner,'backup',{part:'revisions',mark:snapshot.mark,offset:0})).database
 assert.equal(page.rows.length,1)
 assert.equal(page.rows[0].eid,published.experiment.id)
 const daily=await until(async()=>{
  const report=await call(owner,'database')
  if(report.archive?.error)throw Error('Scheduled copy failed: '+report.archive.error)
  return report.archive?.items.find(x=>x.kind==='daily')
 },'fresh SQLite archive alarm',16000)
 assert.equal((await call(owner,'snapshotDownload',{id:daily.id})).file.sha256,daily.sha256)
 // Dispatch uses the same authenticated room and change notifications. Keep
 // its ordinal queue separate from revisions, even across a full rewind.
 const queueId=crypto.randomUUID(),past=Date.now()-30000
 const manifest={id:queueId,kind:'contact',dues:Array(500).fill(past)}
 const created=await call(owner,'dispatchCreate',manifest)
 assert.equal(created.dispatch.board.tasks.length,500)
 await event(second,created.stamp)
 const claim={id:queueId,no:1,version:0,requestId:crypto.randomUUID(),op:'claim'}
 const claims=await Promise.all([call(editor,'dispatchUpdate',claim),call(editor,'dispatchUpdate',claim)])
 assert.equal(claims[0].stamp,claims[1].stamp)
 await event(first,claims[0].stamp)
 assert.deepEqual((await call(editor,'sync')).dispatchDue,{mine:1,overdue:1})
 await call(owner,'dispatchUpdate',{...claim,requestId:crypto.randomUUID()},409)
 const done={...claim,requestId:crypto.randomUUID(),op:'done',version:1,at:past,cost:8.25,reason:''}
 const finished=await call(editor,'dispatchUpdate',done)
 await event(first,finished.stamp)
 assert.equal(finished.dispatch.boards[0].done,1)
 assert.equal(finished.dispatch.boards[0].open,499)
 assert(!JSON.stringify(first.events).includes(queueId))
 assert(!JSON.stringify(second.events).includes(queueId))
 const preview=await call(owner,'recoveryPreview',{id:manual.id})
 assert.equal(preview.impact.changed,1)
 const confirm={id:manual.id,token:preview.token,confirmation:'RESTORE'}
 const result=await call(owner,'recover',confirm)
 assert(result.epoch>0&&result.safety.kind==='safety')
 await call(owner,'recover',confirm,409)
 const rolled=await call(editor,'detail',{id:published.experiment.id})
 await event(second,rolled.stamp)
 assert.equal(rolled.experiment.stage,'pending')
 await call(editor,'comment',{id:published.experiment.id,base:1,note:'cached page'},409)
 const undoId=result.safety.id,undo=await call(owner,'recoveryPreview',{id:undoId})
 await call(owner,'recover',{id:undoId,token:undo.token,confirmation:'RESTORE'})
 assert.equal((await call(editor,'detail',{id:published.experiment.id})).experiment.stage,'approved')
 console.log('PASS · separate SQLite object, real workerd alarm, snapshot download, restore, stale-client refusal and undo')
 await call(editor,'dispatchUpdate',done,409)
 const trace=(await call(owner,'dispatchHistory',{id:queueId,no:1})).dispatch
 assert.equal(trace.board.tasks[0].state,'done')
 assert.deepEqual(trace.history.map(x=>x.op),['claim','done'])
 assert.equal(trace.history[1].cost,8.25)
 console.log('PASS · workerd 500 anonymous tasks, live reminders, idempotent claims and durable execution after restore')
 await call(owner,'revoke',{id:editor.actor.id,previous:'editor'})
 await until(()=>second.closed,'editor disconnect')
 assert.equal(second.closed,4401)
 await call(editor,'sync',{},401)
 console.log('PASS · local workerd TLS, two WebSockets, SQLite commit, review, inbox, backup and revocation')
 const sizeOwner=await call(null,'create',{team:'Size fixture',name:'Reviewer',password})
 const sizeBefore=(await call(sizeOwner,'database')).database
 assert.equal(sizeBefore.counts.events,10000)
 assert(sizeBefore.snapshot.bytes>16*1024*1024&&!sizeBefore.snapshot.blocked)
 const big=(await call(sizeOwner,'snapshot')).item
 assert.equal(big.bytes,sizeBefore.snapshot.bytes)
 const changed=sizeOwner.experiments[0]
 await call(sizeOwner,'publish',{id:changed.id,base:1,
  payload:{kind:'targeting',settings:{coverage:40,margin:30,cost:.05,fixed:0,offer:'learned'}}})
 const check=await call(sizeOwner,'recoveryPreview',{id:big.id})
 assert.equal(check.impact.changed,1)
 const restored=await call(sizeOwner,'recover',{id:big.id,token:check.token,confirmation:'RESTORE'})
 assert(restored.recovered&&restored.safety.bytes>=big.bytes)
 const undoCheck=await call(sizeOwner,'recoveryPreview',{id:restored.safety.id})
 assert.equal(undoCheck.impact.changed,1)
 const reversed=await call(sizeOwner,'recover',{id:restored.safety.id,token:undoCheck.token,confirmation:'RESTORE'})
 assert(reversed.recovered)
 assert.equal((await call(sizeOwner,'database')).database.counts.events,10000)
 console.log('PASS · isolated workerd, 10000 comments, preview, restore and undo · snapshot bytes',big.bytes)
}catch(error){
 console.error(startup,logs.replaceAll(password,'[redacted]'))
 throw error
}finally{
 for(const ws of sockets)ws.terminate()
 if(child?.pid){
  try{process.kill(-child.pid,'SIGTERM')}catch{}
  await pause(400)
  try{process.kill(-child.pid,'SIGKILL')}catch{}
 }
 rmSync(dir,{recursive:true,force:true})
}
