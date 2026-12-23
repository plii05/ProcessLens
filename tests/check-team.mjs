// Public request contract -> team Worker -> transactional per-team SQLite.
// No network services, production accounts or saved credentials are used.
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'

const dir=mkdtempSync(join(tmpdir(),'processlens-rooms-'))
const origin='https://demo.invalid',password='Test-only workspace setup'
const secrets=new Set([password])
const limitKeys=[]
const env={
 TEAM_ROOMS:createLocalRooms(TeamRoom,dir),PROCESSLENS_PASSWORD:password,
 LOGIN_LIMIT:{limit:async({key})=>{limitKeys.push(key);return {success:true}}}
}
async function call(input,user,opts={}){
 const headers={origin,'content-type':'application/json','x-processlens':'1',
  'cf-connecting-ip':'192.0.2.1',cookie:user?.cookie||'',...opts.headers}
 const body=typeof input==='string'||input instanceof Uint8Array?input:JSON.stringify(input)
 const req=new Request((opts.origin||origin)+'/api/team'+(opts.search||''),{
  method:opts.method||'POST',headers,body:opts.method==='GET'?undefined:body
 })
 const res=await teamEndpoint(req,{...env,...opts.env})
 assert.equal(res.headers.get('cache-control'),'no-store')
 assert.equal(res.headers.get('x-content-type-options'),'nosniff')
 const data=await res.json(),set=res.headers.get('set-cookie')||''
 if(!res.ok)assert.equal(set,'','an error response must not override another tab’s session')
 if(data.personal)secrets.add(data.personal)
 if(data.invitation)secrets.add(data.invitation)
 if(set.startsWith('__Host-pl_team=S.'))secrets.add(set.split(';')[0].split('=')[1])
 return {data,set,status:res.status}
}
function expect(result,status,code){
 assert.equal(result.status,status,'expected '+status+', got '+result.status+' '+(result.data.code||''))
 if(code)assert.equal(result.data.code,code)
 return result
}
const ok=async(...args)=>expect(await call(...args),200)
const bad=async(status,code,...args)=>expect(await call(...args),status,code)
function member({data,set}){
 assert.match(set,/^__Host-pl_team=S\.[a-f\d-]{36}\.[a-f\d]{64};/)
 for(const part of ['HttpOnly','SameSite=Strict','Path=/','Secure','Max-Age=43200'])assert(set.includes(part))
 assert(!set.includes('Domain='))
 assert(data.ready&&data.actor.id&&data.team.id)
 const cookie=set.split(';')[0]
 assert(!JSON.stringify(data).includes(cookie.split('=')[1]))
 return {cookie,id:data.actor.id,room:data.team.id,key:data.personal}
}
const as=(user,action,fields={})=>({action,room:user.room,actor:user.id,...fields})
const act=async(user,action,fields)=> (await ok(as(user,action,fields),user)).data
const reject=(user,action,status,code,fields)=>bad(status,code,as(user,action,fields),user)
const create={action:'create',team:'Ops',name:'Owner',password}
const status={action:'status'}
const payload=coverage=>({kind:'targeting',settings:{coverage,margin:30,cost:.05,fixed:0,offer:'learned'}})
const title='Restricted campaign title'
const publish={base:0,title,payload:payload(25),note:'private version note'}
const invite=async(owner,role)=>(await act(owner,'invite',{role})).invitation
const claim=(key,name)=>({action:'join',key,name})
const login=key=>({action:'login',key})
const noSecrets=data=>{
 const raw=JSON.stringify(data)
 for(const secret of secrets)assert(!raw.includes(secret),'secret material was unexpectedly retained')
}
const actualNow=Date.now
let clock=actualNow()
Date.now=()=>clock++
try{
 const ping=(await ok(status)).data
 assert(ping.ready&&ping.canCreate&&!ping.local&&!ping.actor&&!ping.team)
 await bad(403,'ORIGIN',status,null,{headers:{origin:'https://other.invalid'}})
 await bad(403,'ORIGIN',status,null,{headers:{'x-processlens':''}})
 await bad(403,'ORIGIN',status,null,{headers:{'content-type':'text/plain'}})
 await bad(403,'ORIGIN',status,null,{method:'GET'})
 await bad(403,'ORIGIN',status,null,{search:'?forbidden=1'})
 await bad(403,'ORIGIN',status,null,{origin:'http://demo.invalid',headers:{origin:'http://demo.invalid'}})
 await bad(503,'UNBOUND',status,null,{env:{TEAM_ROOMS:null}})
 await bad(503,'SETUP',create,null,{env:{PROCESSLENS_PASSWORD:'short'}})
 await bad(503,'SETUP',create,null,{env:{OPENAI_API_KEY:password}})
 await bad(503,'UNAVAILABLE',create,null,{env:{LOGIN_LIMIT:null}})
 await bad(429,'SLOW',create,null,{env:{LOGIN_LIMIT:{limit:()=>({success:false})}}})
 await bad(401,'SETUP_DENIED',{...create,password:'wrong'})
 await bad(401,'SETUP_DENIED',create,null,{env:{PROCESSLENS_TEAM_PASSWORD:'A different test-only secret'}})
 await bad(401,'SIGN_IN',{action:'publish',...publish})
 await bad(401,'SIGN_IN',{action:'logout'})
 await bad(401,'SIGN_IN',{action:'logout'},{cookie:'__Host-pl_team=invalid'})
 await bad(401,'DENIED',login('wrong'))
 await bad(401,'DENIED',claim('not-an-invitation','User'))
 await bad(400,'INVALID',{...create,team:'<bad>'})
 for(const invalid of ['{',[],null,new Uint8Array([0xff,0xfe]),{}])await bad(400,'INVALID',invalid)
 await bad(413,'SIZE',{...status,extra:'x'.repeat(17000)})
 await bad(413,'SIZE',status,null,{headers:{'content-length':'17000'}})
 assert.deepEqual(readdirSync(dir),[])

 const created=await ok(create),owner=member(created)
 assert.equal(created.data.actor.role,'owner')
 assert.match(owner.key,/^K\./)
 assert.equal(created.data.members.length,1)
 assert.equal((await ok(status,owner)).data.personal,undefined)
 await bad(401,'DENIED',claim(owner.key,'Not a join code'))
 await reject(owner,'invite',400,'INVALID',{role:'owner'})
 await reject(owner,'role',403,'FORBIDDEN',{id:owner.id,role:'editor',previous:'owner'})
 await reject(owner,'revoke',403,'FORBIDDEN',{id:owner.id,previous:'owner'})
 await reject(owner,'invite',409,'CONTEXT',{actor:'someone-else',role:'editor'})
 await reject(owner,'invite',409,'CONTEXT',{room:'different',role:'editor'})
 await reject(owner,'unknown',400,'INVALID')
 const pending=await act(owner,'invite',{role:'editor'})
 const key=pending.invitation
 assert.match(key,/^I\./)
 assert.equal(pending.invites.length,1)
 await act(owner,'cancel',{id:pending.invites[0].id})
 await bad(401,'DENIED',claim(key,'Cancelled'))
 await bad(401,'DENIED',login(key))
 const editorKey=await invite(owner,'editor')
 await bad(409,'DUPLICATE',claim(editorKey,'ＯＷＮＥＲ'))
 await bad(400,'INVALID',claim(editorKey,' '))
 // Failed claims roll back the consumed invitation. Two simultaneous valid
 // claims must create exactly one member and never upgrade the invited role.
 const race=await Promise.all([1,2].map(()=>call({...claim(editorKey,'Editor'),role:'owner'})))
 assert.deepEqual(race.map(r=>r.status).sort(),[200,401])
 const winner=race.find(r=>r.status===200)
 assert.equal(winner.data.actor.role,'editor')
 const editor=member(winner)
 const reviewer=member(await ok(claim(await invite(owner,'reviewer'),'Reviewer')))
 const viewer=member(await ok(claim(await invite(owner,'viewer'),'Reader')))
 const team=await act(owner,'status')
 assert.equal(team.members.length,4)
 assert.equal(team.invites.length,0)
 noSecrets(team)
 for(const u of [editor,reviewer,viewer]){
  const self=await act(u,'status')
  assert(!self.members&&!self.invites&&!self.events&&!self.personal)
  await reject(u,'invite',403,'FORBIDDEN',{role:'viewer'})
  await reject(u,'revoke',403,'FORBIDDEN',{id:editor.id,previous:'editor'})
  await reject(u,'role',403,'FORBIDDEN',{id:editor.id,previous:'editor',role:'reviewer'})
 }
 for(const u of [viewer,editor])await reject(u,'audit',403,'FORBIDDEN')
 for(const u of [viewer,reviewer])await reject(u,'publish',403,'FORBIDDEN',publish)
 await reject(editor,'publish',400,'INVALID',{...publish,payload:{...payload(25),rows:[{id:'raw'}]}})
 await reject(editor,'publish',400,'INVALID',{...publish,payload:payload(101)})
 assert.deepEqual((await act(owner,'status')).experiments,[])
 const first=(await act(editor,'publish',publish)).experiment
 assert.equal(first.head,1)
 assert.equal(first.stage,'pending')
 const ref={id:first.id,base:1},review={...ref,stage:'approved',note:'private decision'}
 await reject(editor,'review',403,'FORBIDDEN',review)
 await reject(viewer,'comment',403,'FORBIDDEN',{...ref,note:'comment'})
 const other=member(await ok({...create,team:'Another team'}))
 await reject(other,'detail',404,'NOT_FOUND',ref)
 await reject(other,'detail',409,'CONTEXT',{...ref,actor:owner.id,room:owner.room})
 assert.deepEqual((await act(other,'status')).experiments,[])
 // Concurrent reviewers share a revision number, but only one review wins.
 const reviews=await Promise.all([owner,reviewer].map(u=>call(as(u,'review',review),u)))
 assert.deepEqual(reviews.map(r=>r.status).sort(),[200,409])
 assert.equal(reviews.find(r=>r.status===409).data.code,'REVIEWED')
 const revisions=await Promise.all([50,75].map(c=>call(as(editor,'publish',{...publish,...ref,payload:payload(c)}),editor)))
 assert.deepEqual(revisions.map(r=>r.status).sort(),[200,409])
 assert.equal(revisions.find(r=>r.status===409).data.code,'CONFLICT')
 await reject(reviewer,'review',409,'CONFLICT',review)
 const restore={...ref,base:2,from:1,note:'private restore'}
 await reject(reviewer,'restore',403,'FORBIDDEN',restore)
 const copy=(await act(owner,'restore',restore)).experiment
 assert.deepEqual(copy.versions.map(v=>v.stage),['pending','pending','approved'])
 assert.deepEqual(copy.versions[0].payload,publish.payload)
 await reject(owner,'review',403,'SELF_REVIEW',{...review,base:3})
 await act(reviewer,'review',{...review,base:3,stage:'changes'})
 const note='private discussion'
 for(let i=0;i<52;i++)await act(editor,'comment',{...ref,base:3,note:note+i})
 const detail=(await act(viewer,'detail',ref)).experiment
 assert.equal(detail.comments.length,54)
 assert.equal(detail.stage,'changes')
 assert.equal(detail.versions.length,3)
 assert.equal(detail.comments[0].note,note+'51')
 await reject(owner,'audit',400,'INVALID',{before:-1})
 const newest=await act(reviewer,'audit')
 assert.equal(newest.events.length,50)
 assert.equal(newest.before,newest.events.at(-1).seq)
 const older=await act(owner,'audit',{before:newest.before})
 const all=[...newest.events,...older.events]
 assert.equal(older.before,null)
 assert.equal(all.at(-1).action,'create')
 assert(all.every((e,i)=>e.seq===all.length-i))
 assert.equal(all.filter(e=>e.action==='review').length,2)
 assert.equal(all.filter(e=>e.action==='publish').length,2)
 assert.equal(all.filter(e=>e.action==='comment').length,52)
 for(const event of all)assert.deepEqual(Object.keys(event).sort(),['action','actor','at','detail','name','role','seq','subject'])
 assert(!JSON.stringify(all).includes('private'))
 assert(!JSON.stringify(all).includes(title))
 assert(!JSON.stringify(all).includes('coverage'))
 noSecrets(all)
 assert.equal((await act(other,'audit')).events.length,1)

 // A stale tab holds old context but its browser sends the newest cookie.
 // Check both the room and the member, including a same-team account switch.
 await bad(409,'CONTEXT',{action:'logout'},editor)
 await bad(409,'CONTEXT',as(editor,'logout'),other)
 await bad(409,'CONTEXT',as(editor,'logout',{actor:other.id}),other)
 await bad(409,'CONTEXT',as(editor,'logout'),viewer)
 for(const user of [other,viewer,editor])assert.equal((await act(user,'status')).actor.id,user.id)
 const out=await ok(as(editor,'logout'),editor)
 assert.match(out.set,/Max-Age=0/)
 await bad(401,'SIGN_IN',status,editor)
 await bad(401,'SIGN_IN',as(editor,'logout'),editor)
 const back=member(await ok(login(editor.key)))
 assert.equal(back.id,editor.id)
 assert.equal(back.key,undefined)
 const newer=member(await ok(login(editor.key)))
 await bad(401,'SIGN_IN',status,back)
 await bad(401,'SIGN_IN',as(back,'logout'),back)
 assert.equal((await act(newer,'status')).actor.id,editor.id)
 const rotated=member(await ok(as(newer,'rotate'),newer))
 assert.notEqual(rotated.key,editor.key)
 await bad(401,'SIGN_IN',status,newer)
 await bad(401,'DENIED',login(editor.key))
 const active=member(await ok(login(rotated.key)))
 const role={id:editor.id,previous:'editor',role:'viewer'}
 await act(owner,'role',role)
 await reject(owner,'role',409,'CONFLICT',role)
 assert.equal((await act(active,'status')).actor.role,'viewer')
 await reject(active,'publish',403,'FORBIDDEN',{...publish,...ref,base:3})
 await act(owner,'revoke',{id:editor.id,previous:'viewer'})
 await bad(401,'SIGN_IN',status,active)
 await bad(401,'DENIED',login(rotated.key))
 assert.equal((await act(owner,'status')).members.find(m=>m.id===editor.id).active,0)

 const expired=await invite(owner,'viewer')
 clock+=12*3600*1000+1
 await bad(401,'SIGN_IN',status,owner)
 clock+=12*3600*1000+1
 await bad(401,'DENIED',claim(expired,'Too late'))
 const again=member(await ok(login(owner.key)))
 const audit=await act(again,'audit')
 noSecrets(audit)
 assert(audit.events.some(e=>e.action==='revoke'))
 assert(audit.events.some(e=>e.action==='rotate'))
 assert(limitKeys.length>10&&limitKeys.every(k=>k==='team:192.0.2.1'))
 assert.equal(readdirSync(dir).filter(x=>x.endsWith('.sqlite')).length,2)
 for(const name of readdirSync(dir,{recursive:true}).filter(x=>x.endsWith('.sqlite'))){
  const contents=readFileSync(join(dir,name))
  for(const secret of secrets)assert(!contents.includes(secret),'plaintext credential persisted')
 }
 console.log('PASS · team HTTP, SQLite isolation, one-use invitations, roles, rotation, revocation, concurrency and redacted audit pages')
}finally{
 Date.now=actualNow
 rmSync(dir,{recursive:true,force:true})
}
