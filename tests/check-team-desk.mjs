// Exercise the shipped front end, Worker protocol and SQLite together, with
// two independent browser contexts. No live services or real credentials.
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createContext,runInContext} from 'node:vm'
import {teamEndpoint,TeamRoom} from '../worker/team.mjs'
import {createLocalRooms} from '../worker/local-team.mjs'

const dir=mkdtempSync(join(tmpdir(),'pl-desk-'))
const origin='https://desk.invalid'
const setup='Offline team test only'
const team='TeamFixturePrivate',author='FixturePublisher',reviewer='FixtureReviewer'
const title='Quota <study>',feedback='private assessment <svg>'
const secrets=[setup]
const env={PROCESSLENS_TEAM_PASSWORD:setup,LOGIN_LIMIT:{limit:()=>({success:true})},TEAM_ROOMS:createLocalRooms(TeamRoom,dir)}
const source=[...readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
function noSecrets(text){
 for(const secret of secrets)assert(!text.includes(secret),'team secret exposed')
 assert(!/[KIS]\.([a-f0-9-]{36})\.[a-f0-9]{64}/.test(text),'unexpected credential')
}
function form(values){
 const elements=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,typeof value==='boolean'?{checked:value}:{value}]))
 return {elements,reset(){for(const entry of Object.values(elements))entry.value=''}}
}
function browser(){
 const nodes=new Map(),calls=[]
 const el=key=>{
  if(!nodes.has(key))nodes.set(key,{value:'',open:false,close(){this.open=false},showModal(){this.open=true},
   setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}})
  return nodes.get(key)
 }
 let cookie='',exported=null,approve=true,delay=null
 const fetch=async(path,init)=>{
  assert.equal(path,'/api/team')
  assert.equal(init.credentials,'same-origin')
  assert.equal(init.redirect,'error')
  const gate=delay,body=JSON.parse(init.body)
  calls.push(body.action)
  if(!['login','join','create'].includes(body.action))noSecrets(init.body)
  const res=await teamEndpoint(new Request(origin+path,{method:init.method,body:init.body,
   headers:{...init.headers,origin,cookie,'cf-connecting-ip':'192.0.2.2'}}),env)
  if(gate)await gate
  const header=res.headers.get('set-cookie')
  if(header){
   assert(header.includes('HttpOnly')&&header.includes('Secure'))
   cookie=header.includes('Max-Age=0')?'':header.split(';')[0]
   if(cookie)secrets.push(cookie.split('=')[1])
  }
  return res
 }
 const context=createContext({crypto,document:{querySelector:el},window:{scrollTo(){}},fetch,AbortController,TextEncoder,
  console,performance,atob,setTimeout,clearTimeout,structuredClone,confirm:()=>approve,
  capture:(name,body)=>{exported={name,body}}})
 const ui=runInContext(source+`
 ;save=capture
 restoreDemo();english=false
 ;({desk:TeamDesk,picture,go,report,options:coverage=>DecisionDesk.restore({options:{...TargetingCore.defaults,coverage}}),
    language:en=>{english=en},status:()=>page})
 `,context)
 context.location={protocol:'https:'}
 const {desk}=ui
 const html=()=>el('article').innerHTML
 const snapshot=()=>{
  const text=JSON.stringify(ui.picture())
  noSecrets(text)
  for(const value of [team,title,author,reviewer,feedback])assert(!text.includes(value),'private team data leaked into local workspace')
 }
 const dump=()=>{
  exported=null
  ui.report()
  if(!exported)return null
  noSecrets(exported.body)
  return JSON.parse(exported.body)
 }
 const waitFor=async test=>{
  for(let n=0;n<250;n++){
   if(test())return
   await new Promise(done=>setTimeout(done,4))
  }
  throw Error('UI did not settle after '+calls.at(-1))
 }
 const start=async()=>{
  desk.route('#team')
  await waitFor(()=>html().includes('TeamDesk.access(this)')||html().includes('tdIdentity'))
  assert.equal(ui.status(),26)
 }
 const access=async(tab,values)=>{
  desk.loginTab(tab)
  const f=form(values)
  await desk.access(f)
  assert(Object.values(f.elements).every(e=>e.value===''),'credential form did not reset')
 }
 const take=prefix=>{
  const key=html().match(/id="tdKey"[^>]*value="([^"]+)"/)?.[1]
  assert(key?.startsWith(prefix+'.'),'a masked single-use credential was expected')
  assert(html().includes('type="password" readonly'))
  secrets.push(key)
  snapshot()
  assert(!desk.canExport())
  assert.equal(dump(),null)
  desk.dismiss()
  noSecrets(html())
  return key
 }
 return {...ui,el,html,download:()=>exported,snapshot,dump,calls,start,access,take,waitFor,context,allow:b=>{approve=b},
  pause:()=>{let resume;delay=new Promise(d=>{resume=d});return ()=>{delay=null;resume()}},
  cookie:()=>!!cookie}
}

try{
 const a=browser(),b=browser()
 for(const en of [true,false]){
  a.language(en)
  a.context.location.protocol='file:'
  a.desk.route('#team')
  assert.match(a.html(),en?/Offline demo/:/离线演示/)
  a.desk.route('#team-demo')
  assert.match(a.html(),/v1 → v2/)
  assert.match(a.html(),en?/Read-only example/:/只读演示/)
  if(en)assert.doesNotMatch(a.html(),/[一-鿿]/)
  assert(!a.html().includes('TeamDesk.post(this)'))
  assert.equal(a.dump().example,true)
  a.desk.selectRevision(1)
  assert.match(a.html(),/v2 → v1/)
  a.desk.changeView('audit')
  assert.equal(a.dump().events.length,4)
  a.desk.changeView('inbox')
  assert.match(a.html(),en?/Inbox/:/消息中心/)
  a.desk.mail('open',1)
  assert.match(a.html(),/v2 → v1/)
  a.desk.changeView('database')
  assert.match(a.html(),en?/Restore preview/:/恢复预览/)
  assert.doesNotMatch(a.html(),/TeamDesk.backup|type="file"/)
  if(en)assert.doesNotMatch(a.html(),/[一-鿿]/)
  assert.equal(a.calls.length,0)
  a.snapshot()
 }
 a.context.location.protocol='https:'
 await Promise.all([a.start(),b.start()])
 assert.deepEqual(a.calls,['status'])
 await a.access('create',{team,nickname:author,password:setup})
 const personal=a.take('K')
 assert(a.cookie())
 a.desk.changeView('members')
 a.allow(false)
 await a.desk.invite(form({permission:'reviewer'}))
 assert(!a.calls.includes('invite'))
 a.allow(true)
 await a.desk.invite(form({permission:'reviewer'}))
 const invitation=a.take('I')
 await b.access('join',{nickname:reviewer,key:invitation})
 const second=b.take('K')
 assert(second!==personal&&b.cookie())
 assert(!b.html().includes('TeamDesk.prepare(false)'))
 assert(!b.html().includes("changeView('members')"))
 a.desk.changeView('list')
 a.options(50)
 a.desk.prepare(false)
 assert(!a.desk.canExport())
 assert.match(a.html(),/共享预览/)
 a.desk.source(1)
 assert.match(a.el('#tdPreview').innerHTML,/16,000/)
 await a.desk.publish(form({confirmed:false,studyTitle:title,note:'v1'}))
 assert(!a.calls.includes('publish'))
 await a.desk.publish(form({confirmed:true,studyTitle:title,note:'v1'}))
 assert.match(a.html(),/Quota &lt;study&gt;/)
 assert(!a.html().includes('value="approved"'))
 assert.equal(a.dump().experiment.stage,'pending')
 assert.equal(a.dump().experiment.versions[0].payload.settings.coverage,50)
 await b.desk.refresh()
 assert.equal(b.dump().experiments.length,1)
 await b.desk.changeView('inbox')
 assert.equal(b.dump().unread,1)
 assert(b.dump().inbox.items[0].pending)
 assert.doesNotMatch(b.html(),/changeView\('database'\)/)
 await b.desk.mail('read',b.dump().inbox.items[0].seq)
 assert.equal(b.dump().unread,0)
 await b.desk.mail('open',0)
 assert.match(b.html(),/value="approved"/)
 await b.desk.post(form({stage:'changes',note:feedback}))
 assert.match(b.html(),/private assessment &lt;svg&gt;/)
 assert(!b.html().includes(feedback))
 assert.equal(b.dump().experiment.stage,'changes')
 await a.desk.refresh()
 assert.match(a.html(),/需修改/)
 await a.desk.changeView('database')
 assert.match(a.html(),/关联检查通过/)
 assert.match(a.html(),/下载团队备份/)
 await a.desk.backup()
 const file=a.download()
 assert.match(file.name,/^ProcessLens-team-/)
 noSecrets(file.body)
 const bytes=new Blob([file.body])
 await a.desk.archive('create')
 assert.match(a.html(),/已保存团队快照/)
 const snapId=a.html().match(/TeamDesk.archive\('preview','([a-f0-9-]+)'/)[1]
 await a.desk.archive('download',snapId)
 const archivedFile=a.download()
 noSecrets(archivedFile.body)
 assert.equal(JSON.parse(archivedFile.body).format,'processlens.team.v1')
 await a.desk.inspect(bytes)
 assert.match(a.html(),/仅比较 · 未写入/)
 assert(!a.html().includes(title))
 await a.desk.inspect(new Blob(['{}']))
 assert.match(a.html(),/校验未通过/)
 await a.desk.changeView('detail')
 a.options(25)
 a.desk.prepare(true)
 assert.match(a.html(),/相对于当前版的变化/)
 await a.desk.publish(form({confirmed:true,note:'v2'}))
 assert.match(a.html(),/v1 → v2/)
 assert.match(a.html(),/8,000/)
 assert.match(a.html(),/16,000/)
 await b.desk.post(form({stage:'comment',note:'Outdated feedback'}))
 assert.match(b.html(),/其他成员已更新记录/)
 await b.desk.refresh()
 await b.desk.post(form({stage:'approved',note:'Go ahead'}))
 assert.equal(b.dump().experiment.stage,'approved')
 await a.desk.refresh()
 assert.equal(a.dump().experiment.comments.length,2)
 await a.desk.changeView('database')
 await a.desk.inspect(bytes)
 assert.match(a.html(),/有差异/)
 await a.desk.changeView('inbox')
 assert.equal(a.dump().unread,2)
 await a.desk.mail('readAll',a.dump().inbox.through)
 assert.equal(a.dump().unread,0)
 await a.desk.mail('open',1)
 assert.match(a.html(),/v2 → v1/)
 await a.desk.restore(1)
 const restored=a.dump().experiment
 assert.equal(restored.head,3)
 assert.equal(restored.versions[0].from,1)
 assert.deepEqual(restored.versions[0].payload,restored.versions[2].payload)
 assert.deepEqual(restored.versions.map(x=>x.stage),['pending','approved','changes'])
 a.desk.choose(1)
 assert.match(a.html(),/v1 → v3/)
 await a.desk.post(form({stage:'comment',note:'Comment for team only'}))
 for(const client of [a,b]){
  client.snapshot()
  await client.desk.changeView('audit')
  const report=client.dump()
  assert(report.events.some(e=>e.name===reviewer&&e.action==='review'))
  assert(report.events.some(e=>e.action==='restore'&&e.name===author))
  assert(!JSON.stringify(report).includes(feedback))
  assert(!JSON.stringify(report).includes('Comment for team only'))
  noSecrets(client.html())
 }
 a.desk.changeView('members')
 const member=a.html().match(/id="tdRole(\d+)"/)?.[1]
 assert(member)
 a.el('#tdRole'+member).value='viewer'
 await a.desk.member(Number(member))
 await b.desk.refresh()
 assert(!b.html().includes("changeView('audit')"))
 await b.desk.selectExperiment(0)
 assert(!b.html().includes('TeamDesk.post(this)'))
 assert(!b.html().includes('TeamDesk.prepare(true)'))
 await b.desk.logout()
 assert(!b.cookie()&&!b.desk.canExport())
 assert(!b.html().includes(team))
 await b.access('join',{nickname:'OtherMember',key:invitation})
 assert(!b.cookie())
 assert.match(b.html(),/无效/)
 await b.access('login',{key:second})
 assert(b.cookie())
 await a.desk.member(Number(member),true)
 await b.desk.refresh()
 assert(!b.html().includes(team)&&!b.desk.canExport())
 await a.desk.logout()
 assert(!a.cookie()&&!a.desk.canExport())
 await a.access('login',{key:personal})
 assert(a.cookie())
 // A delayed read must not paint confidential data after leaving the page.
 await a.desk.changeView('database')
 await a.desk.archive('preview',snapId)
 assert.match(a.html(),/TeamDesk.recover/)
 await a.desk.recover(form({confirmation:'cancel'}))
 assert(!a.calls.includes('recover'))
 await a.desk.recover(form({confirmation:'RESTORE'}))
 assert.match(a.html(),/恢复完成/)
 assert.match(a.html(),/恢复前快照/)
 assert(!a.html().includes('TeamDesk.recover('))
 await a.desk.selectExperiment(0)
 assert.equal(a.dump().experiment.head,1)
 await a.desk.post(form({stage:'comment',note:'post-recovery note'}))
 assert.match(a.html(),/post-recovery note/)
 const resume=a.pause()
 const pending=a.desk.selectExperiment(0)
 a.go(17)
 resume()
 await pending
 assert.equal(a.status(),17)
 assert(!a.html().includes(team)&&!a.desk.canExport())
 a.snapshot()
 await a.start()
 assert(a.html().includes(team))
 await a.desk.logout()
 assert(!a.cookie())
 console.log('PASS · two team browsers, SQLite, snapshots, invite, publication, review, history, audit, revocation and stale responses')
}finally{rmSync(dir,{recursive:true,force:true})}
