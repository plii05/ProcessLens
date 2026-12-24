// Exercise the shipped workspace code against an isolated ordered transaction
// store. Real IndexedDB and browser lifecycle checks run in check-vault-browser.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=['control','vault'].map(k=>fs.readFileSync('web/'+k+'.js','utf8')).join('\n;')
let data=new Map(),queue=Promise.resolve(),writes=0,failures=0
const db={transaction(){
 const t={},jobs=[]
 function request(op){
  const req={}
  jobs.push(()=>{req.result=op();req.onsuccess?.()})
  return req
 }
 let local,aborted=false
 const store={transaction:t,
  get:key=>request(()=>structuredClone(local.get(key))),
  getAllKeys:()=>request(()=>[...local.keys()]),
  clear:()=>request(()=>local.clear()),delete:key=>request(()=>local.delete(key)),
  put:(value,key)=>request(()=>{
   if(failures>0){failures--;throw Error('transient')}
   local.set(key,structuredClone(value));writes++;return key
  }),
  add:(value,key)=>request(()=>{
   if(local.has(key))throw Error('duplicate')
   local.set(key,structuredClone(value));writes++;return key
  })
 }
 t.abort=()=>{aborted=true}
 t.objectStore=()=>store
 queue=queue.then(()=>{
  local=new Map(data)
  try{while(jobs.length&&!aborted)jobs.shift()()}catch(e){t.error=e;aborted=true}
  if(aborted)t.onabort()
  else{data=local;t.oncomplete()}
 })
 return t
}}
function page(){
 const doc={},desk={restore(){}}
 const ctx=vm.createContext({dbStub:db,structuredClone,crypto,console,Date,setTimeout,clearTimeout,confirmUI:()=>true,
  document:{},window:{},$:(k)=>doc[k]??={value:''},toast(){},popup(){},head:(a,b)=>a+b,btn:t=>t,esc:x=>x,
  tag:x=>x,dlg:{close(){}},RiskDesk:desk,ModelDesk:desk,TrialDesk:desk,FieldDesk:desk,DecisionDesk:desk,ImpactDesk:desk,
  title:'Default',d:{list:[]},prompt:()=>'Work copy'})
 return vm.runInContext(code+`
 db=dbStub;ready=true
 picture=()=>({page:1,title,spaceName,rows:[]})
 applyPicture=s=>{title=s.title}
 function restoreDemo(){title='Default'}
 ;({
  async open(){
   const v=await tx('readonly',s=>s.get('latest'))
   vaultWatch(v)
   if(v&&!v.vaultCleared){title=v.title;spaceName=v.spaceName}
   vaultSignature=vaultKey(picture());vaultState()
  },
  save:x=>{title=x;return persist()},sync:vaultCheck,
  hidden:vaultFlush,change:x=>{title=x;dirty()},clear:clearDesk,
  status:()=>vaultWarning,checkpoint:async()=>{await vault();await checkpoint()},
  copy:async()=>{await vault();await vaultCopy(0)},
  switch:async x=>{$('#newSpace').value=x;await changeSpace(-1);await vaultPending}
 })
 `,ctx)
}
async function run(){
 const a=page(),b=page()
 await Promise.all([a.open(),b.open()])
 await a.save('done')
 await b.hidden();await b.save('Default')
 assert.equal(writes,1,'no-op persistence must not write')
 await b.sync();assert.equal(b.status(),'stale')
 b.change('another edit');await b.hidden()
 assert.equal(b.status(),'draft')
 assert.equal(data.get('latest').title,'done')
 const keys=()=>[...data.keys()].filter(k=>k.startsWith('draft:'))
 assert.equal(keys().length,1)
 await b.save('revised')
 assert.equal(keys().length,1);assert.equal(data.get(keys()[0]).title,'revised')
 await b.copy()
 assert.equal(data.get('space:Work copy').title,'revised')
 await b.switch('ungated')
 assert.equal(data.has('space:ungated'),false)
 await b.clear()
 assert.ok(data.has('space:Work copy'))
 await a.clear()
 assert.equal(data.get('latest').vaultCleared,true)
 await b.save('obsolete');await b.checkpoint()
 assert.equal(b.status(),'reset')
 assert.deepEqual([...data.keys()],['latest'],'stale page must not recreate cleared records')
 const c=page(),d=page()
 await Promise.all([c.open(),d.open()])
 await Promise.all([c.save('one'),d.save('two')])
 assert.equal(keys().length,1)
 assert.deepEqual([data.get('latest').title,data.get(keys()[0]).title].sort(),['one','two'])
 const e=page()
 await e.open()
 failures=1
 await e.save('retried')
 assert.equal(data.get('latest').title,'retried')
 await Promise.all([e.save('queued'),e.save('last')])
 assert.equal(data.get('latest').title,'last')
 await e.switch('project')
 assert.equal(data.get('latest').spaceName,'project')
 assert.equal(data.get('space:默认工作区').title,'last')
 data=new Map([['latest',{spaceName:'legacy',title:'v275',time:123}]])
 const f=page(),g=page()
 await f.open();await g.open()
 await f.save('upgraded');await g.save('old page')
 assert.equal(data.get('latest').title,'upgraded')
 assert.ok(data.get('latest').vaultRevision)
 assert.equal(g.status(),'draft')
 console.log('PASS · atomic local workspace saves, stale tabs, recovery copies, reset, spaces, retries and legacy upgrade')
}
run().catch(e=>{console.error(e);process.exitCode=1})
