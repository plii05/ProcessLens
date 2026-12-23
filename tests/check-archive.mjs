// Real SQLite, real gzip and checksums. No credentials or network calls.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {ArchiveStore} from '../worker/archive.mjs'

const day=86400000,start=Date.UTC(2026,0,1,17,58)
const room=crypto.randomUUID(),other=crypto.randomUUID(),actor=crypto.randomUUID()
const db=new DatabaseSync(':memory:')
let fault=''
const rows=(q,...args)=>db.prepare(q).all(...args)
const number=table=>rows('SELECT COUNT(*) AS n FROM '+table)[0].n
const ctx={storage:{
 sql:{exec(q,...args){
  const result=rows(q,...args)
  if(fault&&q.includes(fault))throw Error('Injected fault')
  return {toArray:()=>result}
 }},
 transactionSync(fn){
  db.exec('BEGIN IMMEDIATE')
  try{
   const result=fn()
   db.exec('COMMIT')
   return result
  }catch(error){db.exec('ROLLBACK');throw error}
 }
}}
const code=name=>err=>err.message===name
async function make(at,extra='',team=room){
 const data={
  format:'processlens.team.v1',room:team,at,
  counts:{studies:0,revisions:0,events:0,audit:1},studies:[],revisions:[],events:[],
  audit:[{seq:1,at:start,actor,name:'负责人',role:'owner',action:'create',subject:'',detail:''}]
 }
 if(extra){
  // Stress the codec independently of the application schema checks.
  data.events=[{at:start,note:extra,sha256:'f'.repeat(64)}]
  data.counts.events=1
 }
 const bytes=new TextEncoder().encode(JSON.stringify(data))
 const sha256=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex')
 return JSON.stringify({...data,sha256})
}
try{
 let store=new ArchiveStore(ctx)
 assert.deepEqual(store.list(room,start),{items:[],used:0,limit:768000000,warning:false})
 const original=await make(start)
 const next=await make(start+1)
 assert.throws(()=>store.list(other,start),code('CONTEXT'))
 await assert.rejects(store.put(other,'manual',await make(start,'',other),start),code('CONTEXT'))
 await assert.rejects(store.put(other,'daily',original,start),code('CONTEXT'))
 await assert.rejects(store.put(room,'injected',original,start),code('INVALID'))
 await assert.rejects(store.put(room,'manual','{bad',start),code('INVALID'))
 await assert.rejects(store.put(room,'safety',original.replace('负责人','Admin'),start),code('CORRUPT'))
 await assert.rejects(store.put(room,'manual','中'.repeat(3*1024*1024),start),code('SIZE'))
 assert.equal(number('archive_snapshots'),0)
 for(const when of [Infinity,NaN,-1,123.5,new Date(),Number.MAX_SAFE_INTEGER]){
  assert.throws(()=>store.list(room,when),code('INVALID'))
 }

 // Twenty-four concurrent deliveries of one day must count once. Both
 // snapshot content and creation timestamp come from the successful writer.
 const race=await Promise.all(Array.from({length:24},(_,i)=>store.put(room,'daily',original,start+i)))
 assert.equal(new Set(race.map(s=>s.id)).size,1)
 const first=race[0]
 assert.equal(first.bytes,Buffer.byteLength(original))
 assert.equal(first.sha256,JSON.parse(original).sha256)
 assert.equal(number('archive_snapshots'),1)
 const colliding=await store.put(room,'daily',next,start+60_000)
 assert.equal(colliding.id,first.id)
 assert.equal(await store.get(room,first.id,start+60_000),original)
 const second=await store.put(room,'daily',next,start+120_000)
 assert.notEqual(second.id,first.id,'02:00 Shanghai must create a new daily identifier')
 const utcMidnight=await store.put(room,'daily',next,start+7*3600000)
 assert.equal(utcMidnight.id,second.id,'UTC midnight does not start a second schedule slot')
 assert.equal(number('archive_chunks'),1,'changed snapshot timestamp should reuse gzip payload')
 assert.equal(await store.get(room,second.id,start+120_000),next)
 assert.deepEqual(store.list(room,start+120_000).items,[second,first])
 await assert.rejects(store.get(other,second.id,start+120_000),code('CONTEXT'))
 await assert.rejects(store.get(room,crypto.randomUUID(),start+120_000),code('NOT_FOUND'))
 store=new ArchiveStore(ctx)
 assert.equal(await store.get(room,second.id,start+120_000),next,'fresh instance still reads file')

 const prefix='{"at":'+start+',"sha256":"'+'f'.repeat(64)+'"}\t中 😀'
 const raw=await make(start+day,prefix+randomBytes(720000).toString('base64'))
 const sample=await store.put(room,'manual',raw,start+day)
 assert(number('archive_chunks')>=4)
 assert.equal(await store.get(room,sample.id,start+day),raw)
 const used=store.list(room,start+day).used
 assert(used<sample.bytes&&used>700000)
 const cap=new ArchiveStore(ctx,used+100)
 assert(cap.list(room,start+day).warning)
 await assert.rejects(cap.put(room,'manual',next,start+day),code('ARCHIVE_FULL'))
 assert.equal(number('archive_snapshots'),3,'no early deletion on quota failure')
 assert.equal(await store.get(room,sample.id,start+day),raw)

 // A transaction failure after all chunks and even after the manifest
 // INSERT must not leave a partial snapshot or consume the idempotence key.
 const changed=await make(start+day,'pending submission')
 const before=store.list(room,start+day)
 const chunks=number('archive_chunks')
 for(const step of ['INSERT INTO archive_chunks','INSERT INTO archive_snapshots']){
  fault=step
  await assert.rejects(store.put(room,'safety',changed,start+day),code('Injected fault'))
  fault=''
  assert.deepEqual(store.list(room,start+day),before)
  assert.equal(number('archive_chunks'),chunks)
 }
 const safety=await store.put(room,'safety',changed,start+day)
 assert.equal(await store.get(room,safety.id,start+day),changed)
 // Repeated archived reads are deterministic, even if later snapshots exist.
 for(const v of await Promise.all(Array.from({length:12},()=>store.get(room,safety.id,start+day))))assert.equal(v,changed)
 const cutoff=first.at+day*90
 assert.equal(store.list(room,cutoff-1).items.length,4)
 await assert.rejects(store.get(room,first.id,cutoff),code('NOT_FOUND'))
 assert.equal(store.list(room,cutoff).items.length,3)
 assert.equal(await store.get(room,second.id,cutoff),next,'retained shared payload')
 assert.equal(number('archive_chunks'),chunks+1)
 assert.equal(store.list(room,second.at+90*day).items.length,2)
 assert.equal(number('archive_chunks'),chunks)
 rows('UPDATE archive_chunks SET data=zeroblob(length(data)) WHERE part=1')
 await assert.rejects(store.get(room,sample.id,cutoff+120_000),code('CORRUPT'))
 await assert.rejects(store.put(room,'safety',raw,cutoff+120_000),code('CORRUPT'))
 rows("UPDATE archive_snapshots SET sha256=? WHERE id=?",'0'.repeat(64),safety.id)
 await assert.rejects(store.get(room,safety.id,cutoff+120_000),code('CORRUPT'))
 rows('DELETE FROM archive_chunks WHERE part=2')
 await assert.rejects(store.get(room,sample.id,cutoff+120_000),code('CORRUPT'))
 store.list(room,start+day*91)
 assert.equal(number('archive_chunks'),0)
 assert.equal(number('archive_snapshots'),0)
 assert.equal(store.list(room,start+day*91).used,0)
 // A 180-day replay stays bounded at 90 daily copies, shares unchanged
 // payloads and releases the entire content after the final expiration.
 for(let i=0;i<180;i++){
  const now=start+day*(100+i)
  await store.put(room,'daily',await make(now),now)
  assert.equal(store.list(room,now).items.length,Math.min(90,i+1))
 }
 assert.equal(number('archive_chunks'),1)
 assert.equal(store.list(room,start+day*369).items.length,0)
 assert.equal(number('archive_chunks'),0)
 console.log('PASS · 180 daily ticks, 24 simultaneous alarms, 02:00 Shanghai idempotence, archive isolation, quota refusal, gzip chunks, shared expiry, tamper detection and fault rollback')
}finally{db.close()}
