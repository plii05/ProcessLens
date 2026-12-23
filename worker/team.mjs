import {teamBackup} from './backup.mjs'
import {teamInbox} from './inbox.mjs'
import {versionStore} from './versions.mjs'
import TeamAssets from '../web/team-assets.js'

// The outer Worker is the only public boundary. A room never receives cookies,
// the creation password or plaintext credentials. Room IDs are routing keys only.
const roomTTL=43200
const healthRoom='00000000-0000-4000-8000-000000000000'
const roomReply=(value,status=200)=>Response.json(value,{status,headers:{
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
}})
class TeamError extends Error{
 constructor(code,status){super(code);this.code=code;this.status=status}
}
function teamFail(code='INVALID',status=400){throw new TeamError(code,status)}
function teamError(e){
 return e instanceof TeamError?roomReply({code:e.code},e.status):roomReply({code:'UNAVAILABLE'},503)
}
const roomBytes=text=>new TextEncoder().encode(text)
async function roomDigest(v){
 const buf=await crypto.subtle.digest('SHA-256',roomBytes(v))
 return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')
}
const roomKey=(prefix,id)=>[prefix,id,crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')].join('.')
const roomRef=(s,prefix)=>{
 const match=/^([ISK])\.([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\.[a-f0-9]{64}$/.exec(s)
 return match&&match[1]===prefix&&match[2]!==healthRoom?match[2]:null
}
async function teamInput(req){
 if(!req.body||Number(req.headers.get('content-length'))>16384)teamFail('SIZE',413)
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
 let raw='',n=0
 try{
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   n+=value.byteLength
   if(n>16384){await reader.cancel();teamFail('SIZE',413)}
   raw+=decoder.decode(value,{stream:true})
  }
  const body=JSON.parse(raw+decoder.decode())
  if(!body||Array.isArray(body)||typeof body!=='object'||typeof body.action!=='string')teamFail()
  return body
 }catch(e){if(e instanceof TeamError)throw e;teamFail()}
}
export async function teamEndpoint(req,env){
 try{
  const url=new URL(req.url)
  const local=env.PROCESSLENS_LOOPBACK==='1'&&url.protocol==='http:'&&url.hostname==='127.0.0.1'
  if(req.method!=='POST'||req.headers.get('origin')!==url.origin||req.headers.get('x-processlens')!=='1'||
   req.headers.get('content-type')!=='application/json'||url.search||!local&&url.protocol!=='https:')teamFail('ORIGIN',403)
  if(!env.TEAM_ROOMS)teamFail('UNBOUND',503)
  const input=await teamInput(req),{action}=input
  const auth=['create','login','join'].includes(action)
  const name=local?'pl_local_team':'__Host-pl_team'
  const current=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''
  const setup=(env.PROCESSLENS_TEAM_PASSWORD||env.PROCESSLENS_PASSWORD||'').trim()
  const allowed=local||([...setup].length>=12&&setup.length<=128&&!/^sk-/i.test(setup)&&setup!==env.OPENAI_API_KEY?.trim())
  let id=roomRef(current,'S'),raw=auth?String(input.key||'').trim():current
  const bootstrap=input.password
  delete input.key
  delete input.password
  if(auth){
   if(!local){
    if(!env.LOGIN_LIMIT?.limit)teamFail('UNAVAILABLE',503)
    const limit=await env.LOGIN_LIMIT.limit({key:'team:'+(req.headers.get('CF-Connecting-IP')||'unknown')})
    if(!limit.success)teamFail('SLOW',429)
   }
   if(action==='create'){
    if(!allowed)teamFail('SETUP',503)
    if(!local){
     if(typeof bootstrap!=='string')teamFail('SETUP_DENIED',401)
     const key=await crypto.subtle.importKey('raw',roomBytes(setup),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
     const check=s=>roomBytes('team-create:'+s)
     const sig=await crypto.subtle.sign('HMAC',key,check(setup))
     if(!await crypto.subtle.verify('HMAC',key,sig,check(bootstrap.trim())))teamFail('SETUP_DENIED',401)
    }
    id=crypto.randomUUID()
   }else id=roomRef(raw,action==='join'?'I':'K')
   if(!id)teamFail('DENIED',401)
  }
  const cookie=(key,seconds)=>name+'='+key+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds+(local?'':'; Secure')
  if(!id&&action!=='status')teamFail('SIGN_IN',401)
  const ping=!id
  if(ping)id=healthRoom
  const session=auth||action==='rotate'?roomKey('S',id):''
  const personal=['create','join','rotate'].includes(action)?roomKey('K',id):''
  const invitation=action==='invite'?roomKey('I',id):''
  const secret=async s=>s?roomDigest(s):null
  const body={input:ping?{action:'ping'}:input,room:id,proof:await secret(raw),session:await secret(session),
   personal:await secret(personal),invitation:await secret(invitation)}
  const stub=env.TEAM_ROOMS.get(env.TEAM_ROOMS.idFromName(id))
  const result=await stub.fetch(new Request('https://room.internal/team',{method:'POST',body:JSON.stringify(body)}))
  const data=await result.json()
  const expired=result.status===401&&!auth
  if(!result.ok&&!expired)return roomReply({code:data.code},result.status)
  const res=roomReply({...data,local,canCreate:allowed,...(result.ok&&personal?{personal}:{}),
   ...(result.ok&&invitation?{invitation}:{})},result.status)
  // An old request can finish after another tab signs into a different room.
  // Only a successful, context-checked sign-out may expire the shared cookie.
  if(result.ok&&action==='logout')res.headers.set('Set-Cookie',cookie('',0))
  else if(session&&result.ok)res.headers.set('Set-Cookie',cookie(session,roomTTL))
  return res
 }catch(e){return teamError(e)}
}

export class TeamRoom{
 constructor(ctx,afterCommit){
  this.storage=ctx.storage
  this.afterCommit=typeof afterCommit==='function'?afterCommit:null
 }
 async fetch(req){
  try{
   const request=await req.json()
   const exec=(sql,...args)=>this.storage.sql.exec(sql,...args).toArray()
   let committed=false
   const bytes=request.input.action==='database'?this.storage.sql.databaseSize??null:null
   const data=this.storage.transactionSync(()=>teamTransaction(exec,request,bytes,()=>{committed=true}))
   // Delivery is best effort. A failed push must never turn a committed write into a retry.
   if(committed&&this.afterCommit){
    try{this.afterCommit()?.catch?.(()=>{})}catch{}
   }
   return roomReply(data)
  }catch(e){return teamError(e)}
 }
}

function teamTransaction(exec,{input,room,proof,session,personal,invitation},bytes,onChange){
 const one=(...args)=>exec(...args)[0]
 const {action}=input,now=Date.now()
 if(action==='ping'){
  // No tenant data or writes on the public readiness check.
  if(one('SELECT 1 AS healthy').healthy!==1)teamFail('UNAVAILABLE',503)
  return {ready:true}
 }
 const deny=()=>teamFail('DENIED',401)
 const forbid=()=>teamFail('FORBIDDEN',403)
 const limit=()=>teamFail('QUOTA',429)
 const clean=(v,max=32)=>{
  if(typeof v!=='string'||!v.trim()||[...v.trim()].length>max||/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v))teamFail()
  return v.trim()
 }
 const role=v=>['editor','reviewer','viewer'].includes(v)?v:teamFail()
 if(action==='create'){
  exec('CREATE TABLE IF NOT EXISTS team_space(id TEXT PRIMARY KEY, name TEXT NOT NULL)')
  if(one('SELECT id FROM team_space'))teamFail('DUPLICATE',409)
  exec('INSERT INTO team_space VALUES(?,?)',room,clean(input.team,60))
  exec(`CREATE TABLE team_members(id TEXT PRIMARY KEY,name TEXT NOT NULL, alias TEXT UNIQUE NOT NULL, role TEXT NOT NULL,
    credential TEXT UNIQUE, session TEXT UNIQUE, until_ms INTEGER, active INTEGER NOT NULL, created INTEGER NOT NULL)`)
  exec('CREATE TABLE team_invites(id TEXT PRIMARY KEY,role TEXT NOT NULL,proof TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL)')
  exec(`CREATE TABLE team_log(seq INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,display_name TEXT NOT NULL,
   role TEXT NOT NULL,action TEXT NOT NULL,subject TEXT NOT NULL,detail TEXT NOT NULL)`)
 }else if(!one("SELECT name FROM sqlite_master WHERE type='table' AND name='team_space'"))deny()
 const team=one('SELECT * FROM team_space WHERE id=?',room)
 if(!team)deny()
 let actor
 const log=(event,subject='',detail='')=>{
  onChange()
  exec('INSERT INTO team_log(at,actor,display_name,role,action,subject,detail) VALUES(?,?,?,?,?,?,?)',
    now,actor.id,actor.name,actor.role,event,subject,detail)
 }
 const me='SELECT id,name,role FROM team_members WHERE active=1 AND '
 const auth=['create','join','login'].includes(action)
 if(action==='create'||action==='join'){
  let r='owner',subject=room
  if(action==='join'){
   const invite=one('SELECT * FROM team_invites WHERE proof=? AND expires>?',proof,now)
   if(!invite)deny()
   subject=invite.id;r=invite.role
   exec('DELETE FROM team_invites WHERE id=?',invite.id)
  }
  const name=clean(input.name),alias=name.normalize('NFKC').toLowerCase()
  if(one('SELECT id FROM team_members WHERE alias=?',alias))teamFail('DUPLICATE',409)
  if(one('SELECT count(*) AS n FROM team_members').n>=100)limit()
  actor={name,id:crypto.randomUUID(),role:r}
  exec('INSERT INTO team_members VALUES(?,?,?,?,?,?,?,?,?)',actor.id,name,alias,r,personal,session,now+roomTTL*1000,1,now)
  log(action,subject,r)
 }else if(action==='login'){
  actor=one(me+'credential=?',proof)
  if(!actor)deny()
  exec('UPDATE team_members SET session=?,until_ms=? WHERE id=?',session,now+roomTTL*1000,actor.id)
  log('login',actor.id)
 }else{
  actor=one(me+'session=? AND until_ms>?',proof,now)
  if(!actor)teamFail('SIGN_IN',401)
  if(action!=='status'&&(input.room!==room||input.actor!==actor.id))teamFail('CONTEXT',409)
 }
 if(action==='logout'){
  exec('UPDATE team_members SET session=NULL,until_ms=0 WHERE id=?',actor.id)
  log('logout',actor.id)
  return {ready:true}
 }
 const owner=actor.role==='owner'
 const store=versionStore(exec,p=>{try{return TeamAssets.validate(p)}catch{teamFail()}},teamFail,log)
 const stamp=()=>one('SELECT COALESCE(MAX(seq),0) AS n FROM team_log').n
 // The lightweight reconciliation check also catches permission changes on reconnect.
 if(action==='sync')return {actor,team,stamp:stamp(),...teamInbox(exec,input,actor,teamFail)}
 const extra={}
 if(action==='invite'){
  if(!owner)forbid()
  exec('DELETE FROM team_invites WHERE expires<=?',now)
  if(one('SELECT COUNT(*) AS n FROM team_invites').n>=30)limit()
  const id=crypto.randomUUID(),r=role(input.role)
  exec('INSERT INTO team_invites VALUES(?,?,?,?)',id,r,invitation,now+86400000)
  log(action,id,r)
 }else if(action==='cancel'){
  if(!owner)forbid()
  const row=one('SELECT id FROM team_invites WHERE id=?',clean(input.id,40))
  if(!row)teamFail('NOT_FOUND',404)
  exec('DELETE FROM team_invites WHERE id=?',row.id)
  log(action,row.id)
 }else if(action==='role'||action==='revoke'){
  if(!owner)forbid()
  const member=one(me+'id=?',clean(input.id,40))
  if(!member)teamFail('NOT_FOUND',404)
  if(member.role==='owner'||member.id===actor.id)forbid()
  if(member.role!==input.previous)teamFail('CONFLICT',409)
  if(action==='role'){
   const r=role(input.role)
   exec('UPDATE team_members SET role=? WHERE id=?',r,member.id)
   log(action,member.id,member.role+' → '+r)
  }else{
   exec('UPDATE team_members SET active=0,credential=NULL,session=NULL,until_ms=0 WHERE id=?',member.id)
   log(action,member.id,member.role)
  }
 }else if(action==='rotate'){
  exec('UPDATE team_members SET credential=?,session=?,until_ms=? WHERE id=?',personal,session,now+roomTTL*1000,actor.id)
  log('rotate',actor.id)
 }else if(action==='audit'){
  if(!owner&&actor.role!=='reviewer')forbid()
  const before=input.before??Number.MAX_SAFE_INTEGER
  if(!Number.isSafeInteger(before)||before<1)teamFail()
  const events=exec('SELECT seq,at,actor,display_name AS name,role,action,subject,detail FROM team_log WHERE seq<? ORDER BY seq DESC LIMIT 51',before)
  extra.events=events.slice(0,50)
  extra.before=events.length>50?events[49].seq:null
 }else if(action==='database'||action==='backup'){
  if(!owner)forbid()
  extra.database=teamBackup(exec,input,actor,team,teamFail,log,bytes)
  if(action==='backup')return {database:extra.database}
 }else if(!auth&&!['status','inbox','read','readAll'].includes(action)){
  if(!['publish','restore','detail','comment','review'].includes(action))teamFail()
  extra.experiment=store.perform(input,actor,now)
 }
 const members=owner?exec('SELECT id,name,role,active,created FROM team_members ORDER BY created,id'):undefined
 const invites=owner?exec('SELECT id,role,expires FROM team_invites WHERE expires>? ORDER BY expires DESC',now):undefined
 return {ready:true,team,actor,experiments:store.overview(),members,invites,stamp:stamp(),
  ...teamInbox(exec,input,actor,teamFail),...extra}
}
