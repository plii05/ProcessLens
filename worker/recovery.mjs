// Only for a verified server archive, inside the *owner* transaction after
// re-checking the team, session, preview stamp and durable safety snapshot.
// Never restore credentials, member roles, invites, receipts or raw audit rows.
export function applyRecovery(exec,snapshot,log,fail){
 const invalid=()=>fail('CORRUPT',409)
 const one=(...args)=>exec(...args)[0]
 const room=one('SELECT id FROM team_space')
 if(!room||snapshot?.room!==room.id)fail('CONTEXT',409)
 if(!/^[0-9a-f]{64}$/.test(snapshot.sha256)||!snapshot.audit.length)invalid()
 const latest=one('SELECT MAX(seq) AS n FROM team_log').n
 if(snapshot.audit.length>latest)fail('CONFLICT',409)
 const mutations=['publish','restore','comment','review']
 const active=[]
 // Audit sequence numbers never repeat, including when two branches have
 // a study with identical revision numbers, timestamps and authors.
 const records=exec(`SELECT seq,at,actor,display_name AS name,role,action,subject,detail
  FROM team_log WHERE seq<=? ORDER BY seq`,snapshot.audit.length)
 if(records.length!==snapshot.audit.length)invalid()
 for(const row of records){
  const a=snapshot.audit[row.seq-1]
  if(!a||a.seq!==row.seq||a.at!==row.at||a.actor!==row.actor||a.name!==row.name||a.role!==row.role)invalid()
  if(mutations.includes(row.action)){
   if(a.subject!==row.subject||a.detail!==row.detail)invalid()
   if(a.action===row.action)active.push([a.seq])
   else if(a.action!=='inactive_'+row.action)invalid()
  }else if(a.action!==row.action)invalid()
 }
 if(active.length!==snapshot.revisions.length+snapshot.events.length)invalid()
 // Bound each INSERT to <= 90 SQLite parameters on both adapters.
 const insert=(table,cols,values)=>{
  const size=Math.floor(90/cols.length)
  const tuple='('+cols.map(()=>'?').join(',')+')'
  for(let i=0;i<values.length;i+=size){
   const page=values.slice(i,i+size)
   exec('INSERT INTO '+table+'('+cols.join(',')+') VALUES '+page.map(()=>tuple).join(','),...page.flat())
  }
 }
 exec('CREATE TABLE IF NOT EXISTS team_recovery_head(boundary INTEGER NOT NULL)')
 exec('CREATE TABLE IF NOT EXISTS team_recovery_active(seq INTEGER PRIMARY KEY REFERENCES team_log(seq))')
 exec('DELETE FROM team_recovery_head')
 exec('INSERT INTO team_recovery_head VALUES(?)',latest)
 exec('DELETE FROM team_recovery_active')
 insert('team_recovery_active',['seq'],active)
 // Records inserted after the boundary are visible automatically. Future
 // restores replace this projection rather than truncating the activity log.
 exec('DELETE FROM exp_events')
 exec('DELETE FROM exp_revisions')
 exec('DELETE FROM exp_studies')
 insert('exp_studies',['id','title','title_key','kind','head','updated'],snapshot.studies.map(s=>
  [s.id,s.title,s.title.normalize('NFC').toLowerCase(),s.kind,s.head,s.updated]))
 insert('exp_revisions',['eid','v','at','author','display_name','note','source_v','body'],snapshot.revisions.map(r=>
  [r.eid,r.v,r.at,r.author,r.name,r.note,r.source,JSON.stringify(r.payload)]))
 insert('exp_events',['seq','eid','v','at','author','display_name','note','type'],snapshot.events.map(e=>
  [e.seq,e.eid,e.v,e.at,e.author,e.name,e.note,e.type]))
 const check=one(`SELECT
   (SELECT COUNT(*) FROM exp_studies) AS studies,
   (SELECT COUNT(*) FROM exp_revisions) AS revisions,
   (SELECT COUNT(*) FROM exp_events) AS events,
   (SELECT COUNT(*) FROM team_recovery_active) AS actions,
   EXISTS(SELECT 1 FROM exp_studies s WHERE
     s.head<>(SELECT COUNT(*) FROM exp_revisions r WHERE r.eid=s.id)
     OR s.head<>(SELECT MAX(v) FROM exp_revisions r WHERE r.eid=s.id))
   OR EXISTS(SELECT 1 FROM exp_events e JOIN exp_revisions r ON e.eid=r.eid AND e.v=r.v
     WHERE e.type<>'comment' AND e.author=r.author)
   OR EXISTS(SELECT 1 FROM exp_revisions r JOIN exp_revisions src ON src.eid=r.eid AND src.v=r.source_v
     WHERE r.body<>src.body) AS broken`)
 if(check.broken||check.actions!==active.length||
   ['studies','revisions','events'].some(k=>check[k]!==snapshot.counts[k]))invalid()
 log('recover',snapshot.sha256.slice(0,12),String(snapshot.at))
}
