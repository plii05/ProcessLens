// Called inside the room transaction after session, role and team checks.
// The append-only projection assigns its own dense sequence. Neither private
// audit records nor gaps caused by sign-ins/invitations reach the inbox.
export function teamInbox(exec,input,actor,fail){
 const one=(...args)=>exec(...args)[0]
 const {action}=input,member=actor.id
 const valid=n=>Number.isSafeInteger(n)&&n>0
 const isPage=['inbox','read','readAll'].includes(action)
 const before=isPage?input.before??null:null
 if(before!==null&&!valid(before))fail('INVALID',400)
 const initial=!one("SELECT 1 FROM sqlite_master WHERE type='table' AND name='team_mail'")
 if(initial){
  exec('CREATE TABLE team_mail(seq INTEGER PRIMARY KEY,source INTEGER NOT NULL UNIQUE REFERENCES team_log(seq),sender TEXT NOT NULL)')
  exec('CREATE INDEX team_mail_sender ON team_mail(sender,seq)')
  exec("CREATE INDEX team_join_position ON team_log(actor,seq) WHERE action IN ('create','join')")
  exec('CREATE TABLE team_mail_watermarks(member TEXT PRIMARY KEY REFERENCES team_members(id),through_seq INTEGER NOT NULL)')
  exec(`CREATE TABLE team_mail_reads(member TEXT NOT NULL REFERENCES team_members(id),
   seq INTEGER NOT NULL REFERENCES team_mail(seq),PRIMARY KEY(member,seq))`)
 }
 // Backfill pre-upgrade rooms and append new notifications in the same
 // transaction as their source events. No per-recipient writes on publish.
 if(initial||['publish','restore','review','comment','login'].includes(action)){
  exec(`INSERT INTO team_mail(source,sender) SELECT seq,actor FROM team_log
   WHERE seq>COALESCE((SELECT MAX(source) FROM team_mail),0)
   AND action IN ('publish','restore','review','comment') ORDER BY seq`)
 }
 // After a rewind keep immutable mail IDs and receipts, including those
 // hidden on another branch. Only the visible projection is selectable.
 const reset=one("SELECT 1 FROM sqlite_master WHERE type='table' AND name='team_recovery_head'")
 const visible=reset?`(m.source>(SELECT boundary FROM team_recovery_head)
   OR m.source IN (SELECT seq FROM team_recovery_active))`:'1'
 // Audit order, not wall-clock time, disambiguates multiple writes in one ms.
 const start=one("SELECT seq FROM team_log WHERE actor=? AND action IN ('create','join') ORDER BY seq LIMIT 1",member)
 if(!start)fail('UNAVAILABLE',503)
 const joined=one('SELECT seq FROM team_mail WHERE source<? ORDER BY source DESC LIMIT 1',start.seq)?.seq??0
 const seen=one('SELECT through_seq FROM team_mail_watermarks WHERE member=?',member)?.through_seq??0
 let cutoff=Math.max(joined,seen)
 if(action==='read'||action==='readAll'){
  const seq=action==='read'?input.seq:input.through
  if(!valid(seq))fail('INVALID',400)
  if(seq<=joined||!one(`SELECT 1 FROM team_mail m WHERE m.seq=? AND m.sender<>? AND ${visible}`,seq,member))fail('NOT_FOUND',404)
  if(seq>cutoff){
   if(action==='read'){
    exec('INSERT OR IGNORE INTO team_mail_reads(member,seq) VALUES(?,?)',member,seq)
   }else if(reset){
    // Do not let a newer watermark on this branch silently mark messages
    // on a hidden branch as read. Reinstating it must retain its receipts.
    exec(`INSERT OR IGNORE INTO team_mail_reads(member,seq)
     SELECT ?,m.seq FROM team_mail m WHERE m.seq>? AND m.seq<=? AND m.sender<>? AND ${visible}`,
     member,cutoff,seq,member)
   }else{
    // Use only the cutoff the client saw. Newer arrivals stay unread, and
    // replaying an older request cannot regress the high-water mark.
    cutoff=seq
    exec(`INSERT INTO team_mail_watermarks(member,through_seq) VALUES(?,?)
     ON CONFLICT(member) DO UPDATE SET through_seq=excluded.through_seq`,member,cutoff)
    exec('DELETE FROM team_mail_reads WHERE member=? AND seq<=?',member,cutoff)
   }
  }
 }
 const last=one('SELECT COALESCE(MAX(seq),0) AS n FROM team_mail').n
 // Dense immutable ids allow a count without joining all historical events
 // for every status request. Sparse acknowledgements are private per member.
 const unread=reset?one(`SELECT COUNT(*) AS n FROM team_mail m
   WHERE m.seq>? AND m.sender<>? AND ${visible} AND NOT EXISTS (
    SELECT 1 FROM team_mail_reads r WHERE r.member=? AND r.seq=m.seq)`,cutoff,member,member).n:last-cutoff-
  one('SELECT COUNT(*) AS n FROM team_mail WHERE sender=? AND seq>?',member,cutoff).n-
  one('SELECT COUNT(*) AS n FROM team_mail_reads WHERE member=? AND seq>?',member,cutoff).n
 if(!isPage)return {unread}
 const size=20
 const rows=exec(`SELECT m.seq,l.at,l.display_name AS author,l.action,l.detail,s.id,s.title,s.head,
    e.type AS decision,r.seq AS marked
   FROM team_mail m JOIN team_log l ON l.seq=m.source JOIN exp_studies s ON s.id=l.subject
   LEFT JOIN exp_events e ON e.eid=s.id AND e.v=s.head AND e.type<>'comment'
   LEFT JOIN team_mail_reads r ON r.member=? AND r.seq=m.seq
   WHERE m.seq>? AND m.seq<? AND m.sender<>? AND ${visible} ORDER BY m.seq DESC LIMIT ?`,
   member,joined,before??Number.MAX_SAFE_INTEGER,member,size+1)
 const items=rows.slice(0,size).map(row=>{
  // Only the version number and allowlisted outcome are projected from
  // audit detail. Never include the raw detail or any discussion text.
  const [version,result]=row.detail.split(' ')
  const v=Number(version.slice(1))
  const type=row.action==='review'?(result==='approved'?'approved':'changes'):row.action
  const pending=['owner','reviewer'].includes(actor.role)&&['publish','restore'].includes(type)&&
   row.head===v&&!row.decision
  return {seq:row.seq,id:row.id,v,type,at:row.at,by:row.author,title:row.title,
   read:row.seq<=cutoff||row.marked!==null,pending}
 })
 return {unread,inbox:{items,before,next:rows.length>size?items.at(-1).seq:null,through:before===null?items[0]?.seq??null:null}}
}
