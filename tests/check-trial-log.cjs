// Exercise the same CSV reader, case records and trial code used by the browser.
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const source=['engine','industry-engine','trial-core','outcome-core','trial-log']
 .map(name=>fs.readFileSync(path.join(__dirname,'..','web',name+'.js'),'utf8')).join('\n;')
const {C,L,T}=vm.runInNewContext(source+'\n;({C:OutcomeCore,L:TrialLog,T:TrialCore})',{english:true})
const options={seed:23,baseline:.2,mde:.05,loss:100,fixed:5,action:'  Check dispatch time  '}
const policy={method:'raw',threshold:50,cap:4,minutes:10,wage:60,loss:200,success:20}
function fresh(id='B01',n=20){
 const q=Array.from({length:n},(_,i)=>{
  const raw=i%2?.2:.75
  const row={id:'ORDER-'+i,start:'2026-11-01T00:00:00',due:'2026-11-02T03:00:00'}
  return {row,raw,risk:raw,status:i%2?'routine':i<8?'review':'overflow'}
 })
 return C.create(id,'boston311',policy,q)
}
function enroll(id){
 const batch=fresh(id)
 L.lock(batch,options)
 return batch
}
const header='trial_id,id,arm,outcome,received,cost,damage'
const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"'
const encode=rows=>'\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n')
const data=rows=>encode([header.split(','),...rows])
const line=(b,i,...values)=>[b.trial.id,b.rows[i].id,b.rows[i].arm,...values]
const preview=(b,...rows)=>L.preview(b,data(rows))
const importRows=(b,...rows)=>L.apply(b,preview(b,...rows))
const check=(actual,expected)=>assert.deepEqual(structuredClone(actual),expected)
function rejected(batch,fn){
 const before=JSON.stringify(batch)
 assert.throws(fn)
 assert.equal(JSON.stringify(batch),before,'An unsuccessful operation cannot change any row')
}

// Enrollment requires a new batch. Planning is a preview only.
{
 assert.ok(!L.pristine(null))
 for(const b of [fresh('ONE',1),{...fresh(),demo:true},enroll()]){
  assert.ok(!L.pristine(b))
  rejected(b,()=>L.lock(b,options))
 }
 const assigned=fresh()
 C.transition(assigned,'ORDER-0','active','Dispatch')
 assert.ok(!L.pristine(assigned))
 rejected(assigned,()=>L.lock(assigned,options))
 const labeled=fresh()
 C.single(labeled,'ORDER-1','ontime')
 rejected(labeled,()=>L.lock(labeled,options))
 const b=fresh(),before=JSON.stringify(b)
 const planned=L.plan(b,options)
 assert.equal(JSON.stringify(b),before)
 assert.equal(planned.planned,T.design(.2,.05).total)
 assert.equal(planned.action,'Check dispatch time')
 for(const bad of [{action:' '},{action:42},{action:'x'.repeat(101)},{baseline:1},{mde:.2},{mde:0},
  {seed:0},{seed:4294967296},{seed:2.5},{seed:'23'},{loss:-1},{loss:Infinity},{fixed:1e9+1},{fixed:NaN}]){
  rejected(b,()=>L.lock(b,{...options,...bad}))
 }
 const original=b.rows.map(r=>[r.id,r.raw,r.risk,r.status,r.task?.state])
 assert.ok(L.pristine(b))
 L.lock(b,options)
 assert.ok(!L.pristine(b))
 assert.ok(T.verify(b.rows,planned.seed))
 assert.equal(b.rows.filter(r=>r.arm==='B').length,10)
 assert.ok(b.rows.every(r=>r.received===null&&r.cost===null&&r.damage===null&&!r.trialHistory.length))
 assert.deepEqual(b.rows.map(r=>[r.id,r.raw,r.risk,r.status,r.task?.state]),original)
 assert.ok(Number.isFinite(Date.parse(b.trial.created)))
 rejected(b,()=>L.lock(b,{...options,seed:24}))
 const template=L.template(b)
 assert.equal(template[0].join(','),header)
 assert.equal(template.length,b.rows.length+1)
 check(template[1],line(b,0,'','','',''))
 const empty=L.preview(b,encode(template))
 assert.equal(empty.skipped,b.rows.length)
 assert.equal(L.apply(b,empty),0)
 rejected(b,()=>L.apply(b,empty))
}

// Atomically reject one invalid row after a valid one, including masquerading
// amounts, bad group labels, duplicate keys and malformed CSV.
{
 const b=enroll(),a=line(b,0,'late',1,0,12),valid=line(b,1,'ontime',0,7,0)
 const opposite=valid[2]==='A'?'B':'A'
 const cases=[
  [0,'T-OTHER'],[1,'__proto__'],[1,'ORDER-999'],[2,opposite],[2,'=A1'],[3,'?'],[3,'<img>'],[4,'true'],
  [4,'1.0'],[4,'-1'],[4,'2'],[5,'=SUM(1,2)'],[5,'-1'],[5,'+7'],[5,'1e8'],[5,'0.001'],[5,'0x10'],
  [5,'NaN'],[5,'Infinity'],[5,'123\x00'],[5,'1000000000.01'],[5,'\ufffd'],[6,1],[6,'-10'],[6,'2.333']
 ]
 for(const [index,value] of cases){
  const invalid=[...valid]
  invalid[index]=value
  rejected(b,()=>preview(b,a,invalid))
 }
 rejected(b,()=>preview(b,a,line(b,1,'',1,0,15)))
 rejected(b,()=>preview(b,a,a))
 rejected(b,()=>L.preview(b,'x'.repeat(2000001)))
 rejected(b,()=>L.preview(b,data(Array(5001).fill(a))))
 for(const text of [header,header+'\n"invalid',header+'\n1,2',data([a]).replace('"damage"','"cost"')])
  rejected(b,()=>L.preview(b,text))
 rejected(b,()=>L.preview({...b,demo:true},data([a])))
 const prior=JSON.stringify(b)
 const p=preview(b,a,valid,line(b,3,'','','',''))
 assert.equal(JSON.stringify(b),prior)
 assert.equal(p.corrections,0)
 assert.equal(p.skipped,1)
 assert.equal(p.changes.length,2)
 assert.ok(Object.isFrozen(p.changes[0].next))
 assert.equal(L.apply(b,p),2)
 assert.equal(b.rows[0].outcomeHistory.at(-1).source,'trial-csv')
 assert.equal(b.rows[1].damage,0)
 assert.equal(b.rows[2].outcome,null)
 const r=T.evaluate(b.rows,b.trial)
 assert.equal(r.delta,null)
 assert.equal(r.economics.observed,null)
 assert.equal(r.economics.totalNet,null)
 assert.ok(r.flags.includes('missing'))
 const repeated=L.preview(b,encode(L.template(b)))
 assert.equal(repeated.skipped,b.rows.length)
 assert.equal(L.apply(b,repeated),0)
}

// Blank cells preserve prior values. A change in outcome clears any prior
// damage unless explicitly replaced, including corrections in Risk reviews.
{
 const b=enroll(),row=b.rows[0]
 importRows(b,line(b,0,'late',1,2.75,46))
 const p=preview(b,line(b,0,'','',3.25,55))
 assert.equal(p.corrections,1)
 check(p.changes[0].diff,['cost','damage'])
 L.apply(b,p)
 assert.equal(row.received,1)
 assert.equal(row.outcome,'late')
 assert.equal(row.cost,3.25)
 assert.equal(row.damage,55)
 const logs=L.audit(b)
 assert.equal(logs[0].join(','),'trial_id,timestamp,id,arm,field,from,to')
 check(logs.filter(x=>x[4]!=='outcome').slice(-2).map(x=>x.slice(4)),[['cost',2.75,3.25],['damage',46,55]])
 assert.equal(C.single(b,row.id,'late'),0)
 assert.equal(row.damage,55)
 assert.equal(C.single(b,row.id,'ontime'),1)
 assert.equal(row.damage,null)
 assert.equal(row.trialHistory.at(-1).from,55)
 assert.equal(row.trialHistory.at(-1).to,null)
 assert.equal(row.trialHistory.at(-1).at,row.outcomeHistory.at(-1).at)
 assert.equal(row.outcomeHistory.at(-1).source,'manual')
 importRows(b,line(b,0,'','','',0))
 const entry=C.preview(b,'batch_id,id,outcome\n'+b.id+','+row.id+',late')
 assert.equal(C.apply(b,entry),1)
 assert.equal(row.damage,null)
 assert.equal(row.trialHistory.at(-1).from,0)
 assert.equal(row.outcomeHistory.at(-1).source,'csv')
 importRows(b,line(b,0,'','','',12))
 importRows(b,line(b,0,'ontime','','',''))
 assert.equal(row.damage,null)
 assert.equal(row.cost,3.25)
 importRows(b,line(b,0,'late','',0,20))
 importRows(b,line(b,0,'ontime',0,'',0))
 check(L.template(b)[1],line(b,0,'ontime',0,0,0))
 const audit=L.audit(b).slice(1)
 assert.equal(audit.length,row.trialHistory.length+row.outcomeHistory.length)
 assert.ok(audit.every(([trial,time,id,arm],i)=>trial===b.trial.id&&id===row.id&&arm===row.arm&&
  (!i||time>=audit[i-1][1])))
}

// Immutable preview bound to one batch instance and its consented allocation.
{
 const b=enroll()
 const prepare=()=>preview(b,line(b,0,'late',1,2,44),line(b,2,'ontime',0,0,0))
 for(const [key,change] of [['id','NEW'],['raw',0.5],['cost',3],['received',1]]){
  const before=b.rows[2][key],plan=prepare()
  b.rows[2][key]=change
  rejected(b,()=>L.apply(b,plan))
  b.rows[2][key]=before
 }
 const first=prepare()
 for(const other of [enroll('B02'),structuredClone(b)])rejected(other,()=>L.apply(other,first))
 rejected(b,()=>L.apply(b,structuredClone(first)))
 const arm=b.rows[2].arm
 b.rows[2].arm=arm==='A'?'B':'A'
 rejected(b,()=>L.apply(b,first))
 b.rows[2].arm=arm
 const altered=prepare()
 b.trial={...b.trial}
 rejected(b,()=>L.apply(b,altered))
 const afterEdit=prepare()
 C.single(b,b.rows[2].id,'late')
 rejected(b,()=>L.apply(b,afterEdit))
 const afterRevert=prepare()
 C.single(b,b.rows[2].id,'ontime')
 C.single(b,b.rows[2].id,'late')
 rejected(b,()=>L.apply(b,afterRevert))
 const afterCost=prepare()
 importRows(b,line(b,2,'','',1.23,''))
 rejected(b,()=>L.apply(b,afterCost))
 const duplicate=prepare()
 assert.equal(L.apply(b,duplicate),2)
 rejected(b,()=>L.apply(b,duplicate))
}

// Logged damage and scenario loss use different calculations, both based on
// randomized assignment. Nonadherence is a warning and never changes the arms.
{
 const b=enroll()
 let a=0,c=0
 const filled=b.rows.map((r,i)=>{
  const treatment=r.arm==='B',k=treatment?++c:++a
  return line(b,i,k<=(treatment?1:2)?'late':'ontime',treatment&&k>1?1:0,treatment?4:2,'')
 })
 importRows(b,...filled.reverse())
 const estimated=T.evaluate(b.rows,b.trial)
 assert.equal(estimated.delta,.1)
 assert.equal(estimated.economics.totalNet,155)
 assert.equal(estimated.economics.observed,null)
 assert.ok(estimated.flags.includes('damage')&&estimated.flags.includes('crossover'))
 importRows(b,...b.rows.map((r,i)=>line(b,i,'','','',r.outcome==='late'?40:0)))
 const actual=T.evaluate(b.rows,b.trial)
 assert.equal(actual.economics.totalNet,155)
 assert.equal(actual.economics.observed.totalNet,35)
 assert.equal(actual.economics.observed.avoidedLoss,4)
 assert.ok(!actual.flags.includes('damage'))
 assert.ok(actual.flags.includes('underpowered')&&!actual.ready)
 const r=b.rows[0]
 C.single(b,r.id,r.outcome==='late'?'ontime':'late')
 assert.equal(T.evaluate(b.rows,b.trial).economics.observed,null)
}
console.log('PASS · trial enrollment, atomic updates, stale previews, correction audit and logged vs assumed losses')
