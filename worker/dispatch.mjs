// The execution ledger is independent of study revisions. Rolling back an
// analysis must never reissue work that has already happened in the field.
// All calls run inside the authenticated room's synchronous SQLite transaction.
export function dispatchStore(exec,actor,fail,log,now){
 const one=(...args)=>exec(...args)[0]
 const exists=()=>one("SELECT 1 FROM sqlite_master WHERE type='table' AND name='dispatch_tasks'")
 const invalid=()=>fail('INVALID',400)
 const conflict=()=>fail('CONFLICT',409)
 const denied=()=>fail('FORBIDDEN',403)
 const quota=()=>fail('QUOTA',429)
 const absent=()=>fail('NOT_FOUND',404)
 const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s)
 const time=v=>Number.isSafeInteger(v)&&v>0&&v<=8640000000000000
 const due=()=>exists()?one(`SELECT COUNT(*) AS mine,COUNT(CASE WHEN due<? THEN 1 END) AS overdue
   FROM dispatch_tasks WHERE state='active' AND owner=?`,now,actor.id):{mine:0,overdue:0}
 function install(){
  if(exists())return
  exec(`CREATE TABLE dispatch_boards(
   id TEXT PRIMARY KEY,kind TEXT NOT NULL,created INTEGER NOT NULL,
   creator TEXT NOT NULL REFERENCES team_members(id))`)
  exec(`CREATE TABLE dispatch_tasks(
   board TEXT NOT NULL REFERENCES dispatch_boards(id),no INTEGER NOT NULL,due INTEGER NOT NULL,
   version INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'pending',
   owner TEXT REFERENCES team_members(id),reason TEXT NOT NULL DEFAULT '',at INTEGER,cents INTEGER,
   PRIMARY KEY(board,no))`)
  exec("CREATE INDEX dispatch_mine ON dispatch_tasks(owner,due) WHERE state='active'")
  exec(`CREATE TABLE dispatch_events(
   request_id TEXT PRIMARY KEY,board TEXT NOT NULL,no INTEGER NOT NULL,version INTEGER NOT NULL,
   actor TEXT NOT NULL REFERENCES team_members(id),recorded INTEGER NOT NULL,op TEXT NOT NULL,
   state TEXT NOT NULL,owner TEXT NOT NULL REFERENCES team_members(id),reason TEXT NOT NULL,at INTEGER,cents INTEGER,
   UNIQUE(board,no,version),FOREIGN KEY(board,no) REFERENCES dispatch_tasks(board,no))`)
 }
 // Allow only anonymous ordinal numbers and scheduling data. Keep titles,
 // external case IDs, free text and input features outside the team database.
 function exact(input,keys){
  const allowed=['action','actor','room','epoch',...keys]
  if(Object.keys(input).some(k=>!allowed.includes(k)))invalid()
 }
 const projection=({cents,...row})=>({...row,cost:cents===null?null:cents/100})
 function board(id){
  const b=one('SELECT id,kind,creator,created FROM dispatch_boards WHERE id=?',id)
  if(!b)return null
  const tasks=exec(`SELECT no,due,version,state,owner,reason,at,cents FROM dispatch_tasks
   WHERE board=? ORDER BY no`,id).map(projection)
  return {...b,tasks}
 }
 function create(input){
  const {id,kind,dues}=input
  exact(input,['id','kind','dues'])
  if(!['check','contact','escalate','other'].includes(kind)||!Array.isArray(dues)||
    !dues.length||dues.length>2500||!dues.every(time))invalid()
  const current=board(id)
  if(current){
   if(current.kind!==kind||current.tasks.length!==dues.length||current.tasks.some((t,i)=>t.due!==dues[i]))conflict()
   return // The same batch can be retried, even after some tasks have closed.
  }
  if(one('SELECT COUNT(*) AS n FROM dispatch_boards').n>=50)quota()
  exec('INSERT INTO dispatch_boards VALUES(?,?,?,?)',id,kind,now,actor.id)
  // Stay under 100 bound parameters per statement in Workers SQLite.
  for(let i=0;i<dues.length;i+=30){
   const page=dues.slice(i,i+30)
   exec('INSERT INTO dispatch_tasks(board,no,due) VALUES '+page.map(()=>'(?,?,?)').join(','),
     ...page.flatMap((v,j)=>[id,i+j+1,v]))
  }
  log('dispatch',id,'create '+dues.length)
 }
 function update(input){
  const {id,no,version,requestId,op}=input
  const closing=['done','failed','skipped'].includes(op)
  const fields=closing?['at','reason','cost']:op==='reopen'?['reason']:op==='transfer'?['owner']:[]
  exact(input,['id','no','version','requestId','op',...fields])
  if(!uuid(requestId)||!Number.isSafeInteger(version)||version<0)invalid()
  let at=null,cents=null,reason='',owner=actor.id
  if(closing){
   at=input.at
   const v=input.cost
   if(!time(at)||at>now+300000||!Number.isFinite(v)||v<0||v>1e9)invalid()
   cents=Math.round(v*100)
   if(cents/100!==v)invalid()
   if(op==='done'){
    if(input.reason!==undefined&&input.reason!=='')invalid()
   }else{
    reason=input.reason
    if(!['capacity','unreachable','declined','ineligible','technical','other'].includes(reason))invalid()
   }
  }else if(op==='transfer'){
   owner=input.owner
   if(!uuid(owner))invalid()
  }else if(op==='reopen'){
   reason=input.reason
   if(reason!=='correction')invalid()
  }else if(op!=='claim')invalid()
  const prior=one('SELECT * FROM dispatch_events WHERE request_id=?',requestId)
  if(prior){
   // Reject a reused idempotency key with any change to the original command.
   if(prior.actor!==actor.id||prior.board!==id||prior.no!==no||prior.version!==version+1||
     prior.op!==op||prior.owner!==owner||prior.at!==at||prior.cents!==cents||prior.reason!==reason)conflict()
   return
  }
  const row=one('SELECT state,owner,version FROM dispatch_tasks WHERE board=? AND no=?',id,no)
  if(!row)absent()
  if(row.version!==version)conflict()
  const mine=row.owner===actor.id,admin=actor.role==='owner'
  if(op==='claim'){
   if(row.state!=='pending')conflict()
  }else if(op==='transfer'){
   if(!admin&&!mine)denied()
   if(!['pending','active'].includes(row.state)||row.owner===owner)conflict()
   if(!one("SELECT 1 FROM team_members WHERE id=? AND active=1 AND role IN ('owner','editor')",owner))conflict()
  }else if(op==='reopen'){
   if(!admin&&!mine)denied()
   if(!['done','skipped','failed'].includes(row.state))conflict()
  }else{
   if(row.state!=='active')conflict()
   if(!mine)denied()
  }
  // Reserve the final slot for closing a task, so repeated transfers cannot
  // strand work in the active state when the bounded history fills up.
  if(version>=(closing?100:99))quota()
  const state=closing?op:'active'
  exec('UPDATE dispatch_tasks SET version=?,state=?,owner=?,reason=?,at=?,cents=? WHERE board=? AND no=?',
    version+1,state,owner,reason,at,cents,id,no)
  exec('INSERT INTO dispatch_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
    requestId,id,no,version+1,actor.id,now,op,state,owner,reason,at,cents)
  log('dispatch',id,'#'+no+' '+op)
 }
 function perform(input){
  const {action,id,no}=input
  if(['dispatchCreate','dispatchUpdate'].includes(action)&&!['owner','editor'].includes(actor.role))denied()
  if((action!=='dispatchList'||id!==undefined)&&!uuid(id))invalid()
  if(['dispatchUpdate','dispatchHistory'].includes(action)&&(!Number.isInteger(no)||no<1||no>2500))invalid()
  install()
  if(action==='dispatchCreate')create(input)
  else if(action==='dispatchUpdate')update(input)
  else if(action==='dispatchList')exact(input,['id'])
  else if(action==='dispatchHistory')exact(input,['id','no'])
  else invalid()
  const selected=id?board(id):null
  if(id&&!selected)absent()
  const boards=exec(`SELECT b.id,b.kind,b.created,COUNT(*) AS count,
   SUM(t.state='done') AS done,SUM(t.state IN ('pending','active')) AS open,
   SUM(t.state IN ('pending','active') AND t.due<?) AS overdue,
   COUNT(CASE WHEN t.state='active' AND t.owner=? THEN 1 END) AS mine
   FROM dispatch_boards b JOIN dispatch_tasks t ON b.id=t.board
   GROUP BY b.id ORDER BY b.created DESC,b.id`,now,actor.id)
  const members=exec("SELECT id,name FROM team_members WHERE active=1 AND role IN ('owner','editor') ORDER BY name,id")
  const result={boards,members,board:selected}
  if(action==='dispatchHistory'){
   const task=selected.tasks[no-1]
   if(!task)absent()
   result.history=exec(`SELECT no,version,state,owner,reason,at,cents,op,actor,recorded FROM dispatch_events
    WHERE board=? AND no=? ORDER BY version`,id,no).map(event=>({...projection(event),due:task.due}))
  }
  return result
 }
 return {perform,due}
}
