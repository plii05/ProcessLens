// Disposable, real SQLite files through the public HTTP contract. No production calls.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'
import {ArchiveService,nextRun} from '../worker/schedule.mjs'
import TeamBackup from '../web/backup-core.js'

const origin='https://test.invalid',password='Temporary test passphrase',realNow=Date.now
let now=Date.UTC(2026,0,1,8)
Date.now=()=>now
const dir=mkdtempSync(join(tmpdir(),'PL-snapshots-'))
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
try{
 const owner=await enter('Owner','Disposable team')
 const other=await enter('Outsider','Different team')
 const invite=(await post(owner,'invite',{role:'editor'})).invitation
 const editor=auth(await post(null,'join',{name:'Editor',key:invite}))
 const title='Campaign <trial>'
 const study=(await post(editor,'publish',{title,base:0,payload})).experiment
 const base={id:study.id,base:1}
 const snap=(await post(owner,'snapshot')).item
 assert.equal(snap.kind,'manual')
 const id=snap.id,archive=join(dir,'archives',owner.room+'.sqlite')
 const list=(await post(owner,'database')).archive
 assert(list.local&&!list.enabled&&list.items.length===1)
 for(const action of ['snapshot','snapshotDownload','recoveryPreview','recover'])
  await post(editor,action,{id},403)
 await post(other,'snapshotDownload',{id},409)
 await post(owner,'recover',plan(id,'not-a-preview'),409)
 const blank=await prepare(owner,id)
 assert.equal((await post(owner,'recover',blank,409)).code,'UNCHANGED')
 const s=await post(owner,'recoveryPreview',{id})
 const notes=await Promise.all(Array.from({length:40},(_,i)=>post(editor,'comment',{...base,note:'Cross-tab '+i})))
 assert.equal(new Set(notes.map(x=>x.stamp)).size,40)
 assert.equal((await post(owner,'recover',plan(id,s.token),409)).code,'PREVIEW_EXPIRED')
 await post(owner,'review',{...base,note:'Independent review',stage:'approved'})
 await post(editor,'publish',{base:1,id:study.id,payload})
 await post(owner,'revoke',{id:editor.actor,previous:'editor'})
 const preview=await post(owner,'recoveryPreview',{id})
 assert.equal(preview.impact.changed,1)
 await post(owner,'recover',{id,token:preview.token},400)
 now+=300001
 await post(owner,'recover',plan(id,preview.token),409)
 const before=await post(owner,'detail',{id:study.id})
 const request=await prepare(owner,id)
 runSQL(archive,"CREATE TRIGGER reject_guard BEFORE INSERT ON archive_snapshots WHEN new.kind='safety' BEGIN SELECT RAISE(ABORT,'injected failure'); END")
 assert.equal((await post(owner,'recover',request,503)).code,'ARCHIVE_OFFLINE')
 assert.deepEqual((await post(owner,'detail',{id:study.id})).experiment,before.experiment)
 runSQL(archive,'DROP TRIGGER reject_guard')
 const fresh=await prepare(owner,id)
 const works=await Promise.all(Array.from({length:12},()=>post(owner,'recover',fresh,null)))
 assert.equal(works.filter(x=>x.recovered).length,1)
 assert.equal(works.filter(x=>x.code==='PREVIEW_EXPIRED').length,11)
 const winner=works.find(r=>r.recovered)
 assert(winner.safety.kind==='safety')
 // Restart the application; both databases must still be available.
 env.TEAM_ROOMS=createLocalRooms(TeamRoom,dir)
 const result=await post(owner,'detail',{id:study.id})
 assert.deepEqual(result.experiment,study)
 assert.equal(result.epoch,winner.epoch)
 assert(result.epoch>0)
 await post(editor,'status',{},401)
 assert.equal((await post(owner,'comment',{...base,note:'Stale client'},409)).code,'CONFLICT')
 await post(owner,'comment',{...base,note:'New branch',epoch:result.epoch})
 const file=(await post(owner,'snapshotDownload',{id:winner.safety.id})).file
 TeamBackup.validate(file,owner.room)
 assert.equal(file.events.length,41)
 for(const secret of [password,invite,owner.cookie.split('=')[1],editor.cookie.split('=')[1]])assert(!JSON.stringify(file).includes(secret))
 const undo=await prepare(owner,winner.safety.id)
 assert((await post(owner,'recover',undo)).recovered)
 assert.deepEqual((await post(owner,'detail',{id:study.id})).experiment,before.experiment)
 assert.equal((await post(owner,'audit')).events.filter(e=>e.action==='recover').length,2)
 await post(owner,'snapshot')
 assert.equal((await post(owner,'database')).archive.items.length,4)
 // A damaged external archive must not alter the main copy.
 runSQL(archive,'UPDATE archive_chunks SET data=zeroblob(16)')
 await post(owner,'recoveryPreview',{id},409)
 assert.deepEqual((await post(owner,'detail',{id:study.id})).experiment,before.experiment)
 console.log('PASS · 40 concurrent comments, 12 racing recoveries, single commit, stale preview, revoked editor, failed safety write, corruption, restart and undo')

 // Real SQLite plus a deterministic alarm clock. Trigger outage, watchdog,
 // retry, next-day recovery and a lost-alarm rearm without touching Cloudflare.
 const db=new DatabaseSync(':memory:')
 let alarm=null,down=true
 const ctx={storage:{sql:{exec(sql,...params){return {toArray:()=>db.prepare(sql).all(...params)}}},
  transactionSync(fn){db.exec('BEGIN');try{const data=fn();db.exec('COMMIT');return data}catch(e){db.exec('ROLLBACK');throw e}},
  async setAlarm(ms){alarm=ms},async getAlarm(){return alarm}}}
 const reader=async room=>{
  assert.equal(room,owner.room)
  if(down)throw Error('simulated loss')
  const res=await env.TEAM_ROOMS.get(room).fetch('https://room.internal/snapshot',{method:'POST',body:JSON.stringify({room})})
  assert(res.ok)
  return res.text()
 }
 let job=new ArchiveService(ctx,reader)
 await job.ensure(owner.room)
 assert.equal(alarm,now+300000)
 const ring=async()=>{now=alarm;alarm=null;await job.alarm();assert(alarm>now)}
 await ring()
 assert.equal(job.status(owner.room).error,'ARCHIVE_OFFLINE')
 assert.equal(alarm-now,60000)
 await ring()
 assert.equal(alarm-now,300000)
 job=new ArchiveService(ctx,reader)
 alarm=null
 await job.ensure(owner.room)
 assert.equal(alarm,now+300000)
 down=false
 await ring()
 let stat=job.status(owner.room)
 assert.equal(stat.items.length,1)
 assert.equal(stat.error,null)
 assert.equal(stat.lastSuccess,now)
 assert.equal(alarm,nextRun(now))
 await ring()
 assert.equal(new Date(now).getUTCHours(),18)
 assert.equal(job.status(owner.room).items.length,2)
 await job.alarm()
 assert.equal(job.status(owner.room).items.length,2)
 for(let i=0;i<93;i++)await ring()
 stat=job.status(owner.room)
 assert.equal(stat.items.length,90)
 assert(stat.items.every(e=>now-e.at<90*86400000))
 db.close()
 console.log('PASS · daily at 02:00 UTC+8, outage retries, persisted rearm, duplicate alarms and 90-day rolling window')
}finally{Date.now=realNow;rmSync(dir,{recursive:true,force:true})}
