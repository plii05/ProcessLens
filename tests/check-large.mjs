// Disposable, real SQLite files through the public HTTP contract. No production calls.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'
import {ArchiveStore} from '../worker/archive.mjs'
import {ImageCodec} from '../worker/image.mjs'
import TeamBackup from '../web/backup-core.js'

const origin='https://test.invalid',password='Temporary test passphrase',realNow=Date.now
let now=Date.UTC(2026,0,1,8)
Date.now=()=>now
const dir=mkdtempSync(join(tmpdir(),'PL-large-'))
const env={TEAM_ROOMS:createLocalRooms(TeamRoom,dir),PROCESSLENS_TEAM_PASSWORD:password,LOGIN_LIMIT:{limit:()=>({success:true})}}
async function post(u,action,fields={},expected=200){
 const body={room:u?.room,actor:u?.actor,action,...fields}
 const res=await teamEndpoint(new Request(origin+'/api/team',{method:'POST',headers:{
  origin,'content-type':'application/json','x-processlens':'1',cookie:u?.cookie||''
 },body:JSON.stringify(body)}),env)
 const reply=await res.json()
 if(expected!==null)assert.equal(res.status,expected,action+' '+(reply.code||''))
 if(res.headers.has('set-cookie'))reply.cookie=res.headers.get('set-cookie').split(';')[0]
 return reply
}
const auth=d=>({actor:d.actor.id,room:d.team.id,cookie:d.cookie})
const enter=async(name,team)=>auth(await post(null,'create',{name,team,password}))
const plan=(id,token)=>({id,token,confirmation:'RESTORE'})
const prepare=async(u,id)=>plan(id,(await post(u,'recoveryPreview',{id})).token)
const runSQL=(path,sql)=>{
 const db=new DatabaseSync(path)
 try{db.exec(sql)}finally{db.close()}
}
const payload={kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}
// Seed valid traffic directly into a throwaway team. All snapshot, preview,
// recovery and download requests still use the production HTTP handler.
const MiB=1024*1024
try{
 const owner=await enter('Owner','Capacity drill')
 const {room,actor}=owner
 const main=join(dir,room+'.sqlite'),archive=join(dir,'archives',room+'.sqlite')
 const stats=()=>post(owner,'database')
 const save=async()=> (await post(owner,'snapshot')).item
 const loader=async input=>(await post(owner,'backup',Object.fromEntries(Object.entries(input).filter(([key])=>key!=='action')))).database
 const original=await TeamBackup.collect(loader,room,false)
 const archiveDB=new DatabaseSync(archive)
 const ctx={storage:{sql:{exec(q,...args){return {toArray:()=>archiveDB.prepare(q).all(...args)}}},
  transactionSync(fn){archiveDB.exec('BEGIN');try{const r=fn();archiveDB.exec('COMMIT');return r}catch(e){archiveDB.exec('ROLLBACK');throw e}}}}
 const store=new ArchiveStore(ctx)
 // Manufacture a genuine v2.7.5 one-stream gzip snapshot and check the
 // upgraded reader, including the preserved signed v1 JSON.
 const legacy=await store.put(room,'manual',JSON.stringify(original))
 const load=async id=>(await post(owner,'snapshotDownload',{id})).file
 assert.deepEqual(await load(legacy.id),original)
 const corrupted={...original,sha256:'1'.repeat(64)}
 await assert.rejects(store.putStream(room,'manual',ImageCodec.wire(corrupted)),/CORRUPT/)
 const incomplete=new Blob([JSON.stringify({...original,studies:undefined,events:undefined,audit:undefined,revisions:undefined})+'\n']).stream()
 await assert.rejects(store.putStream(room,'manual',incomplete),/CORRUPT/)
 assert.equal(store.list(room).items.length,1)
 archiveDB.close()
 function seed(from,to,n,length){
  const db=new DatabaseSync(main)
  const study=db.prepare('INSERT INTO exp_studies VALUES(?,?,?,?,?,?)')
  const revision=db.prepare('INSERT INTO exp_revisions VALUES(?,?,?,?,?,?,?,?)')
  const event=db.prepare("INSERT INTO exp_events(eid,v,at,author,display_name,note,type) VALUES(?,1,?,?,?,?,'comment')")
  const log=db.prepare("INSERT INTO team_log(at,actor,display_name,role,action,subject,detail) VALUES(?,?,'Owner','owner',?,?,'v1')")
  const stamp=Date.now()
  db.exec('BEGIN')
  try{
   for(let i=from;i<to;i++){
    const id=crypto.randomUUID(),title='Study '+i
    study.run(id,title,title.toLowerCase(),'targeting',1,stamp)
    revision.run(id,1,stamp,actor,'Owner','',null,JSON.stringify(payload))
    log.run(stamp,actor,'publish',id)
    for(let j=0;j<n;j++){
     const line=String(j).padStart(3,'0')+(i>=30?'😀':'注').repeat(length-3)
     event.run(id,stamp,actor,'Owner',line)
     log.run(stamp,actor,'comment',id)
    }
   }
   db.exec('COMMIT')
  }finally{db.close()}
 }
 seed(0,30,180,450)
 const medium=await save()
 assert(medium.bytes>8*MiB&&medium.bytes<10*MiB)
 assert.equal((await stats()).database.snapshot.bytes,medium.bytes)
 seed(30,50,200,500)
 // Do not acknowledge the manifest when a later segment fails to write.
 const countSQL=()=>{const db=new DatabaseSync(archive)
  try{return db.prepare('SELECT COUNT(*) AS n FROM archive_chunks').get().n}finally{db.close()}}
 const before=countSQL()
 runSQL(archive,"CREATE TRIGGER hit_fault BEFORE INSERT ON archive_chunks WHEN new.part=7 BEGIN SELECT RAISE(ABORT,'broken'); END")
 await post(owner,'snapshot',{},503)
 assert.equal(countSQL(),before)
 assert.equal((await stats()).archive.items.length,2)
 runSQL(archive,'DROP TRIGGER hit_fault')
 const large=await save()
 assert(large.bytes>16*MiB)
 const exported=await load(large.id)
 assert.equal(exported.events.length,9400)
 assert.equal(await TeamBackup.digest(exported),large.sha256)
 assert.equal(Buffer.byteLength(JSON.stringify(exported)),large.bytes)
 const copy=await save()
 assert(copy.id!==large.id)
 assert.equal(copy.sha256,large.sha256)
 const p=await post(owner,'recoveryPreview',{id:legacy.id})
 assert.equal(p.impact.removed,50)
 const result=await post(owner,'recover',plan(legacy.id,p.token))
 assert.equal(result.safety.sha256,large.sha256)
 assert.equal((await stats()).database.counts.events,0)
 const undo=await prepare(owner,result.safety.id)
 assert((await post(owner,'recover',undo)).recovered)
 assert.equal((await stats()).database.counts.events,9400)
 const live=await TeamBackup.collect(loader,room,false)
 assert.deepEqual(live.events,exported.events)
 assert.equal(live.audit.filter(a=>a.action==='recover').length,2)
 runSQL(archive,"UPDATE archive_chunks SET data=zeroblob(length(data)) WHERE part=5 AND content=(SELECT content FROM archive_snapshots WHERE id='"+large.id+"')")
 assert.equal((await post(owner,'recoveryPreview',{id:large.id},409)).code,'CORRUPT')
 assert.equal((await stats()).database.counts.events,9400)
 // Distinguish the uncompressed per-file warning from archive utilization.
 const addAudit=n=>{
  const db=new DatabaseSync(main)
  try{
   const log=db.prepare("INSERT INTO team_log(at,actor,display_name,role,action,subject,detail) VALUES(?,?,'Owner','owner','login','','')")
   db.exec('BEGIN')
   for(let i=0;i<n;i++)log.run(now,actor)
   db.exec('COMMIT')
  }finally{db.close()}
 }
 addAudit(65000)
 const warn=await stats()
 assert(warn.database.snapshot.warning&&!warn.database.snapshot.blocked&&!warn.archive.warning)
 assert(warn.database.snapshot.bytes>=.8*32*MiB)
 addAudit(22000)
 // Legitimate additional multibyte content can cross the byte limit before
 // reaching the separate 100,000-row audit cap.
 const mainDB=new DatabaseSync(main)
 mainDB.prepare('UPDATE exp_events SET note=?').run('😀'.repeat(500))
 mainDB.close()
 const blocked=await stats()
 assert(blocked.database.counts.audit<100000&&blocked.database.snapshot.bytes>32*MiB)
 assert(blocked.database.snapshot.blocked&&!blocked.archive.warning)
 await post(owner,'snapshot',{},413)
 await post(owner,'recoveryPreview',{id:legacy.id},413)
 assert.deepEqual(await load(legacy.id),original)
 addAudit(4000)
 assert((await stats()).database.snapshot.blocked)
 assert.deepEqual(await load(legacy.id),original)
 console.log('PASS · v1 compatibility, interrupted upload, chunk fault, digest, damage, restore, undo, independent limits',
  {medium:medium.bytes,large:large.bytes,warning:warn.database.snapshot.bytes,blocked:blocked.database.snapshot.bytes})
}finally{Date.now=realNow;rmSync(dir,{recursive:true,force:true})}
