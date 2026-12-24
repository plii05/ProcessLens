// Exercise workspace capture and reopening with the real controllers, including
// orphaned drafts, old workspaces and the two opt-in shares. No network or DB.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const scripts=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const elements=new Map()
const document={querySelector(key){
 if(!elements.has(key))elements.set(key,{value:'',textContent:'',innerHTML:'',close(){},showModal(){}})
 return elements.get(key)
}}
const checks=String.raw`
;(async()=>{
 await boot()
 confirmUI=()=>true
 const R=RiskDesk,T=TrialDesk,V=ValueCore,L=TrialLog,I=Intervention
 const batch={id:'LOCAL-LEDGER',model:'boston311',rows:Array.from({length:80},(_,i)=>({
  id:'LOCAL-'+i,raw:.3,start:'2024-01-01',due:'2024-01-02',outcome:null,outcomeHistory:[]
 }))}
 L.lock(batch,{action:'check',baseline:.5,mde:.35,seed:42,loss:100,fixed:250})
 I.init(batch,{owner:'Tester',cap:80,hours:8,minutes:3,actualFixed:25})
 const install=b=>{R.restore({current:b.id,batches:[b]});T.restore({id:b.id,tab:2})}
 const ledger=b=>b.trial.execution
 const state=b=>{
  const m=TrialCore.evaluate(b.rows,b.trial)
  return V.evaluate(b,m,Benefits.summarize(b,m)).state
 }
 const side=revenue=>({revenue,repayment:0,refund:0,reversal:0,cogs:0,statement:revenue})
 const finance={A:side(987654321.15),B:side(987654322.15),settled:false}
 // Sharing a pending queue must never send a financial draft or a snapshot.
 const untouched=structuredClone(batch)
 ledger(untouched).finance=V.normalize(finance)
 install(untouched)
 let request
 const room={team:{id:'t1',name:'Test'},actor:{role:'owner'},dispatch:{}}
 TeamDesk.dispatchState=()=>room
 TeamDesk.dispatchRequest=async p=>{request=p;room.dispatch.board={id:p.id}}
 ready=false
 await DispatchDesk.share(0,'check')
 ready=true
 assert.equal(request.action,'dispatchCreate')
 assert.equal(request.dues.length,40)
 const localOnly=/98765432|finance|statement|repayment|refund|reversal|basis|settled/
 assert.doesNotMatch(JSON.stringify(request),localOnly)
 // Process a complete CSV, then take an immutable checkpoint of both arms.
 const csv=(b,rows)=>[L.template(b)[0],...rows].map(row=>row.join(',')).join('\n')
 const all=batch.rows.map((r,i)=>{
  const act=+(r.arm==='B'),late=i%(act?8:2)===0
  return [batch.trial.id,r.id,r.arm,late?'late':'ontime',act,1+act,late?100:0]
 })
 L.apply(batch,L.preview(batch,csv(batch,all)))
 install(batch)
 T.choose(0);T.show(2)
 const b=T.selected(),e=ledger(b)
 assert.equal(e.finance,undefined)
 const legacy=structuredClone(picture())
 const before=JSON.stringify(TeamAssets.candidates().find(x=>x.payload.kind==='trial').payload)
 e.finance=V.normalize({...finance,settled:true,basis:V.evidenceKey(b)})
 const snapshot=structuredClone(picture()),key=e.finance.basis
 assert.equal(snapshot.trialSelection.tab,2)
 assert.equal(snapshot.tracking.batches[0].trial.execution.finance.basis,key)
 assert.equal(vaultKey(snapshot)===vaultKey(legacy),false)
 const after=TeamAssets.candidates().find(x=>x.payload.kind==='trial').payload
 assert.equal(JSON.stringify(after),before)
 assert.doesNotMatch(before,localOnly)
 assert.throws(()=>TeamAssets.validate({...after,finance:e.finance}),/INVALID/)
 e.finance.A.revenue=8
 const reopen=(s=snapshot)=>{applyPicture(structuredClone(s));return T.selected()}
 const restored=reopen()
 assert.equal(ledger(restored).finance.A.revenue,finance.A.revenue)
 assert.equal(V.evidenceKey(restored),key)
 assert.equal(T.snapshot().tab,2)
 assert.equal(state(restored),'matched')
 // Even a single updated receipt, CSV cost, or fixed spend requires rechecking.
 I.setFixed(restored,26,'correction')
 assert.equal(state(restored),'stale')
 const changed=reopen(picture())
 assert.equal(ledger(changed).finance.basis,key)
 assert.equal(state(changed),'stale')
 const correction=reopen(),r=correction.rows[0]
 const delta=csv(correction,[[correction.trial.id,r.id,r.arm,'','',11,'']])
 L.apply(correction,L.preview(correction,delta))
 assert.equal(state(correction),'stale')
 const synced=reopen(),record=synced.rows.find(row=>row.arm==='B')
 I.sync(record,{no:record.intervention.no,due:record.intervention.due,owner:'User',version:2,
  state:'done',at:Date.now(),cost:9})
 assert.equal(state(synced),'stale')
 assert.equal(ledger(synced).finance.B.revenue,finance.B.revenue)
 // Unfinished drafts retain nulls. Corrupt data cannot silently become a
 // settled record or replace the original values in an earlier checkpoint.
 const draft=reopen()
 ledger(draft).finance=V.normalize({...finance,A:{...finance.A,refund:null}})
 const pending=reopen(picture())
 assert.equal(ledger(pending).finance.A.refund,null)
 assert.equal(ledger(pending).finance.settled,false)
 const invalid=structuredClone(snapshot)
 invalid.tracking.batches[0].trial.execution.finance.B.revenue='unsafe'
 const safe=ledger(reopen(invalid)).finance
 assert.equal(safe.settled,false)
 assert.equal(safe.B.revenue,null)
 assert.equal(safe.basis,null)
 assert.equal(ledger(reopen(legacy)).finance,undefined)
 // Rehearsal never replaces a real batch, even when the rehearsal has a draft.
 T.practice()
 ledger(T.selected()).finance=V.normalize(finance)
 assert.equal(picture().trialSelection,null)
 assert.doesNotMatch(JSON.stringify(picture().tracking),localOnly)
 assert.equal(ledger(reopen()).finance.A.revenue,finance.A.revenue)
 console.log('PASS · ledger drafts, checkpoint replay, stale evidence, legacy, demo and team isolation')
})()
`
vm.runInNewContext(scripts+checks,{document,window:{scrollTo(){},addEventListener(){}},location:{hash:'#trials',protocol:'file:'},
 assert,atob,structuredClone,console,clearTimeout,setTimeout,performance,crypto:require('node:crypto').webcrypto})
 .catch(e=>{console.error(e.stack.slice(0,1500));process.exitCode=1})
