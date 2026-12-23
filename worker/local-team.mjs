// Local development only. The production worker uses Cloudflare's room binding.
import {archiveClient,ArchiveService} from './schedule.mjs'
import {DatabaseSync} from 'node:sqlite'
import {closeSync,linkSync,lstatSync,mkdirSync,openSync,unlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'

function roomId(value){
 if(typeof value!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))throw Error('Invalid team UUID')
 return value.toLowerCase()
}

// A room that has not been created yet is read in memory. Schema setup and
// unsuccessful joins must not leave empty databases on disk.
function publish(db,folder,file){
 mkdirSync(folder,{recursive:true,mode:0o700})
 if(!lstatSync(folder).isDirectory())throw Error('Invalid team storage directory')
 const temp=file+'-'+crypto.randomUUID()+'.tmp'
 closeSync(openSync(temp,'wx',0o600))
 try{
  db.prepare('VACUUM INTO ?').run(temp)
  // Publish the complete database without overwriting a concurrent creator.
  linkSync(temp,file)
 }finally{unlinkSync(temp)}
}

function adapter(db,fresh){
 const changes=fresh?db.prepare('SELECT total_changes() AS n'):null
 let dirty=false,active=false
 const sql={
  get databaseSize(){
   return db.prepare('PRAGMA page_count').get().page_count*db.prepare('PRAGMA page_size').get().page_size
  },
  exec(query,...args){
  const before=changes?.get().n
  let rows=[]
  // SQLite prepares one statement at a time. Bind values only to the last,
  // allowing a series of unbound CREATE statements during initialization.
  let rest=query.trim()
  while(rest){
   const statement=db.prepare(rest)
   rest=rest.slice(statement.sourceSQL.length).trim()
   rows=statement.all(...(rest?[]:args)).map(row=>({...row}))
  }
  if(fresh&&changes.get().n!==before)dirty=true
  return {toArray:()=>rows,[Symbol.iterator]:()=>rows[Symbol.iterator]()}
 }}
 function transactionSync(fn){
  if(active)throw Error('Nested room transaction')
  const previous=dirty
  db.exec('BEGIN IMMEDIATE')
  active=true
  try{
   const value=fn()
   if(typeof value?.then==='function')throw Error('Expected a synchronous room transaction')
   db.exec('COMMIT')
   return value
  }catch(error){
   dirty=previous
   if(db.isTransaction)db.exec('ROLLBACK')
   throw error
  }finally{active=false}
 }
 return {storage:{sql,transactionSync},written:()=>dirty}
}

export function createLocalRooms(TeamRoom,directory){
 const root=resolve(directory||'.processlens/teams')
 const archives=roomsOnDisk(ArchiveService,join(root,'archives'))
 return roomsOnDisk(TeamRoom,root,archiveClient(archives))
}
function roomsOnDisk(TeamRoom,directory,archive){
 const folder=resolve(directory||'.processlens/teams')
 const pending=new Map()
 async function dispatch(id,request){
  const file=join(folder,id+'.sqlite')
  const root=lstatSync(folder,{throwIfNoEntry:false})
  if(root&&!root.isDirectory())throw Error('Invalid team storage directory')
  const existing=lstatSync(file,{throwIfNoEntry:false})
  if(existing&&(!existing.isFile()||existing.nlink!==1))throw Error('Invalid team storage file')
  const db=new DatabaseSync(existing?file:':memory:')
  try{
   db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON')
   const {storage,written}=adapter(db,!existing)
   const response=await new TeamRoom({storage},undefined,archive).fetch(request)
   if(!existing&&written())publish(db,folder,file)
   return response
  }finally{db.close()}
 }
 return {
  idFromName:roomId,
  get(value){
   const id=roomId(value)
   return {fetch(input,init){
    const request=input instanceof Request&&!init?input:new Request(input,init)
    // Serialize even when a room awaits work before its transaction.
    const next=(pending.get(id)||Promise.resolve()).then(()=>dispatch(id,request))
    const tail=next.then(done,done)
    function done(){if(pending.get(id)===tail)pending.delete(id)}
    pending.set(id,tail)
    return next
   }}
  }
 }
}
