// Run inside the authenticated team's SQLite transaction. Read only named
// business columns. A backup is never a dump of the authentication tables.
export function teamBackup(exec,input,actor,team,fail,log,bytes=null){
 if(actor?.role!=='owner')fail('FORBIDDEN',403)
 const invalid=()=>fail('INVALID',400)
 const one=(...args)=>exec(...args)[0]
 const number=v=>Number.isSafeInteger(v)&&v>=0
 const now=Date.now(),room=team.id
 const counts=()=>one(`SELECT
   (SELECT COUNT(*) FROM exp_studies) AS studies,
   (SELECT COUNT(*) FROM exp_revisions) AS revisions,
   (SELECT COUNT(*) FROM exp_events) AS events,
   (SELECT COUNT(*) FROM team_log) AS audit`)
 if(input.action==='database'){
  // SQLite page geometry is available in the loopback Node adapter. Workers
  // pass their SqlStorage.databaseSize, which includes local indexes.
  if(!number(bytes)){
   try{bytes=one('PRAGMA page_size').page_size*one('PRAGMA page_count').page_count}catch{}
  }
  const broken=one(`SELECT
    EXISTS(SELECT 1 FROM exp_studies s WHERE
     s.head<>(SELECT COUNT(*) FROM exp_revisions r WHERE r.eid=s.id)
     OR s.head<>(SELECT MAX(v) FROM exp_revisions r WHERE r.eid=s.id))
    OR EXISTS(SELECT 1 FROM exp_revisions r LEFT JOIN exp_studies s ON r.eid=s.id
     LEFT JOIN exp_revisions src ON r.eid=src.eid AND r.source_v=src.v
     WHERE s.id IS NULL OR r.v<1 OR (r.source_v IS NOT NULL AND
       (src.v IS NULL OR src.v>=r.v OR r.body<>src.body)))
    OR EXISTS(SELECT 1 FROM exp_events e LEFT JOIN exp_revisions r ON e.eid=r.eid AND e.v=r.v
     WHERE r.eid IS NULL OR (e.type<>'comment' AND e.author=r.author)) AS broken`).broken
  const lastBackup=one("SELECT at FROM team_log WHERE action='backup' ORDER BY seq DESC LIMIT 1")?.at??null
  return {bytes:number(bytes)?bytes:null,counts:counts(),healthy:!broken,at:now,lastBackup}
 }
 if(input.action!=='backup')invalid()
 // At most 50 experiment headers fit in the first response. A watermark
 // freezes the append-only audit. Business writes always advance this same
 // log atomically, including comments which don't increment the version.
 // Never splice pages from either side of a business change.
 if(!Object.hasOwn(input,'part')){
  if(typeof input.record!=='boolean')invalid()
  if(input.record)log('backup')
  const sizes=counts()
  if(sizes.audit>100000)fail('SIZE',413)
  const mark=one('SELECT MAX(seq) AS n FROM team_log').n
  const studies=exec('SELECT id,title,kind,head,updated FROM exp_studies ORDER BY id')
  return {room,at:now,mark,counts:sizes,studies}
 }
 const {part,mark,offset}=input
 if(!number(mark)||mark<1||!number(offset)||offset>100000||Object.hasOwn(input,'record'))invalid()
 if(!one('SELECT 1 FROM team_log WHERE seq=?',mark)||
  one("SELECT 1 FROM team_log WHERE seq>? AND action IN ('publish','restore','comment','review','recover') LIMIT 1",mark)){
  fail('CONFLICT',409)
 }
 // Page sizes bound individual responses even with maximum-length notes
 // and 8 KiB experiment summaries. Dense, append-only event and activity
 // sequences support indexed seeks even near the end of a large export.
 let rows
 if(part==='revisions'){
  rows=exec(`SELECT eid,v,at,author,display_name AS name,note,source_v AS source,body
   FROM exp_revisions ORDER BY eid,v LIMIT 48 OFFSET ?`,offset)
   .map(({body,...r})=>({...r,payload:JSON.parse(body)}))
 }else if(part==='events'){
  rows=exec(`SELECT seq,eid,v,at,author,display_name AS name,note,type
   FROM exp_events WHERE seq>? ORDER BY seq LIMIT 240`,offset)
 }else if(part==='audit'){
  // Only the action, timestamp and historical author are needed for
  // account events. No invitation/member targets, role-change details,
  // credentials, session proofs, alerts or current membership lists.
  // The audit remains append-only across a recovery. Keep original action
  // IDs in exports while distinguishing writes outside the active history.
  const restored=one("SELECT 1 FROM sqlite_master WHERE type='table' AND name='team_recovery_head'")
  const action=restored?`CASE WHEN action IN ('publish','restore','comment','review')
    AND seq<=(SELECT boundary FROM team_recovery_head)
    AND seq NOT IN (SELECT seq FROM team_recovery_active)
    THEN 'inactive_'||action ELSE action END`:'action'
  rows=exec(`SELECT seq,at,actor,display_name AS name,role,${action} AS action,
    CASE WHEN action IN ('publish','restore','comment','review') THEN subject ELSE '' END AS subject,
    CASE WHEN action IN ('publish','restore','comment','review') THEN detail ELSE '' END AS detail
    FROM team_log WHERE seq>? AND seq<=? ORDER BY seq LIMIT 800`,offset,mark)
 }else invalid()
 return {room,mark,part,offset,rows}
}
