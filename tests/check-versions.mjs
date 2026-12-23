// Exercise the same SQLite schema and synchronous transaction boundary as the Worker.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {versionStore} from '../worker/versions.mjs'

const owner={id:'member-a',name:'Owner',role:'owner'}
const editor={id:'member-b',name:'Editor',role:'editor'}
const reviewer={id:'member-c',name:'Reviewer',role:'reviewer'}
const viewer={id:'member-d',name:'Reader',role:'viewer'}
const fail=(code,status)=>{throw Object.assign(new Error(code),{code,status})}
function team(){
 const db=new DatabaseSync(':memory:')
 const exec=(sql,...args)=>db.prepare(sql).all(...args)
 exec('CREATE TABLE audit (action TEXT,subject TEXT,detail TEXT)')
 const validate=p=>{
  if(!p||!Number.isFinite(p.value))fail('INVALID',400)
  return {kind:p.kind,value:p.value,label:p.label||''}
 }
 const log=(...args)=>exec('INSERT INTO audit VALUES (?,?,?)',...args)
 const store=()=>versionStore(exec,validate,fail,log)
 let api=store(),tick=100
 function send(body,user=owner){
  db.exec('BEGIN IMMEDIATE')
  try{
   const response=api.perform(body,user,++tick)
   db.exec('COMMIT')
   return response
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 return {db,send,overview:()=>api.overview(),reload:()=>{api=store()},audit:()=>exec('SELECT * FROM audit')}
}
const main=team(),isolated=team()
const {send}=main
const reject=(input,actor,code,status,ctx=main)=>{
 const before=ctx.audit().length
 assert.throws(()=>ctx.send(input,actor),err=>err.code===code&&err.status===status,code)
 assert.equal(ctx.audit().length,before)
}
const make=(title='Test',value=1)=>({action:'publish',base:0,title,
 payload:{kind:'field',value,secret:'omitted'},note:'private note'})
assert.deepEqual(main.overview(),[])
for(const actor of [viewer,reviewer])reject(make(),actor,'FORBIDDEN',403)
for(const title of ['  ','a\nb','a'.repeat(81),1])reject(make(title),owner,'INVALID',400)
for(const extra of [{base:1},{base:'0'},{id:null},{payload:{kind:'other',value:1}},
 {payload:{kind:'field',label:'汉'.repeat(3000),value:2}},{note:'x'.repeat(501)}]){
 reject({...make(),...extra},editor,'INVALID',400)
}
assert.deepEqual(main.overview(),[])
const first=send({...make('  First  '),stage:'approved',author:reviewer.id},editor)
const {id}=first,get={action:'detail',id}
assert.equal(first.title,'First')
assert.equal(first.by,editor.name)
assert.equal(first.stage,'pending')
assert.equal(first.versions[0].author,editor.id)
assert.equal(first.versions[0].from,null)
assert.deepEqual(first.versions[0].payload,{kind:'field',value:1,label:''})
assert.deepEqual(send(get,viewer),first)
assert.equal(main.audit().length,1)
assert(!JSON.stringify(main.overview()).includes('private note'))
reject(make('first'),owner,'DUPLICATE',409)
reject(get,{...viewer,role:'unknown'},'FORBIDDEN',403)
reject(get,{...owner,id:''},'FORBIDDEN',403)
reject(get,null,'FORBIDDEN',403)
reject({action:'detail'},viewer,'INVALID',400)
reject({...get,id:'not-there'},owner,'NOT_FOUND',404)
reject(get,owner,'NOT_FOUND',404,isolated)
assert.equal(isolated.overview().length,0)
const comment={action:'comment',id,base:1,note:'private discussion'}
const review={action:'review',id,base:1,note:'private review',stage:'changes'}
const revise={...make('First',2),base:1,id}
const restore={action:'restore',id,base:2,from:1,note:'restore original'}
for(const action of [comment,review,revise,restore])reject(action,viewer,'FORBIDDEN',403)
reject(revise,reviewer,'FORBIDDEN',403)
reject(restore,reviewer,'FORBIDDEN',403)
reject(review,editor,'FORBIDDEN',403)
reject(review,{...editor,role:'reviewer'},'SELF_REVIEW',403)
reject({...review,stage:'pending'},reviewer,'INVALID',400)
reject({...review,note:''},owner,'INVALID',400)
reject({...comment,note:' '},editor,'INVALID',400)
reject({...revise,title:'Other'},editor,'INVALID',400)
reject({...revise,payload:{kind:'trial',value:7}},editor,'INVALID',400)
reject({...restore,base:1},editor,'INVALID',400)
send(make('Second'),owner)
assert.equal(main.overview()[0].title,'Second')
assert.equal(send(comment,editor).stage,'pending')
assert.equal(main.overview()[0].id,id)
assert.equal(send(review,reviewer).stage,'changes')
reject({...review,stage:'approved'},owner,'REVIEWED',409)
assert.equal(send(comment,owner).stage,'changes')
const second=send(revise,owner)
assert.equal(second.head,2)
assert.equal(second.stage,'pending')
assert.equal(second.versions[1].stage,'changes')
assert.equal(second.comments.filter(c=>c.type==='changes').length,1)
for(const stale of [comment,revise,review,{...restore,base:1}])reject(stale,owner,'CONFLICT',409)
const approve={...review,base:2,stage:'approved'}
reject(approve,owner,'SELF_REVIEW',403)
assert.equal(send(approve,reviewer).stage,'approved')
reject(approve,reviewer,'REVIEWED',409)
for(const from of [0,2,3,1.5,'1'])reject({...restore,from},owner,'INVALID',400)
const third=send({...restore,payload:{kind:'trial',value:90}},editor)
assert.equal(third.stage,'pending')
assert.equal(third.head,3)
assert.equal(third.versions[0].from,1)
assert.deepEqual(third.versions.map(v=>v.payload.value),[1,2,1])
assert.deepEqual(third.versions.map(v=>v.stage),['pending','approved','changes'])
assert.deepEqual(third.comments.map(c=>c.type),['approved','comment','changes','comment'])
assert.deepEqual(third.comments.map(c=>c.v),[2,1,1,1])
assert.equal(send({...approve,base:3},owner).stage,'approved')
const history=send(get,viewer)
main.reload()
assert.deepEqual(send(get,viewer),history)
assert(main.audit().every(e=>!JSON.stringify(e).includes('private')))
assert.deepEqual(main.audit().filter(r=>r.subject===id).map(r=>r.action),
 ['publish','comment','review','comment','publish','review','restore','review'])

// A failed audit insert rolls back the revision, the summary and the pointer.
main.db.exec("CREATE TRIGGER fail_log BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT, 'test rollback'); END")
assert.throws(()=>send({...revise,base:3}),/test rollback/)
assert.deepEqual(send(get,viewer),history)
main.db.close()

// Noisy discussions cannot consume the slots reserved for independent reviews.
const test=isolated.send(make())
const local={id:test.id,base:1}
for(let i=0;i<200;i++)isolated.send({...comment,...local},reviewer)
reject({...comment,...local},editor,'QUOTA',429,isolated)
assert.equal(isolated.send({...review,...local},reviewer).comments.length,201)
for(let base=1;base<30;base++)isolated.send({...make(),...local,base},editor)
reject({...make(),...local,base:30},editor,'QUOTA',429,isolated)
for(let i=1;i<50;i++)isolated.send(make('new-'+i))
reject(make('full'),owner,'QUOTA',429,isolated)
assert.equal(isolated.overview().length,50)
isolated.db.close()
console.log('PASS · SQLite experiment isolation, permissions, review history, stale writes, restore, atomic audit and quotas')
