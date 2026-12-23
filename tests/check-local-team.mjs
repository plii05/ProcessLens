// Exercise the Node SQLite binding without an HTTP listener or real accounts.
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readdirSync,rmSync,statSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createLocalRooms} from '../worker/local-team.mjs'

globalThis.fetch=()=>assert.fail('Unexpected network request')
class TestRoom{
 constructor(ctx){
  this.store=ctx.storage
  const {sql}=this.store
  assert.deepEqual(sql.exec(
   'CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY,title TEXT);'+
   'CREATE INDEX IF NOT EXISTS ix_title ON entries(title);'
  ).toArray(),[])
 }
 async fetch(request){
  const {sql,transactionSync}=this.store
  const run=(query,...args)=>sql.exec(query,...args).toArray()
  const action=new URL(request.url).pathname
  if(action==='/read')return Response.json([...sql.exec('SELECT * FROM entries ORDER BY id')])
  if(action==='/abort'){
   try{
    transactionSync(()=>{
     run('INSERT INTO entries (title) VALUES (?)','Not committed')
     throw Error('Testing rollback')
    })
   }catch(e){assert.equal(e.message,'Testing rollback')}
   return new Response(null,{status:409})
  }
  if(action==='/throw')throw Error('Simulated room failure')
  if(action==='/async')return transactionSync(()=>Promise.resolve())
  if(action==='/wait')await new Promise(resolve=>setTimeout(resolve,15))
  const text=await request.text()
  const id=transactionSync(()=>{
   assert.deepEqual(run('INSERT INTO entries(title) VALUES (?)',text),[])
   return run('SELECT last_insert_rowid() AS id')[0].id
  })
  return Response.json({id})
 }
}

const base=mkdtempSync(join(tmpdir(),'processlens-rooms-'))
const dir=join(base,'rooms')
try{
 const rooms=createLocalRooms(TestRoom,dir)
 const a=crypto.randomUUID(),b=crypto.randomUUID()
 const endpoint='https://test.invalid/'
 const get=id=>rooms.get(rooms.idFromName(id))
 const list=async stub=>(await stub.fetch(new Request(endpoint+'read'))).json()
 const add=async (stub,body,path='save')=>(await stub.fetch(endpoint+path,{method:'POST',body})).json()
 for(const invalid of ['','.',null,'../'+a,a+'?mode=memory',a+'\n','::',123,{}]){
  assert.throws(()=>rooms.idFromName(invalid),/UUID/)
  assert.throws(()=>rooms.get(invalid),/UUID/)
 }
 assert.equal(rooms.idFromName(a.toUpperCase()),a)
 const first=get(a),second=get(b)
 assert.deepEqual(await list(first),[])
 assert.equal((await second.fetch(endpoint+'abort')).status,409)
 await assert.rejects(second.fetch(endpoint+'async'),/synchronous/)
 assert(!existsSync(dir))
 const value="O'Reilly · 测试"
 const jobs=[add(first,value,'wait'),add(get(a),'Second')]
 assert.deepEqual(await Promise.all(jobs),[{id:1},{id:2}])
 const expected=[{id:1,title:value},{id:2,title:'Second'}]
 assert.deepEqual(await list(first),expected)
 assert.deepEqual(await list(second),[])
 assert.deepEqual(readdirSync(dir),[a+'.sqlite'])
 if(process.platform!=='win32'){
  assert.equal(statSync(dir).mode&0o077,0)
  assert.equal(statSync(join(dir,a+'.sqlite')).mode&0o077,0)
 }
 assert.equal((await first.fetch(endpoint+'abort')).status,409)
 await assert.rejects(first.fetch(endpoint+'throw'),/Simulated room failure/)
 assert.deepEqual(await list(first),expected)
 assert.deepEqual(await add(second,'Unrelated'),{id:1})
 const restarted=createLocalRooms(TestRoom,dir)
 assert.deepEqual(await list(restarted.get(a)),expected)
 assert.deepEqual(await list(restarted.get(b)),[{id:1,title:'Unrelated'}])
 if(process.platform!=='win32'){
  const other=crypto.randomUUID()
  symlinkSync(join(dir,a+'.sqlite'),join(dir,other+'.sqlite'))
  await assert.rejects(list(get(other)),/storage file/)
  const link=join(base,'linked')
  symlinkSync(dir,link)
  await assert.rejects(list(createLocalRooms(TestRoom,link).get(a)),/storage directory/)
 }
 console.log('PASS · SQLite room isolation, lazy creation, restart, atomic writes, concurrency and path checks')
}finally{
 rmSync(base,{recursive:true,force:true})
}
