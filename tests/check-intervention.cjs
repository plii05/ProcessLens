// Exercise the same review source, seeded split and execution ledger as the UI.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const source=['engine','industry-engine','trial-core','outcome-core','trial-log','intervention']
 .map(s=>fs.readFileSync('web/'+s+'.js','utf8')).join('\n;')
const {C,I,L,T}=vm.runInNewContext(source+'\n;({C:OutcomeCore,I:Intervention,L:TrialLog,T:TrialCore})',{english:true})
const enrollment={seed:2,baseline:.30,mde:.08,loss:200,fixed:500,action:'Proactive contact before deadline'}
const settings={seed:2,cap:500,minutes:6,hours:50,owner:'Shift A',actualFixed:null}
const policy={method:'raw',threshold:25,cap:50,minutes:10,wage:60,loss:200,success:20}
const now=Date.parse('2026-12-24T10:20:00Z')
function create(n=20,perDay=n){
 const q=Array.from({length:n},(_,i)=>{
  const day='2026-12-'+(24+Math.floor(i/perDay))
  return {row:{id:'ORDER-'+i,start:day+'T08:00:00',due:day+'T18:30:00'},
   raw:.30,risk:.30,status:i%perDay<policy.cap?'review':'overflow'}
 })
 return C.create('PL-OPS','boston311',policy,q,new Date(now-3600000).toISOString())
}
const enroll=(b=create())=>{L.lock(b,enrollment);I.init(b,settings,now);return b}
const first=(b,arm)=>b.rows.find(r=>r.arm===arm)
const reject=(b,fn)=>{
 const before=JSON.stringify(b)
 assert.throws(fn)
 assert.equal(JSON.stringify(b),before,'rejected edit must not mutate any record')
}
const edit=(b,r,op,p={})=>I.edit(b,r.id,{op,version:r.executionVersion,...p},now)
const line=(b,r,...fields)=>[L.template(b)[0].join(','),[b.trial.id,r.id,r.arm,...fields].join(',')].join('\n')

// Original acceptance case. Neither background review nor previous assignments
// consume any additional-action slots, and no regular task is repurposed.
{
 const b=create(1000),original=structuredClone(b.rows.map(r=>r.task))
 const before=JSON.stringify(b)
 const p=I.plan(b,settings)
 assert.equal(JSON.stringify(b),before)
 assert.equal(p.required,500);assert.equal(p.projected,500)
 assert.equal(p.available,500);assert.ok(p.ok)
 assert.equal(I.plan(b,{...settings,cap:499}).shortage,1)
 assert.equal(I.plan(b,{...settings,hours:49.9}).shortage,1)
 for(const bad of [{cap:1.5},{minutes:0},{hours:Infinity},{actualFixed:-1},{actualFixed:1.001}])
  reject(b,()=>I.plan(b,{...settings,...bad}))
 L.lock(b,enrollment)
 reject(b,()=>I.init(b,{...settings,cap:499}))
 reject(b,()=>I.init(b,{...settings,owner:'  '}))
 I.init(b,settings,now)
 const B=b.rows.filter(r=>r.intervention)
 assert.equal(B.length,500)
 assert.equal(b.rows.filter(r=>r.task).length,50)
 assert.ok(b.rows.every(r=>Boolean(r.intervention)===(r.arm==='B')))
 assert.ok(B.every((r,i)=>r.intervention.no===i+1&&r.intervention.state==='pending'&&
  r.intervention.due===Date.parse('2026-12-24T18:30:00Z')&&r.intervention.owner===''&&r.received===null))
 assert.deepEqual(structuredClone(b.rows.map(r=>r.task)),original)
 const locked=JSON.stringify(b)
 I.init(b,{...settings,owner:'different'})
 assert.equal(JSON.stringify(b),locked)
 const overlap=B.find(r=>r.task)
 C.transition(b,overlap.id,'done','Review team','Standard review')
 assert.equal(overlap.intervention.state,'pending')
 edit(b,overlap,'done',{owner:'Shift B',at:now,cost:4})
 assert.equal(overlap.task.owner,'Review team')
 assert.equal(overlap.outcome,null)
 assert.equal(T.evaluate(b.rows,b.trial).economics.totalNet,null)
}

// A 5/5 daily capacity estimate alone misses the 6/4 split under seed 2.
{
 const b=create(20,10),o={...settings,cap:5}
 const p=I.plan(b,o)
 assert.equal(p.days[0].projected,6)
 assert.equal(p.days[1].projected,4)
 assert.equal(p.shortage,1)
 assert.ok(!p.ok&&I.plan(b,{...o,cap:6}).ok)
 L.lock(b,enrollment)
 reject(b,()=>I.init(b,o))
 I.init(b,settings)
 assert.ok(T.verify(b.rows,b.trial.seed))
}

// Follow a failed attempt, a correction, reassignment and an A crossover.
// Exposure must remain separate from assignment, result and routine review.
{
 const b=enroll(),a=first(b,'A'),r=first(b,'B'),t=r.intervention
 const expected=b.rows.map(r=>r.arm)
 edit(b,r,'claim',{owner:'Alex'})
 reject(b,()=>edit(b,r,'claim',{owner:'Sam',version:0}))
 reject(b,()=>edit(b,r,'claim',{owner:'Sam'}))
 reject(b,()=>edit(b,r,'done',{owner:'Sam',cost:2}))
 edit(b,r,'transfer',{owner:'Sam'})
 for(const patch of [{cost:null},{cost:1.001},{cost:1e9+.01},{cost:-1},{at:now+1},{at:NaN}])
  reject(b,()=>edit(b,r,'done',{cost:0,...patch}))
 reject(b,()=>edit(b,r,'failed',{cost:0}))
 edit(b,r,'failed',{cost:2.75,reason:'unreachable',at:now-5})
 assert.equal(r.received,0);assert.equal(r.cost,2.75)
 assert.equal(r.outcome,null)
 reject(b,()=>edit(b,r,'done',{cost:5}))
 reject(b,()=>edit(b,r,'reopen'))
 edit(b,r,'reopen',{reason:'correction'})
 assert.equal(t.owner,'Sam')
 assert.equal(r.cost,null);assert.equal(r.received,null)
 edit(b,r,'done',{cost:4.5,at:now-4})
 assert.equal(r.cost,4.5);assert.equal(t.at,now-4)
 assert.equal(t.history[2].cost,2.75)
 assert.equal(t.history[2].reason,'unreachable')
 assert.equal(t.history[1].previousOwner,'Alex')
 reject(b,()=>edit(b,a,'claim',{owner:'Ops'}))
 reject(b,()=>edit(b,r,'receipt',{received:1,cost:0}))
 edit(b,a,'receipt',{received:1,cost:3,at:now-2})
 assert.equal(a.receiptAt,now-2)
 assert.equal(a.intervention,undefined)
 reject(b,()=>edit(b,r,'outcome',{outcome:'ontime',damage:1}))
 reject(b,()=>edit(b,r,'outcome',{outcome:'late',damage:9,visibleAt:now+1000}))
 edit(b,r,'outcome',{outcome:'late',damage:90,visibleAt:now-1})
 assert.equal(r.visibleAt,now-1)
 assert.equal(r.damage,90)
 edit(b,r,'outcome',{outcome:'ontime',damage:0,visibleAt:now})
 assert.equal(r.visibleAt,now)
 assert.equal(r.outcomeHistory.at(-1).from,'late')
 assert.equal(r.trialHistory.at(-1).from,90)
 const k=b.rows.find(x=>x.arm==='B'&&x!==r)
 edit(b,k,'skipped',{owner:'Alex',reason:'capacity',cost:0})
 assert.equal(k.received,0);assert.equal(k.cost,0)
 assert.deepEqual(b.rows.map(r=>r.arm),expected)
 const m=T.evaluate(b.rows,b.trial)
 assert.ok(m.flags.includes('crossover')&&m.flags.includes('missing'))
 assert.equal(m.a.received,1)
 assert.equal(m.b.received,1)
 assert.equal(m.b.receivedN,2)
 assert.equal(m.economics.observed,null)
 assert.ok(I.setFixed(b,0,'waived',now))
 assert.ok(!I.setFixed(b,0))
 assert.ok(I.setFixed(b,12.34,'invoice',now))
 assert.equal(b.trial.fixed,500)
 reject(b,()=>I.setFixed(b,-2))
 const audit=I.audit(b)
 assert.ok(audit.every(row=>row.length===audit[0].length&&row.every(cell=>cell!=null)))
 assert.ok(audit.some(row=>row[2]===r.id&&row[5]==='failed'&&row.includes(2.75)))
 assert.ok(audit.some(row=>row[5]==='fixed'&&row.at(-1)===12.34))
 assert.deepEqual(I.audit(structuredClone(b)),audit)
}

// A fresh cloud task supersedes earlier versions only once. Exposure edits
// cannot run locally once a server projection has been attached.
{
 const b=enroll(),r=first(b,'B')
 const {no,due}=r.intervention
 const base={no,due,owner:null,state:'pending',at:null,cost:null,reason:'',version:0}
 const active={...base,state:'active',owner:'Team 1',version:1}
 const done={...active,state:'done',at:now-5,cost:7.99,version:2}
 reject(b,()=>I.sync(r,{...base,no:no+1}))
 reject(b,()=>I.sync(r,{...base,due:due+1}))
 assert.ok(I.sync(r,base,now))
 reject(b,()=>edit(b,r,'claim',{owner:'Local'}))
 assert.ok(I.sync(r,active,now))
 assert.ok(I.sync(r,done,now))
 const saved=JSON.stringify(b)
 assert.ok(!I.sync(r,active,now))
 assert.ok(!I.sync(r,done,now))
 assert.equal(JSON.stringify(b),saved)
 edit(b,r,'outcome',{outcome:'late',damage:200})
 assert.equal(r.intervention.version,2)
 assert.ok(I.sync(r,{...active,reason:'correction',version:3},now))
 assert.equal(r.received,null);assert.equal(r.cost,null)
 assert.equal(r.damage,200)
 assert.equal(r.intervention.history[2].cost,7.99)
 assert.ok(I.sync(r,{...done,version:4,state:'skipped',reason:'declined',cost:0},now))
 assert.equal(r.received,0)
}

// Legacy trials are opt-in. No completion time or failure reason can be
// inferred from an imported receipt. Subsequent edits invalidate old previews.
{
 const b=create()
 L.lock(b,enrollment)
 const r=first(b,'B'),s=b.rows.find(v=>v!==r&&v.arm==='B')
 L.apply(b,L.preview(b,line(b,r,'late',1,9,45)))
 L.apply(b,L.preview(b,line(b,s,'',0,0,'')))
 const legacy=JSON.stringify(L.template(b))
 I.init(b,settings,now)
 assert.equal(JSON.stringify(L.template(b)),legacy)
 assert.equal(r.intervention.state,'done')
 assert.equal(s.intervention.state,'skipped')
 assert.equal(s.intervention.reason,'unreported')
 assert.equal(r.intervention.at,null);assert.equal(r.visibleAt,null)
 assert.equal(r.intervention.history[0].source,'legacy')
 const pending=b.rows.find(v=>v.arm==='B'&&v.received===null)
 const prior=L.preview(b,line(b,pending,'',1,8,''))
 edit(b,pending,'claim',{owner:'Manual'})
 reject(b,()=>L.apply(b,prior))
 L.apply(b,L.preview(b,line(b,pending,'late',1,8,70)))
 assert.equal(pending.intervention.state,'done')
 assert.equal(pending.intervention.at,null)
 edit(b,pending,'outcome',{outcome:'late',damage:99,visibleAt:now})
 C.single(b,pending.id,'ontime')
 assert.equal(pending.damage,null);assert.equal(pending.visibleAt,null)
 assert.equal(pending.intervention.history.at(-1).source,'review')
 L.apply(b,L.preview(b,line(b,pending,'',0,0,0)))
 assert.equal(pending.intervention.state,'skipped')
 assert.equal(pending.intervention.reason,'unreported')
 assert.ok(T.verify(b.rows,b.trial.seed))
}
console.log('PASS · capacity by day, 50 reviews plus 500 B tasks, exposure, outcome, costs, audit, stale updates and team replay')
