// Exercise the public rehearsal route in a disposable Chrome profile. The
// bridge inspects records, but task transitions go through the real forms.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const {spawn}=require('node:child_process')
const chrome=[process.env.PROCESSLENS_CHROME,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/lib/chromium/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p))
if(!chrome){
 if(process.env.GITHUB_ACTIONS==='true')throw Error('Missing Chrome in CI')
 console.log('SKIP · no local Chrome executable. Run the execution rehearsal on a GitHub-hosted Ubuntu runner.')
 process.exit(0)
}
const index=fs.readFileSync('web/index.html','utf8')
const files=new Set([...index.matchAll(/<script src="([^"]+)"/g)].map(m=>'/'+m[1]))
// This bridge is served only on the temporary loopback test server.
function bridge(){
 window.confirm=()=>true
 window.testOps={
  live:()=>ready&&!!db,
  batch:()=>TrialDesk.selected(),
  summary(){
   const b=TrialDesk.selected()
   return Benefits.summarize(b,TrialCore.evaluate(b.rows,b.trial))
  },
  seed:async()=>{title='Retained local workspace';await persist()},
  async clean(){
   await persist()
   const stored=await tx('readonly',s=>s.get('latest'))
   return stored?.title==='Retained local workspace'&&!/SIM-OPS|DEMO-0001/.test(JSON.stringify([picture(),stored]))
  }
 }
}
async function browserTest(){
 const check=(v,message)=>{if(!v)throw Error(message)}
 const until=async(condition,msg)=>{
  for(let n=0;n<120;n++){
   if(condition())return
   await new Promise(resolve=>setTimeout(resolve,50))
  }
  throw Error(msg)
 }
 async function openApp(hash=''){
  const tab=window.open('/app.html'+hash,'_blank')
  check(tab,'could not open test page')
  await until(()=>tab.testOps?.live(),'workspace boot failed')
  return tab
 }
 const first=await openApp()
 await first.testOps.seed()
 check(await first.testOps.clean(),'failed to create isolated workspace')
 first.close()
 const app=await openApp('#execution')
 const find=selector=>app.document.querySelector(selector)
 const needed=selector=>{
  const element=find(selector)
  check(element,'missing '+selector)
  return element
 }
 function fill(selector,value){
  const el=needed(selector)
  el.value=value
  el.dispatchEvent(new app.Event('input',{bubbles:true}))
  el.dispatchEvent(new app.Event('change',{bubbles:true}))
  check(el.value===value,'could not set '+selector)
 }
 const verifyQueue=()=>{
  const b=app.testOps.batch()
  check(b?.demo&&b.practice&&b.rows.length===1000,'expected a 1,000-case rehearsal')
  check(b.rows.filter(r=>r.task).length===50,'standard review count changed')
  check(b.rows.filter(r=>r.intervention).length===500,'expected 500 intervention tasks')
  check(b.rows.every(r=>r.arm==='A'?!r.intervention:r.intervention?.state==='pending'),'unexpected allocation or saved rehearsal state')
  const totals=needed('#ixStats').textContent
  check(totals.includes('500')&&/50(?!\d)/.test(totals),'task counts missing from the execution panel')
 }
 verifyQueue()
 const rowButton='#ixRows button[onclick^="ActionDesk.open("]'
 const original=needed(rowButton).getAttribute('onclick')
 const reopen=()=>needed('#ixRows button[onclick="'+original+'"]').click()
 const submit=async selector=>{
  const button=needed(selector)
  check(!button.disabled,'disabled '+selector)
  if(button.form)check(button.form.checkValidity(),'invalid '+[...button.form.elements].filter(el=>!el.validity?.valid).map(el=>el.name))
  button.click()
  await until(()=>!find('dialog[open]'),'dialog did not close after '+selector)
 }
 reopen()
 fill('#ixEdit [name=owner]','Tester')
 await submit('#ixEdit button[value=claim]')
 const picked=app.testOps.batch().rows.filter(r=>r.intervention?.state==='active')
 check(picked.length===1,'claim did not activate just one B task')
 const id=picked[0].id
 const current=()=>app.testOps.batch().rows.find(r=>r.id===id)
 reopen()
 fill('#ixEdit [name=cost]','7')
 await submit('#ixEdit button[value=done]')
 check(current().intervention.state==='done'&&current().received===1&&current().cost===7,'missing exposure or actual cost')
 check(current().outcome==null,'completing the task created an outcome')
 reopen()
 fill('#ixResult [name=outcome]','ontime')
 fill('#ixResult [name=damage]','0')
 await submit('#ixResult button[type=submit]')
 check(current().outcome==='ontime'&&current().damage===0,'outcome was not recorded')
 check(!app.testOps.summary().estimate,'partial data yielded a net benefit')
 needed('article button[onclick="ActionDesk.simulate()"]').click()
 await until(()=>find('article').textContent.includes('本次干预收支'),'missing trial ledger')
 const info=app.testOps.summary()
 check(info.simulated&&info.reconciled&&info.estimate?.volume===500,'failed to reconcile simulated trial')
 check(current().outcome==='ontime'&&current().cost===7&&current().damage===0,'simulation changed manual results')
 const text=find('article').textContent
 check(text.includes(info.estimate.totalNet.toLocaleString('en-US',{maximumFractionDigits:2})),'trial estimate missing from ledger')
 check(!/undefined|NaN|Infinity|\[object Object\]/.test(text),'broken trial rendering')
 check(await app.testOps.clean(),'rehearsal overwrote the local workspace')
 const old=app.testOps
 app.location.reload()
 await until(()=>app.testOps!==old&&app.testOps?.live(),'app failed to reload')
 verifyQueue()
 check(await app.testOps.clean(),'demo persisted on reload')
 app.close()
}
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'processlens-execution-'))
let child,timeout,complete=false
function stop(error){
 if(complete)return
 complete=true;clearTimeout(timeout)
 if(error){console.error(error);process.exitCode=1}
 else console.log('PASS · Chrome rehearsal, 50 reviews, 500 B tasks, claim, cost, outcome, benefit and reload isolation')
 child?.kill('SIGTERM');server.close();server.closeAllConnections()
}
const server=http.createServer((req,res)=>{
 const p=req.url
 const send=(type,text)=>{res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(text)}
 if(p==='/'){
  return send('text/html','<!doctype html><meta charset="UTF-8"><script>('+browserTest.toString()+
    ')().then(()=>fetch("/ok"),e=>fetch("/fail",{method:"POST",body:String(e.message)+" "+e.stack}))</script>')
 }
 if(p==='/app.html'){
  res.setHeader('Content-Security-Policy',"connect-src 'none'")
  return send('text/html',index.replace('</html>',()=>'<script>('+bridge.toString()+')()</script></html>'))
 }
 if(files.has(p))return send('application/javascript',fs.readFileSync('web'+p))
 if(p==='/desk.css')return send('text/css',fs.readFileSync('web'+p))
 if(p==='/ok'){res.end();return stop()}
 if(p==='/fail'){
  let message=''
  req.on('data',b=>{message+=b})
  req.on('end',()=>{res.end();stop(Error(message))})
  return
 }
 res.writeHead(404);res.end()
})
server.listen(0,'127.0.0.1',()=>{
 child=spawn(chrome,['--headless','--disable-background-networking','--disable-background-timer-throttling',
  '--disable-popup-blocking','--no-default-browser-check','--no-first-run','--user-data-dir='+profile,
  'http://127.0.0.1:'+server.address().port+'/'],{stdio:'ignore'})
 child.on('error',stop)
 child.on('close',code=>{
  if(!complete)stop(Error('Chrome exited before the test finished ('+code+')'))
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:3})
 })
 timeout=setTimeout(()=>stop(Error('Timed out testing execution rehearsal')),45000)
})
