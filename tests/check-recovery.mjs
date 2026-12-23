// Transactional recovery and history projection. Every row lives in an
// in-memory SQLite instance. The caller performs online owner authentication,
// tag/epoch checks and a verified safety copy before entering this transaction.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {applyRecovery} from '../worker/recovery.mjs'
import {teamInbox} from '../worker/inbox.mjs'
import {teamBackup} from '../worker/backup.mjs'
import {versionStore} from '../worker/versions.mjs'
import TeamBackup from '../web/backup-core.js'
import TeamAssets from '../web/team-assets.js'

const db=new DatabaseSync(':memory:')
const exec=(query,...args)=>db.prepare(query).all(...args).map(x=>({...x}))
const room=crypto.randomUUID()
const fail=code=>{throw Error(code)}
const reject=(fn,code)=>assert.throws(fn,e=>e.message===code)
const now=Date.now() // reused for every log entry to exercise exact ordering
const who=role=>({role,name:role,id:crypto.randomUUID()})
const owner=who('owner'),editor=who('editor'),reviewer=who('reviewer'),viewer=who('viewer'),late=who('viewer')
const logger=user=>(action,subject='',detail='')=>exec(`INSERT INTO team_log
 (at,actor,display_name,role,action,subject,detail) VALUES (?,?,?,?,?,?,?)`,
 now,user.id,user.name,user.role,action,subject,detail)
const log=logger(owner)
const mail=(actor=viewer,action='inbox',params={})=>teamInbox(exec,{action,...params},actor,fail)
const dump=table=>exec('SELECT * FROM '+table)
const accounts=()=>['team_members','team_invites','team_space'].map(dump)
const data=()=>['exp_studies','exp_revisions','exp_events','team_log','team_mail','team_mail_reads','team_mail_watermarks'].map(dump)
const page=input=>teamBackup(exec,input,owner,{id:room},fail,log)
const capture=async()=>{
 const shot=await TeamBackup.collect(page,room,false)
 assert.equal(await TeamBackup.digest(shot),shot.sha256)
 TeamBackup.validate(shot,room)
 return shot
}
function restore(snapshot,insertLog=log){
 db.exec('BEGIN IMMEDIATE')
 try{
  applyRecovery(exec,snapshot,insertLog,fail)
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
function register(actor){
 exec('INSERT INTO team_members VALUES(?,?,?,?,?)',actor.id,actor.role,'credential-private','session-private',1)
 logger(actor)(actor===owner?'create':'join')
}
const payload=coverage=>({kind:'targeting',settings:{coverage,margin:30,cost:.05,fixed:0,offer:'learned'}})
const act=(actor,action,base,args)=>{
 const store=versionStore(exec,TeamAssets.validate,fail,logger(actor))
 const out=store.perform({action,base,...args},actor,now)
 mail(actor,action)
 return out
}
const title='A <draft> & later'
try{
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE team_space(id TEXT PRIMARY KEY,name TEXT);
 CREATE TABLE team_members(id TEXT PRIMARY KEY,role TEXT,credential TEXT,session TEXT,active INTEGER);
 CREATE TABLE team_invites(id TEXT PRIMARY KEY,proof TEXT);
 CREATE TABLE team_log(seq INTEGER PRIMARY KEY,at INTEGER,actor TEXT,display_name TEXT,role TEXT,
   action TEXT,subject TEXT,detail TEXT);`)
 exec('INSERT INTO team_space VALUES(?,?)',room,'Room')
 exec("INSERT INTO team_invites VALUES('private-id','invite-private')")
 for(const actor of [owner,editor,reviewer,viewer])register(actor)
 versionStore(exec,TeamAssets.validate,fail,log)
 const empty=await capture()
 assert.equal(empty.counts.studies,0)
 const id=act(editor,'publish',0,{title,payload:payload(50)}).id
 act(reviewer,'review',1,{id,stage:'changes',note:'Reduce the audience'})
 act(owner,'comment',1,{id,note:'Try 25%'})
 const first=await capture()
 assert.equal(first.events.length,2)
 assert.equal(mail().unread,3)
 assert.equal(mail(viewer,'readAll',{through:mail().inbox.through}).unread,0)
 act(editor,'publish',1,{id,title,payload:payload(25),note:'First branch'})
 const oldPublication=mail().inbox.through
 act(reviewer,'review',2,{id,stage:'approved',note:'Pilot only'})
 const approved=mail().inbox.through
 mail(viewer,'read',{seq:approved})
 act(editor,'restore',2,{id,from:1,note:'Check earlier estimate'})
 const additional=act(owner,'publish',0,{title:'Extra study',payload:payload(60)})
 register(late)
 const branchA=await capture()
 const branchAInbox=mail()
 assert.equal(branchAInbox.unread,3)
 assert.equal(mail(late).unread,0)
 assert.equal(TeamBackup.compare(first,branchA,room).removed,1)
 assert.equal(TeamBackup.compare(branchA,first,room).added,1)
 exec("UPDATE team_members SET active=0,credential=NULL,session=NULL WHERE id=?",reviewer.id)
 log('revoke',reviewer.id,'reviewer')
 exec("UPDATE team_members SET role='viewer' WHERE id=?",late.id)
 exec('DELETE FROM team_invites')
 log('cancel','private-id')
 const unchanged=accounts()
 const original=data()
 // Mid-transaction failure, including after the final log insert, leaves no
 // partial replacement and rolls back even the new projection tables.
 reject(()=>restore(first,(...args)=>{log(...args);fail('POWER_LOSS')}),'POWER_LOSS')
 assert.deepEqual(data(),original)
 assert.equal(exec("SELECT 1 FROM sqlite_master WHERE name='team_recovery_head'").length,0)
 const mismatch=structuredClone(first)
 mismatch.audit.at(-1).actor=editor.id
 reject(()=>restore(mismatch),'CORRUPT')
 reject(()=>restore({...first,room:crypto.randomUUID()}),'CONTEXT')
 assert.deepEqual(data(),original)
 const started=page({action:'backup',record:false})
 const oldLog=dump('team_log')
 restore(first)
 reject(()=>page({action:'backup',part:'audit',mark:started.mark,offset:0}),'CONFLICT')
 const newLog=dump('team_log')
 assert.deepEqual(newLog.slice(0,-1),oldLog)
 assert.equal(newLog.at(-1).action,'recover')
 assert.equal(newLog.at(-1).subject,first.sha256.slice(0,12))
 assert.equal(newLog.length,oldLog.length+1)
 assert.deepEqual(accounts(),unchanged)
 assert.equal(dump('team_recovery_head')[0].boundary,oldLog.length)
 assert.equal(mail().unread,0)
 assert.equal(mail().inbox.items.length,3)
 reject(()=>mail(viewer,'read',{seq:oldPublication}),'NOT_FOUND')
 reject(()=>mail(viewer,'readAll',{through:approved}),'NOT_FOUND')
 assert.equal(mail(late).unread,0)
 const restored=await capture()
 assert.equal(TeamBackup.compare(restored,first,room).unchanged,1)
 assert(restored.audit.some(x=>x.action==='inactive_publish'&&x.subject===additional.id))
 assert(restored.audit.some(x=>x.action==='inactive_review'))
 assert(restored.audit.some(x=>x.action==='inactive_restore'))
 assert(!JSON.stringify(restored).includes('private'))
 assert.equal(page({action:'database'}).healthy,true)
 // New v2 has identical timestamp, author and number to its hidden sibling.
 // Its body and receipt must still belong exclusively to the new branch.
 act(editor,'publish',1,{id,title,payload:payload(15),note:'Second branch'})
 const fresh=mail().inbox.items[0]
 assert(fresh.seq>branchAInbox.inbox.through)
 assert.equal(mail(late).unread,1)
 assert.equal(mail().unread,1)
 assert.equal(mail(viewer,'readAll',{through:fresh.seq}).unread,0)
 const branchB=await capture()
 assert.equal(branchB.revisions[1].payload.settings.coverage,15)
 assert.equal(branchB.revisions.length,2)
 restore(branchA)
 assert.deepEqual(mail(),branchAInbox)
 assert.equal(mail(late).unread,0)
 assert.equal(TeamBackup.compare(branchA,await capture(),room).unchanged,2)
 restore(branchB)
 assert.equal(mail().unread,0)
 assert.equal(mail().inbox.items[0].seq,fresh.seq)
 assert.equal(mail(late).unread,1)
 assert.equal(TeamBackup.compare(branchB,await capture(),room).unchanged,1)
 const stale=data(),history=dump('team_recovery_active')
 reject(()=>restore(branchA,()=>fail('STORAGE_ERROR')),'STORAGE_ERROR')
 assert.deepEqual(data(),stale)
 assert.deepEqual(dump('team_recovery_active'),history)
 restore(empty)
 assert.equal(mail().unread,0)
 assert.equal(mail().inbox.items.length,0)
 assert.equal((await capture()).counts.studies,0)
 restore(branchA)
 // Force multiple bounded SQL batches and inspect a later undo.
 for(let i=0;i<141;i++)act(owner,'comment',3,{id,note:'batch '+i})
 const batch=await capture()
 restore(first)
 restore(batch)
 assert.equal(TeamBackup.compare(batch,await capture(),room).unchanged,2)
 assert.equal(mail().unread,branchAInbox.unread+141)
 assert.deepEqual(exec('PRAGMA foreign_key_check'),[])
 assert.deepEqual(accounts(),unchanged)
 console.log('PASS · high-water mark, owner archive recovery, divergent history, rollback, receipts, audit, redaction and safety undo')
}finally{db.close()}
