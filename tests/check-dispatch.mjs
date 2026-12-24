// Public HTTP interface backed by isolated, persisted SQLite room + archive files.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'
import TeamBackup from '../web/backup-core.js'

const origin='https://test.invalid',password=crypto.randomUUID()
const root=mkdtempSync(join(tmpdir(),'processlens-dispatch-'))
const env={TEAM_ROOMS:createLocalRooms(TeamRoom,root),PROCESSLENS_TEAM_PASSWORD:password,LOGIN_LIMIT:{limit:()=>({success:true})}}
async function post(member,action,fields={},expected=200){
 const body={room:member?.room,actor:member?.actor,action,...fields}
 const res=await teamEndpoint(new Request(origin+'/api/team',{method:'POST',headers:{
  origin,'content-type':'application/json','x-processlens':'1',cookie:member?.cookie||''
 },body:JSON.stringify(body)}),env)
 const data=await res.json()
 if(expected!==null)assert.equal(res.status,expected,action+' '+(data.code||''))
 else return res.status
 if(res.headers.has('set-cookie'))data.cookie=res.headers.get('set-cookie').split(';')[0]
 return data
}
const auth=d=>({actor:d.actor.id,room:d.team.id,cookie:d.cookie})
const create=async team=>auth(await post(null,'create',{name:'Owner',team,password}))
const joinTeam=async(owner,name,role)=>{
 const key=(await post(owner,'invite',{role})).invitation
 return auth(await post(null,'join',{name,key}))
}
const sql=(user,query)=>{
 const db=new DatabaseSync(join(root,user.room+'.sqlite'))
 try{db.exec(query)}finally{db.close()}
}
const payload={kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}
try{
 const owner=await create('Pilot'),other=await create('Another team')
 const editor=await joinTeam(owner,'Editor','editor'),second=await joinTeam(owner,'Second','editor')
 const reviewer=await joinTeam(owner,'Reviewer','reviewer'),viewer=await joinTeam(owner,'Viewer','viewer')
 const before=(await post(owner,'snapshot')).item
 await post(owner,'publish',{title:'Pilot study',base:0,payload})
 const id=crypto.randomUUID(),now=Date.now(),later=now+86400000
 const manifest={id,dues:Array.from({length:500},(_,i)=>i<5?now-2000:later),kind:'contact'}
 const command=(no,version,op,data={})=>({id,no,version,op,requestId:crypto.randomUUID(),...data})
 const update=async(u,data,status)=>(await post(u,'dispatchUpdate',data,status))
 const list=async u=>(await post(u,'dispatchList',{id})).dispatch
 const history=async no=>(await post(reviewer,'dispatchHistory',{id,no})).dispatch.history
 const state=async no=>(await list(owner)).board.tasks[no-1]
 const closed={at:now,cost:10.21,reason:''}
 const empty={mine:0,overdue:0}
 assert.deepEqual((await post(editor,'sync')).dispatchDue,empty)
 assert.deepEqual((await post(viewer,'dispatchList')).dispatch.boards,[])
 for(const unauthorized of [reviewer,viewer]){
  await post(unauthorized,'dispatchCreate',manifest,403)
  await update(unauthorized,command(1,0,'claim'),403)
 }
 await post(null,'dispatchList',{},401)
 for(const invalid of [{id:'case-123'},{kind:'Please call private contact'},{dues:[]},{dues:[null]},{dues:[-1]},
    {dues:[1.5]},{dues:Array(2501).fill(now)},{note:'private'},{cases:[{id:'raw'}]}]){
  await post(owner,'dispatchCreate',{...manifest,...invalid},400)
 }
 await post(owner,'dispatchCreate',{...manifest,dues:Array(4096).fill(now)},413)
 await post(owner,'dispatchList',{padding:'X'.repeat(16500)},413)
 // Retry the same manifest in parallel. The initial create is one transaction.
 const created=await Promise.all([editor,editor,owner].map(u=>post(u,'dispatchCreate',manifest)))
 assert.equal(new Set(created.map(r=>r.stamp)).size,1)
 const data=created[0].dispatch
 assert.equal(data.boards.length,1)
 assert.equal(data.board.tasks.length,500)
 assert.deepEqual(data.board.tasks[0],{no:1,due:manifest.dues[0],state:'pending',version:0,owner:null,reason:'',at:null,cost:null})
 assert.deepEqual(data.board.tasks.map(t=>t.no),manifest.dues.map((_,i)=>i+1))
 assert.deepEqual(data.boards[0],{id,kind:'contact',created:data.board.created,count:500,mine:0,overdue:5,open:500,done:0})
 assert.deepEqual(data.members.map(m=>m.id).sort(),[editor.actor,owner.actor,second.actor].sort())
 assert(data.members.every(m=>Object.keys(m).length===2&&!m.credential))
 assert.deepEqual(await history(1),[])
 await post(owner,'dispatchCreate',{...manifest,kind:'other'},409)
 await post(owner,'dispatchCreate',{...manifest,dues:manifest.dues.slice(1)},409)
 await post(other,'dispatchList',{id},404)
 await post(other,'dispatchList',{id,room:owner.room},409)
 await update(other,command(1,0,'claim'),404)
 await post(owner,'dispatchHistory',{id,no:501},404)
 // Two editors see the pending task at the same revision. Exactly one claims it.
 const claims=[editor,second].map(()=>command(1,0,'claim'))
 const users=[editor,second]
 const race=await Promise.all(users.map((u,i)=>update(u,claims[i],null)))
 assert.deepEqual([...race].sort(),[200,409])
 const idx=race.indexOf(200),winner=users[idx],loser=users[1-idx]
 const first=await state(1)
 assert.equal(first.version,1)
 assert.equal(first.owner,winner.actor)
 assert.equal(first.state,'active')
 assert.deepEqual((await post(winner,'sync')).dispatchDue,{mine:1,overdue:1})
 assert.deepEqual((await post(loser,'status')).dispatchDue,empty)
 await update(loser,command(1,1,'done',closed),403)
 await update(loser,command(1,1,'transfer',{owner:loser.actor}),403)
 await update(winner,command(1,1,'transfer',{owner:reviewer.actor}),409)
 await update(winner,command(1,1,'transfer',{owner:winner.actor}),409)
 await update(winner,{...claims[idx],no:2},409)
 await update(winner,{...claims[idx],version:1},409)
 await update(loser,claims[idx],409)
 await update(winner,command(1,1,'claim'),409)
 await update(winner,command(1,1,'done',{...closed,comment:'Contact@example.com'}),400)
 for(const malformed of [{cost:-1},{cost:0.005},{cost:null},{cost:'55'},{at:now+9999999},{reason:'other'}])
  await update(winner,command(1,1,'done',{...closed,...malformed}),400)
 await update(winner,command(1,1,'skipped',closed),400)
 await update(winner,command(1,1,'failed',{...closed,reason:'free text'}),400)
 await update(winner,command(1,1,'transfer',{owner:loser.actor}))
 const finish=command(1,2,'failed',{...closed,reason:'unreachable'})
 // Atomicity includes both the idempotency receipt and the room notification.
 sql(owner,"CREATE TRIGGER stop_dispatch BEFORE INSERT ON team_log WHEN new.action='dispatch' BEGIN SELECT RAISE(ABORT,'failed write'); END")
 await update(loser,finish,503)
 assert.equal((await state(1)).version,2)
 assert.equal((await history(1)).length,2)
 sql(owner,'DROP TRIGGER stop_dispatch')
 const results=await Promise.all(Array.from({length:5},()=>update(loser,finish)))
 assert.equal(new Set(results.map(r=>r.stamp)).size,1)
 assert.equal((await state(1)).cost,10.21)
 await update(loser,{...finish,cost:0},409)
 assert.equal((await update(winner,claims[idx])).dispatch.board.tasks[0].version,3)
 assert.equal((await post(owner,'dispatchCreate',manifest)).dispatch.board.tasks[0].state,'failed')
 assert.equal((await history(1)).length,3)
 assert.deepEqual((await post(loser,'status')).dispatchDue,empty)
 await update(winner,command(1,3,'reopen',{reason:'correction'}),403)
 await update(owner,command(1,3,'reopen',{reason:'correction'}))
 assert.equal((await state(1)).owner,owner.actor)
 assert.equal((await state(1)).cost,null)
 await update(owner,command(1,4,'done',{...closed,cost:0}))
 const audit=await history(1)
 assert.deepEqual(audit.map(r=>r.op),['claim','transfer','failed','reopen','done'])
 assert.deepEqual(audit.map(r=>r.version),[1,2,3,4,5])
 assert.deepEqual(audit.map(r=>r.cost),[null,null,10.21,null,0])
 assert.equal(audit[2].at,now)
 assert.equal(audit[2].actor,loser.actor)
 assert.equal(audit[2].reason,'unreachable')
 assert(audit.every(e=>e.recorded>=now&&e.due===manifest.dues[0]&&!e.request_id))
 await update(owner,command(2,0,'done',closed),409)
 await update(owner,command(2,0,'transfer',{owner:loser.actor}))
 await update(loser,command(2,1,'skipped',{...closed,reason:'declined'}))
 assert.equal((await list(viewer)).boards[0].done,1)
 assert.equal((await list(viewer)).boards[0].open,498)
 // Reassign orphaned tasks after revocation. Old credentials cannot replay events.
 const orphan=command(3,0,'claim')
 await update(winner,orphan)
 await post(owner,'revoke',{id:winner.actor,previous:'editor'})
 await update(winner,orphan,401)
 await update(owner,command(3,1,'transfer',{owner:loser.actor}))
 await update(owner,command(3,2,'transfer',{owner:winner.actor}),409)
 assert.equal((await list(owner)).members.length,2)
 await post(owner,'role',{id:loser.actor,previous:'editor',role:'viewer'})
 await update(loser,finish,403)
 await update(loser,command(3,2,'done',closed),403)
 await update(owner,command(3,2,'transfer',{owner:owner.actor}))
 assert.deepEqual((await post(owner,'sync')).dispatchDue,{mine:1,overdue:1})
 // Full-size anonymous manifest fits while normal request ceilings stay intact.
 const full={id:crypto.randomUUID(),kind:'check',dues:Array(2500).fill(later)}
 const wide=(await post(owner,'dispatchCreate',full)).dispatch
 assert.equal(wide.board.tasks.length,2500)
 assert.equal(wide.boards.length,2)
 // Experiments and backup history may be restored. The dispatch ledger keeps
 // the original actions so that recovery cannot contact a second time.
 const redacted=await TeamBackup.collect(async input=>(await post(owner,input.action,input)).database,owner.room,false)
 const entries=redacted.audit.filter(r=>r.action==='dispatch')
 assert(entries.length>0&&entries.every(r=>r.subject===''&&r.detail===''))
 assert(!JSON.stringify(redacted).includes(id))
 const previous=(await post(owner,'snapshotDownload',{id:before.id})).file
 assert.equal(previous.counts.studies,0)
 const preview=await post(owner,'recoveryPreview',{id:before.id})
 assert.equal(preview.impact.removed,1)
 const recovered=await post(owner,'recover',{id:before.id,token:preview.token,confirmation:'RESTORE'})
 assert(recovered.epoch>0)
 await update(owner,command(3,3,'done',closed),409)
 await post(owner,'dispatchCreate',manifest,409)
 assert.deepEqual((await list(owner)).board.tasks.slice(0,2).map(t=>t.state),['done','skipped'])
 assert.deepEqual(await history(1),audit)
 await update(owner,{...command(3,3,'done',closed),epoch:recovered.epoch})
 assert.equal((await list(owner)).boards.find(r=>r.id===id).done,2)
 const undo=await post(owner,'recoveryPreview',{id:recovered.safety.id})
 assert.equal(undo.impact.added,1)
 await post(owner,'recover',{id:recovered.safety.id,token:undo.token,confirmation:'RESTORE'})
 assert.equal((await state(3)).state,'done')
 assert.equal((await post(owner,'status')).experiments.length,1)
 console.log('PASS · 500 B tasks, 2500-task import, concurrent claims, retries, correction, revocation, recover and undo')
}finally{rmSync(root,{recursive:true,force:true})}
