// One database per team. The caller verifies the session and wraps each
// perform() plus the audit insert in the same synchronous storage transaction.
// Revisions and discussions are append-only. The review decision is an event
// on one exact revision and is never inherited by a later revision.
export function versionStore(exec,validate,fail,log){
 exec(`CREATE TABLE IF NOT EXISTS exp_studies (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, title_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('field','trial','targeting')),
  head INTEGER NOT NULL CHECK(head BETWEEN 1 AND 30), updated INTEGER NOT NULL
 )`)
 exec(`CREATE TABLE IF NOT EXISTS exp_revisions (
  eid TEXT NOT NULL REFERENCES exp_studies(id), v INTEGER NOT NULL, at INTEGER NOT NULL,
  author TEXT NOT NULL, display_name TEXT NOT NULL, note TEXT NOT NULL,
  source_v INTEGER, body TEXT NOT NULL, PRIMARY KEY(eid,v),
  FOREIGN KEY(eid,source_v) REFERENCES exp_revisions(eid,v),
  CHECK(source_v IS NULL OR source_v<v)
 )`)
 exec(`CREATE TABLE IF NOT EXISTS exp_events (
  seq INTEGER PRIMARY KEY, eid TEXT NOT NULL, v INTEGER NOT NULL, at INTEGER NOT NULL,
  author TEXT NOT NULL, display_name TEXT NOT NULL, note TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('comment','approved','changes')),
  FOREIGN KEY(eid,v) REFERENCES exp_revisions(eid,v)
 )`)
 exec("CREATE UNIQUE INDEX IF NOT EXISTS exp_one_review ON exp_events(eid,v) WHERE type <> 'comment'")
 exec('CREATE INDEX IF NOT EXISTS exp_discussion ON exp_events(eid,seq)')
 const invalid=()=>fail('INVALID',400)
 const quota=()=>fail('QUOTA',429)
 const one=(sql,...args)=>exec(sql,...args)[0]
 const plain=(s,max,required=true)=>{
  if(typeof s!=='string'||s.length>2*max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s))invalid()
  const text=s.trim()
  if((required&&!text)||[...text].length>max)return invalid()
  return text
 }
 const titleOf=s=>{
  const title=plain(s,80)
  if(/[\t\n\r\u2028\u2029]/.test(title))invalid()
  return title
 }
 const summary=`SELECT s.id,s.title,s.kind,s.head,COALESCE(e.type,'pending') AS stage,
  s.updated,r.display_name AS "by" FROM exp_studies s
  JOIN exp_revisions r ON r.eid=s.id AND r.v=s.head
  LEFT JOIN exp_events e ON e.eid=r.eid AND e.v=r.v AND e.type <> 'comment'`
 function overview(){
  return exec(summary+' ORDER BY s.updated DESC,s.id')
 }
 function current(id){
  if(typeof id!=='string'||!id||id.length>64||id.includes('\0'))invalid()
  return one(summary+' WHERE s.id=?',id)||fail('NOT_FOUND',404)
 }
 function detail(header){
  const versions=exec(`SELECT r.v,r.at,r.display_name AS "by",r.author,r.note,
   r.source_v AS "from",r.body,COALESCE(e.type,'pending') AS stage
   FROM exp_revisions r LEFT JOIN exp_events e ON e.eid=r.eid AND e.v=r.v AND e.type <> 'comment'
   WHERE r.eid=? ORDER BY r.v DESC`,header.id)
   .map(({body,...r})=>({...r,payload:JSON.parse(body)}))
  const comments=exec(`SELECT v,at,display_name AS "by",author,note,type FROM exp_events
   WHERE eid=? ORDER BY seq DESC`,header.id)
  return {...header,versions,comments}
 }
 function perform(input,actor,now){
  const role=actor?.role
  if(!['owner','editor','reviewer','viewer'].includes(role)||
     typeof actor.id!=='string'||!actor.id||typeof actor.name!=='string'||!actor.name)fail('FORBIDDEN',403)
  if(!input||typeof input!=='object'||Array.isArray(input)||!Number.isSafeInteger(now))invalid()
  const {action,base}=input
  if(action==='detail')return detail(current(input.id))
  if(!['publish','restore','comment','review'].includes(action))invalid()
  const versioned=action==='publish'||action==='restore'
  if(role==='viewer'||(versioned&&role==='reviewer')||(action==='review'&&role==='editor'))fail('FORBIDDEN',403)
  const create=action==='publish'&&!Object.hasOwn(input,'id')
  if(!Number.isSafeInteger(base)||base<0||(create&&base!==0))invalid()
  const header=create?null:current(input.id)
  if(!create&&base!==header.head)fail('CONFLICT',409)
  const id=create?crypto.randomUUID():header.id
  const note=plain(input.note===undefined?'':input.note,500,!versioned)
  let audit
  if(versioned){
   const v=base+1
   if(v>30)quota()
   let body,source=null
   if(action==='restore'){
    source=input.from
    if(!Number.isSafeInteger(source)||source<1||source>=base)invalid()
    const old=one('SELECT body FROM exp_revisions WHERE eid=? AND v=?',id,source)
    if(!old)fail('NOT_FOUND',404)
    body=old.body
   }else{
    const title=create||Object.hasOwn(input,'title')?titleOf(input.title):header.title
    if(!create&&title!==header.title)invalid()
    const payload=validate(input.payload)
    if(!['field','targeting','trial'].includes(payload?.kind)||(!create&&payload.kind!==header.kind))invalid()
    body=JSON.stringify(payload)
    if(new TextEncoder().encode(body).length>8192)invalid()
    if(create){
     const key=title.normalize('NFC').toLowerCase()
     if(one('SELECT id FROM exp_studies WHERE title_key=?',key))fail('DUPLICATE',409)
     if(one('SELECT COUNT(*) AS n FROM exp_studies').n>=50)quota()
     exec('INSERT INTO exp_studies (id,title,title_key,kind,head,updated) VALUES (?,?,?,?,?,?)',
      id,title,key,payload.kind,v,now)
    }
   }
   exec(`INSERT INTO exp_revisions (eid,v,at,author,display_name,note,source_v,body)
    VALUES (?,?,?,?,?,?,?,?)`,id,v,now,actor.id,actor.name,note,source,body)
   if(!create)exec('UPDATE exp_studies SET head=?,updated=? WHERE id=?',v,now,id)
   audit='v'+v+(source===null?'':' from v'+source)
  }else{
   let type='comment'
   if(action==='review'){
    type=input.stage
    if(!['approved','changes'].includes(type))invalid()
    if(header.stage!=='pending')fail('REVIEWED',409)
    const revision=one('SELECT author FROM exp_revisions WHERE eid=? AND v=?',id,base)
    if(revision.author===actor.id)fail('SELF_REVIEW',403)
   }else if(one("SELECT COUNT(*) AS n FROM exp_events WHERE eid=? AND type='comment'",id).n>=200)quota()
   exec(`INSERT INTO exp_events (eid,v,at,author,display_name,note,type)
    VALUES (?,?,?,?,?,?,?)`,id,base,now,actor.id,actor.name,note,type)
   exec('UPDATE exp_studies SET updated=? WHERE id=?',now,id)
   audit='v'+base+(action==='review'?' '+type:'')
  }
  log(action,id,audit)
  return detail(current(id))
 }
 return {overview,perform}
}
