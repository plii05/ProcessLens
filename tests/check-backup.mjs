// Production request validation and per-team transactions, backed by a
// throwaway local SQLite database. No live accounts or external services.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'
import {versionStore} from '../worker/versions.mjs'
import TeamAssets from '../web/team-assets.js'
import TeamBackup from '../web/backup-core.js'
import FieldData from '../web/field-data.js'

const dir=mkdtempSync(join(tmpdir(),'pl-backup-'))
const origin='http://127.0.0.1:3911'
const env={TEAM_ROOMS:createLocalRooms(TeamRoom,dir),PROCESSLENS_LOOPBACK:'1'}
const api=async(input,user)=>{
 const req=new Request(origin+'/api/team',{method:'POST',headers:{origin,cookie:user?.cookie||'',
  'content-type':'application/json','x-processlens':'1'},body:JSON.stringify(user?
   {room:user.room,actor:user.actor,...input}:input)})
 const res=await teamEndpoint(req,env),data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.code),{status:res.status})
 if(data.personal)return {actor:data.actor.id,room:data.team.id,key:data.personal,cookie:res.headers.get('set-cookie').split(';')[0]}
 return data
}
const file=obj=>new Blob([JSON.stringify(obj)],{type:'application/json'})
const settings={kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}
const experiment=title=>({action:'publish',base:0,title,payload:settings,note:'Plan ± 10%\nAccept < 30%\t& > 0%'})
const reject=(promise,code)=>assert.rejects(promise,e=>e.message===code)
try{
 const owner=await api({action:'create',team:'Test',name:'Owner'})
 const room=owner.room
 const pages=[]
 const page=async input=>{
  const data=await api(input,owner)
  assert(!data.members&&!data.invites&&!data.personal&&!data.notifications)
  pages.push(input)
  return data.database
 }
 const health=async()=> (await api({action:'database'},owner)).database
 const db=()=>new DatabaseSync(join(dir,room+'.sqlite'))
 const h0=await health()
 assert.deepEqual(h0.counts,{studies:0,revisions:0,events:0,audit:1})
 assert(h0.healthy&&h0.bytes>0&&h0.lastBackup===null)
 const empty=await TeamBackup.collect(page,room)
 assert.equal(empty.counts.audit,2)
 assert.equal(empty.audit.at(-1).action,'backup')
 assert.equal((await TeamBackup.preview(file(empty),page,room)).rows.length,0)
 assert.equal((await health()).counts.audit,2,'preview should not write to audit')
 assert((await health()).lastBackup>0)
 const users=[],secrets=[owner.key,owner.cookie.split('=')[1]]
 for(const role of ['editor','reviewer','viewer']){
  const {invitation,invites}=await api({action:'invite',role},owner)
  const u=await api({action:'join',key:invitation,name:role})
  users.push(u)
  secrets.push(invitation,invites.at(-1).id,u.key,u.cookie.split('=')[1])
  for(const input of [{action:'database'},{action:'backup',record:true},{action:'backup',part:'events',offset:0,mark:1}]){
   await reject(api(input,u),'FORBIDDEN')
  }
 }
 const [editor,reviewer]=users
 await reject(api({action:'backup',record:true,room:crypto.randomUUID()},owner),'CONTEXT')
 for(const args of [{},{record:1},{mark:1,offset:0,part:'team_members'},{mark:1,offset:-1,part:'audit'},
  {mark:1,offset:0,part:'audit',record:true},{mark:'1',offset:0,part:'audit'}]){
  await reject(page({action:'backup',...args}),'INVALID')
 }
 const id=(await api(experiment('Review <study>'),editor)).experiment.id
 await api({action:'review',id,base:1,stage:'changes',note:'Adjust\n< 25%'},reviewer)
 await api({...experiment('Review <study>'),base:1,id},editor)
 await api({action:'restore',id,base:2,from:1,note:'Restore'},owner)
 await api({action:'review',id,base:3,stage:'approved',note:'OK'},reviewer)
 const initial=await TeamBackup.collect(page,room)
 assert.equal(initial.revisions[2].source,1)
 assert.equal(initial.events[1].type,'approved')
 assert.deepEqual(initial.revisions[0].payload,settings)
 const plain=JSON.stringify(initial)
 for(const value of secrets)assert(!plain.includes(value))
 assert(!/credential|session|invitation|team_members|team_invites|until_ms|proof/.test(plain))
 assert.equal((await TeamBackup.preview(file(initial),page,room)).unchanged,1)
 // A comment preserves the revision head, but invalidates an active snapshot.
 const anchor=await page({action:'backup',record:false})
 await api({action:'comment',id,base:3,note:'Same revision,\nnew <comment>'},editor)
 await reject(page({action:'backup',mark:anchor.mark,part:'revisions',offset:0}),'CONFLICT')
 const change=await TeamBackup.preview(file(initial),page,room)
 assert.deepEqual(change.rows,[{title:'Review <study>',before:3,after:3,status:'changed'}])
 assert.equal((await TeamBackup.preview(file(empty),page,room)).removed,1)
 // Reject damaged and foreign files without any live request. Even if a
 // checksum was recomputed, structural errors must be rejected.
 const offline=()=>assert.fail('invalid files must not send requests')
 await reject(TeamBackup.preview(new Blob(['bad json']),offline,room),'INVALID')
 await reject(TeamBackup.preview({size:TeamBackup.maxBytes+1,text:()=>''},offline,room),'SIZE')
 await reject(TeamBackup.preview(file(initial),offline,crypto.randomUUID()),'CONTEXT')
 await reject(TeamBackup.preview(file({...initial,sha256:'0'.repeat(64)}),offline,room),'INVALID')
 for(const alter of [
  obj=>obj.revisions[0].source=3,obj=>obj.revisions[0].payload.raw=['secret'],
  obj=>obj.events[1].v=1,obj=>obj.events[1].author=owner.actor,
  obj=>obj.events[0].eid=crypto.randomUUID(),obj=>obj.revisions[2].v=4,
  obj=>obj.counts.events++,obj=>obj.sessions=[],obj=>obj.studies[0].head=4,
  obj=>obj.audit[0].subject='invitation',obj=>obj.audit[0].action='unknown',
  obj=>obj.audit.find(x=>x.action==='review').actor=owner.actor
 ]){
  const {sha256,...obj}=structuredClone(initial)
  alter(obj)
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(obj)))).toString('hex')
  await reject(TeamBackup.preview(file({...obj,sha256:hash}),offline,room),'INVALID')
 }
 // Seed multiple pages with actual writes. Pad the audit with unrelated
 // login records to cross its page size without launching extra clients.
 const payloads=[
  {kind:'field',source:'published',study:FieldData[0].id,design:FieldData[0].design},
  {kind:'trial',source:'self',model:'boston311',baseline:.2,mde:.08,planned:658,fixed:500,
   loss:200,allocation:false,imbalance:false,arms:[9,14].map(late=>({n:100,missing:0,late,
    costN:100,cost:50,damageN:100,damage:200,receivedN:100,received:40}))}
 ]
 const seed=db()
 seed.exec('BEGIN IMMEDIATE')
 const run=(query,...args)=>seed.prepare(query).all(...args)
 const user={id:editor.actor,name:'editor',role:'editor'}
 const at=Date.now()
 const log=(action,subject,detail)=>run(`INSERT INTO team_log(at,actor,display_name,role,action,subject,detail)
  VALUES(?,?,?,?,?,?,?)`,at,user.id,user.name,user.role,action,subject,detail)
 const store=versionStore(run,TeamAssets.validate,assert.fail,log)
 for(const payload of payloads){
  const sample={...experiment('Test '+payload.kind),payload}
  const study=store.perform(sample,user,at).id
  for(let base=1;base<25;base++)store.perform({...sample,base,id:study},user,at)
  for(let i=0;i<121;i++)store.perform({action:'comment',id:study,base:25,note:'复核 '+i},user,at)
 }
 seed.exec(`WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM t WHERE n<800)
  INSERT INTO team_log(at,actor,display_name,role,action,subject,detail)
  SELECT at,actor,display_name,role,'login',actor,'' FROM team_log,t WHERE seq=1`)
 seed.exec('COMMIT')
 seed.close()
 pages.length=0
 const many=await TeamBackup.collect(page,room)
 for(const part of ['revisions','events','audit'])assert(pages.filter(p=>p.part===part).length>=2)
 assert.equal(many.revisions.length,53)
 assert.equal(many.events.length,245)
 assert.equal(many.audit.length,(await health()).counts.audit)
 assert.equal((await TeamBackup.preview(file(many),page,room)).unchanged,3)
 assert.deepEqual(new Set(many.studies.map(s=>s.kind)),new Set(['field','trial','targeting']))
 // Compare against a modeled earlier snapshot without rolling back data.
 const prior=async q=>q.part?{...q,room,rows:empty[q.part]}:{...empty,mark:empty.counts.audit}
 assert.equal((await TeamBackup.preview(file(many),prior,room)).added,3)
 await reject(TeamBackup.collect(async input=>input.part?{...await page(input),rows:[]}:page(input),room),'CONFLICT')
 // Simulate damage in the temporary test database, never via a restore API.
 const damage=db()
 damage.prepare('UPDATE exp_studies SET head=4 WHERE id=?').run(id)
 damage.close()
 assert.equal((await health()).healthy,false)
 await reject(TeamBackup.collect(page,room,false),'INVALID')
 console.log('PASS · owner-only paged backups, redaction, checksums, local preview, read consistency, linkage and database counts')
}finally{rmSync(dir,{recursive:true,force:true})}
