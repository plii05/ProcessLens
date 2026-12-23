// Public team API, temporary SQLite rooms and the browser inbox template.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {runInNewContext} from 'node:vm'
import {TeamRoom,teamEndpoint} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'

const dir=mkdtempSync(join(tmpdir(),'pl-mail-')),origin='http://127.0.0.1:3911'
const env={PROCESSLENS_LOOPBACK:'1',TEAM_ROOMS:createLocalRooms(TeamRoom,dir)}
const client=()=>({cookie:''})
const now=Date.now
// Deliberately share the same timestamp for the whole test, including joins.
Date.now=()=>1788000000000
async function call(user,action,fields={},status=200){
 const input={action,actor:user.actor,room:user.room,...fields}
 const res=await teamEndpoint(new Request(origin+'/api/team',{method:'POST',
  headers:{origin,cookie:user.cookie,'x-processlens':'1','content-type':'application/json'},
  body:JSON.stringify(input)}),env)
 const body=await res.json()
 assert.equal(res.status,status,action+': '+(body.code||res.status))
 const set=res.headers.get('set-cookie')
 if(set)user.cookie=set.split(';')[0]
 if(body.actor){
  user.actor=body.actor.id
  user.room=body.team.id
  assert(Number.isSafeInteger(body.unread)&&body.unread>=0)
 }
 return body
}
const admin=client(),editor=client(),reviewer=client(),viewer=client(),other=client()
const add=async(user,role,name)=>{
 const {invitation:key}=await call(admin,'invite',{role})
 const result=await call(user,'join',{key,name})
 assert.equal(result.unread,0)
 return result.personal
}
const inbox=async(user,opts)=>(await call(user,'inbox',opts)).inbox
const payload={kind:'targeting',settings:{coverage:25,margin:30,cost:.05,fixed:0,offer:'learned'}}
const title='Pilot <script> & budget'
const note='Never copy this private note'
try{
 await call(admin,'create',{team:'Temporary',name:'Owner'})
 await add(editor,'editor','Author')
 const reviewerKey=await add(reviewer,'reviewer','Reviewer')
 assert.equal((await inbox(admin)).through,null)
 const submit=await call(editor,'publish',{base:0,payload,title,note})
 const id=submit.experiment.id
 assert.equal(submit.unread,0)
 assert.equal((await call(reviewer,'sync')).unread,1)
 const first=await inbox(reviewer)
 assert.equal(first.items.length,1)
 assert.equal(first.items[0].pending,true)
 assert.equal(first.items[0].read,false)
 assert.equal(first.items[0].seq,1) // no gaps disclosing private account activity
 await add(viewer,'viewer','Reader')
 assert.equal((await inbox(viewer)).items.length,0)
 await call(viewer,'read',{seq:first.through},404)
 await call(editor,'read',{seq:first.through},404)
 await call(other,'create',{team:'Other',name:'Separate owner'})
 await call(other,'readAll',{through:first.through},404)
 await call(reviewer,'read',{seq:first.through,actor:admin.actor},409)
 await call(reviewer,'readAll',{through:Number.MAX_SAFE_INTEGER},404)
 for(const invalid of ['1',0,-1,1.5]){
  await call(reviewer,'read',{seq:invalid},400)
  await call(reviewer,'readAll',{through:invalid},400)
  await call(reviewer,'inbox',{before:invalid},400)
 }
 // Simulate the upgrade of an existing v2.6 team; the old log and business
 // tables survive without any new permission or history being granted.
 const db=new DatabaseSync(join(dir,admin.room+'.sqlite'))
 db.exec('DROP TABLE team_mail_reads; DROP TABLE team_mail_watermarks; DROP TABLE team_mail; DROP INDEX team_join_position;')
 db.close()
 assert.deepEqual(await inbox(reviewer),first)
 assert.equal((await inbox(viewer)).items.length,0)
 await call(reviewer,'review',{base:1,id,note,stage:'changes'})
 assert.equal((await inbox(editor)).items[0].type,'changes')
 assert.equal((await inbox(reviewer)).items[0].pending,false)
 await call(editor,'publish',{base:1,id,payload,note})
 const pending=await inbox(reviewer)
 assert(pending.items[0].pending)
 assert.equal((await inbox(viewer)).items[0].pending,false)
 await call(reviewer,'review',{base:2,id,note,stage:'approved'})
 await call(editor,'restore',{base:2,id,from:1,note})
 await call(admin,'comment',{base:3,id,note})
 const snap=await inbox(reviewer),latest=snap.items[0]
 assert.deepEqual(snap.items.map(x=>x.type),['comment','restore','publish','publish'])
 assert.deepEqual(snap.items.map(x=>x.pending),[false,true,false,false])
 const {items}=await inbox(viewer)
 assert.deepEqual(items.map(x=>x.type),['comment','restore','approved','publish','changes'])
 for(const item of items){
  assert.deepEqual(Object.keys(item).sort(),['at','by','id','pending','read','seq','title','type','v'])
  assert(!JSON.stringify(item).includes(note))
 }
 await call(viewer,'audit',{},403)
 const audit=(await call(admin,'audit')).events
 // Idempotent single read. Older cutoffs must neither affect later messages
 // nor undo acknowledgments made by another tab.
 for(let i=0;i<2;i++)assert.equal((await call(reviewer,'read',{seq:latest.seq})).unread,3)
 assert.equal((await call(reviewer,'readAll',{through:pending.through})).unread,1)
 assert.equal((await call(reviewer,'readAll',{through:first.through})).unread,1)
 assert.equal((await call(viewer,'sync')).unread,5)
 assert.deepEqual((await call(admin,'audit')).events,audit)
 await call(reviewer,'logout')
 await call(reviewer,'login',{key:reviewerKey})
 assert.deepEqual((await inbox(reviewer)).items.map(m=>m.read),[true,false,true,true])
 // Matching the client cutoff also protects against arrivals during pagination.
 for(let i=0;i<24;i++)await call(editor,'comment',{base:3,id,note})
 const top=await call(reviewer,'readAll',{through:snap.through})
 assert.equal(top.unread,24)
 assert.equal(top.inbox.items.length,20)
 await call(editor,'comment',{base:3,id,note})
 const older=await inbox(reviewer,{before:top.inbox.next})
 assert.equal(older.items.length,8)
 assert.equal(older.through,null)
 assert.equal(older.next,null)
 const ids=[...top.inbox.items,...older.items].map(item=>item.seq)
 assert.equal(new Set(ids).size,ids.length)
 const selected=await call(reviewer,'read',{seq:older.items[0].seq,before:older.before})
 assert(selected.inbox.items[0].read)
 assert.equal((await call(reviewer,'readAll',{through:top.inbox.through})).unread,1)
 const last=await call(reviewer,'inbox')
 assert.equal((await call(reviewer,'readAll',{through:last.inbox.through})).unread,0)
 await call(admin,'revoke',{id:viewer.actor,previous:'viewer'})
 await call(viewer,'inbox',{},401)

 // Use the shipped escaping, time and button helpers in both languages.
 const app=readFileSync('web/app.js','utf8').split('\n')
 const source=[app.find(s=>s.startsWith('const $=')),app.find(s=>s.startsWith('const tag=')),
  readFileSync('web/study-ui.js','utf8'),readFileSync('web/team-inbox.js','utf8'),'TeamInbox'].join('\n;\n')
 for(const english of [true,false]){
  const ui=runInNewContext(source,{english})
  const html=ui.view(top.inbox,top.unread,false)
  assert(html.includes('&lt;script&gt; &amp; budget')&&!html.includes('<script>'))
  assert(html.includes("TeamDesk.mail('readAll',"+top.inbox.through+")"))
  assert(html.includes("TeamDesk.mail('inbox',"+top.inbox.next+")"))
  assert(html.includes("TeamDesk.mail('open',0)"))
  assert(html.includes("TeamDesk.mail('read',"+top.inbox.items[0].seq+")"))
  assert.match(html,english?/Mark all as read/:/全部标为已读/)
  if(english)assert.doesNotMatch(html,/[一-龿]/)
  const demo=ui.demo({title,id,versions:[{v:2,by:'A',at:1},{v:1,by:'A',at:0}]})
  const page=ui.view(demo,1,true)
  assert(page.includes("TeamDesk.mail('open',1)")&&!page.includes("TeamDesk.mail('read"))
 }
 console.log('PASS · private inbox, upgrades, scoped history, review notices, persistent receipts, stale cutoffs, paging and bilingual UI')
}finally{Date.now=now;rmSync(dir,{recursive:true,force:true})}
