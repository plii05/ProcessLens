// Two independent page controllers, two HttpOnly sessions and a disposable
// SQLite room. Keep the local source batch in the first page only.
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createContext,runInContext} from 'node:vm'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'

const root=mkdtempSync(join(tmpdir(),'processlens-dispatch-desk-'))
const origin='https://test.invalid',password=crypto.randomUUID()
const env={TEAM_ROOMS:createLocalRooms(TeamRoom,root),PROCESSLENS_TEAM_PASSWORD:password,LOGIN_LIMIT:{limit:()=>({success:true})}}
const source=[...readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const privateData=/SOURCE-|LOCAL-BATCH|LOCAL-ACTION|LOCAL-LEAD|PRIVATE-NOTE/
const credential=/[KIS]\.[0-9a-f-]{36}\.[0-9a-f]{64}/
function form(values){
 const elements=Object.fromEntries(Object.entries(values).map(([name,value])=>[name,{value}]))
 return {elements,reset(){for(const e of Object.values(elements))e.value=''}}
}
function seed(){
 const policy={method:'raw',threshold:25,cap:50,minutes:8,wage:60,loss:200,success:20}
 const queue=Array.from({length:1000},(_,i)=>({
  row:{id:'SOURCE-'+i,start:'2026-01-01T08:00:00',due:'2026-01-01T17:00:00'},
  raw:.30,risk:.30,status:i<50?'review':'overflow'
 }))
 const b=OutcomeCore.create('LOCAL-BATCH','boston311',policy,queue)
 TrialLog.lock(b,{seed:1234,action:'LOCAL-ACTION',baseline:.2,mde:.08,loss:200,fixed:500})
 Intervention.init(b,{cap:500,minutes:6,hours:50,owner:'LOCAL-LEAD',actualFixed:40})
 RiskDesk.restore({batches:[b]})
}
function browser(){
 const nodes=new Map(),calls=[]
 let cookie='',approve=true,download,claimGate,loseNextUpdate=false
 const el=key=>{
  if(!nodes.has(key))nodes.set(key,{value:'',open:false,close(){this.open=false},showModal(){this.open=true},
   setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}})
  return nodes.get(key)
 }
 const fetch=async(path,init)=>{
  assert.equal(path,'/api/team')
  assert.equal(init.credentials,'same-origin')
  const input=JSON.parse(init.body)
  if(claimGate&&input.op==='claim')await claimGate
  const res=await teamEndpoint(new Request(origin+path,{method:init.method,body:init.body,
   headers:{...init.headers,origin,cookie,'cf-connecting-ip':'192.0.2.3'}}),env)
  const header=res.headers.get('set-cookie')
  if(header)cookie=header.includes('Max-Age=0')?'':header.split(';')[0]
  if(!['create','join','login'].includes(input.action)){
   const result=await res.clone().json()
   calls.push({input,status:res.status,dispatch:result.dispatch})
   if(loseNextUpdate&&input.action==='dispatchUpdate'&&res.ok){
    loseNextUpdate=false
    throw Error('Connection lost after the database commit')
   }
  }
  return res
 }
 const context=createContext({crypto,document:{querySelector:el},window:{scrollTo(){}},fetch,AbortController,TextEncoder,
  console,performance,atob,setTimeout,clearTimeout,structuredClone,confirm:()=>approve,
  capture:(name,body)=>{download={name,body}}})
 const ui=runInContext(source+`
 ;save=capture
 restoreDemo();english=false
 ;({desk:TeamDesk,dispatch:DispatchDesk,trial:TrialDesk,execution:ActionDesk,picture,csv,seed:${seed.toString()},
   batch:()=>RiskDesk.tracked()[0],verify:b=>TrialCore.verify(b.rows,b.trial.seed)})
 `,context)
 context.location={protocol:'https:'}
 const {desk}=ui
 const html=()=>el('article').innerHTML
 const enter=async(tab,values)=>{
  desk.route('#team')
  for(let i=0;i<250&&!html().includes('TeamDesk.access(this)');i++)await new Promise(r=>setTimeout(r,4))
  assert(html().includes('TeamDesk.access(this)'))
  desk.loginTab(tab)
  await desk.access(form(values))
  assert(cookie)
  take('K')
 }
 function take(prefix){
  const token=html().match(/id="tdKey"[^>]*value="([^"]+)"/)?.[1]
  assert(token?.startsWith(prefix+'.'))
  desk.dismiss()
  return token
 }
 const delayClaim=()=>{
  let release
  claimGate=new Promise(resolve=>{release=resolve})
  return release
 }
 const last=action=>calls.findLast(r=>r.input.action===action)
 return {...ui,calls,html,enter,take,last,delayClaim,disconnect:()=>{loseNextUpdate=true},allow:value=>{approve=value},download:()=>download}
}

try{
 const a=browser(),b=browser()
 a.seed()
 const local=a.batch()
 assert.equal(local.rows.filter(r=>r.task).length,50)
 assert.equal(local.rows.filter(r=>r.intervention).length,500)
 const original=JSON.stringify(local.rows.map(r=>[r.id,r.arm,r.task]))
 await a.enter('create',{team:'Desk pilot',nickname:'Owner',password})
 await a.desk.changeView('members')
 await a.desk.invite(form({permission:'editor'}))
 await b.enter('join',{nickname:'Editor',key:a.take('I')})
 await a.desk.changeView('dispatch')
 assert(!a.last('dispatchCreate'))
 a.allow(false)
 await a.dispatch.share(0,'contact')
 assert(!a.last('dispatchCreate'),'sharing must require explicit approval')
 a.allow(true)
 await a.dispatch.share(0,'contact')
 const created=a.last('dispatchCreate')
 assert.equal(created?.status,200)
 assert.deepEqual(Object.keys(created.input).sort(),['action','actor','dues','epoch','id','kind','room'])
 assert.equal(created.input.dues.length,500)
 assert.equal(created.dispatch.board.tasks.length,500)
 assert.equal(created.dispatch.boards.length,1)
 await b.desk.changeView('dispatch')
 await Promise.all([a.dispatch.board(0),b.dispatch.board(0)])
 assert.doesNotMatch(b.html(),privateData)
 assert(!b.batch())
 // Both views saw revision zero. Only one can claim this task.
 // Hold the originating tab's request in transit to guarantee that the
 // teammate without any source records is the one who actually executes.
 const users=[a,b],release=a.delayClaim()
 const outstanding=a.dispatch.update(1,'claim')
 try{await b.dispatch.update(1,'claim')}finally{release()}
 await outstanding
 assert.deepEqual(users.map(client=>client.last('dispatchUpdate')?.status),[409,200])
 const at=Date.now()
 await b.dispatch.update(1,'done',{at,cost:7,reason:''})
 const completed=b.last('dispatchUpdate')
 assert.equal(completed.status,200)
 assert.equal(completed.dispatch.board.tasks[0].state,'done')
 assert.equal(completed.dispatch.boards[0].open,499)
 assert.equal(completed.dispatch.boards[0].done,1)
 // Pull the durable task result back to the originating private case.
 await a.dispatch.board(0)
 a.allow(false)
 await a.dispatch.pull()
 assert.equal(a.batch().rows.filter(r=>r.received!=null).length,0)
 a.allow(true)
 await a.dispatch.pull()
 const first=()=>a.batch().rows.find(r=>r.intervention?.no===1)
 assert.equal(first().received,1)
 assert.equal(first().cost,7)
 assert.equal(first().intervention.at,at)
 assert.equal(first().outcome,null)
 assert.equal(first().damage,null)
 assert.equal(a.batch().rows.filter(r=>r.received!=null).length,1)
 const rows=JSON.stringify(a.batch().rows)
 await a.dispatch.pull()
 assert.equal(JSON.stringify(a.batch().rows),rows,'pull duplicated task history or changed a local row')
 assert.equal(JSON.stringify(a.batch().rows.map(r=>[r.id,r.arm,r.task])),original)
 assert(a.verify(a.batch()))
 assert.equal(users.flatMap(u=>u.calls).filter(c=>c.input.action==='dispatchUpdate'&&c.input.op==='done').length,1)
 for(const u of users){
  assert.doesNotMatch(JSON.stringify(u.calls),privateData)
  assert.doesNotMatch(JSON.stringify(u.calls),credential)
  assert.doesNotMatch(JSON.stringify(u.picture()),credential)
 }
 a.trial.choose(0)
 a.trial.show(3)
 a.execution.exportRows()
 const csv=a.download()
 assert.match(csv.name,/-execution\.csv$/)
 const fields=['trial_id','case_id','arm','regular_review','task_no','state','owner','reason','due_utc',
   'action_utc','received','cost','outcome','result_visible_utc','damage','simulated']
 const records=a.csv(csv.body,fields)
 assert.equal(records.length,1000)
 const saved=records.find(row=>row[1]===first().id)
 assert.equal(saved[2],'B')
 assert.equal(saved[4],'1')
 assert.equal(saved[5],'done')
 assert.equal(saved[10],'1')
 assert.equal(saved[11],'7')
 assert.equal(saved[12],'')
 a.trial.report()
 const report=JSON.parse(a.download().body)
 assert.equal(report.execution.regular,50)
 assert.equal(report.execution.assigned,500)
 assert.equal(report.execution.delivered,1)
 assert.equal(report.execution.open,499)
 assert.equal(report.trialFinances.actual.loggedCost,7)
 assert.equal(report.trialFinances.estimate,null)
 assert(!a.download().body.includes('SOURCE-'))
 // Disconnect after the server commits, before the UI receives the reply.
 // Resending must retain the same request ID, with exactly one durable event.
 b.disconnect()
 await b.dispatch.update(2,'claim')
 const lost=b.last('dispatchUpdate')
 assert.equal(lost.input.no,2)
 assert.equal(lost.status,200)
 assert.match(b.html(),/DispatchDesk.resend/)
 await b.dispatch.resend()
 const received=b.last('dispatchUpdate')
 assert.notEqual(lost,received)
 assert.deepEqual(received.input,lost.input)
 assert.equal(received.status,200)
 await b.dispatch.history(2)
 const trace=b.last('dispatchHistory')
 assert.equal(trace.dispatch.history.length,1)
 assert.equal(trace.dispatch.history[0].op,'claim')
 assert.doesNotMatch(JSON.stringify(b.calls),privateData)
 console.log('PASS · two team desks, anonymous 500-task share, concurrent claim, retry, idempotent pull, CSV and financial report')
}finally{rmSync(root,{recursive:true,force:true})}
