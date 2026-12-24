// Run the real app in two Chrome tabs, with independent JS contexts sharing a
// disposable IndexedDB. Only a loopback HTTP server and a fresh profile are used.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const {spawn,execFileSync}=require('node:child_process')
const chrome=[process.env.PROCESSLENS_CHROME,'/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/lib/chromium/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>p&&fs.existsSync(p))
if(!chrome){
 if(process.env.GITHUB_ACTIONS==='true')throw Error('Missing Chrome in CI')
 console.log('SKIP · no local Chrome executable. Run on a GitHub-hosted Ubuntu runner.')
 process.exit(0)
}
const index=fs.readFileSync('web/index.html','utf8')
const files=new Set([...index.matchAll(/<script src="([^"]+)"/g)].map(m=>'/'+m[1]))
// This bridge is served only in the test profile. Keep the production UI clean.
function bridge(){
 window.confirm=()=>true
 window.prompt=()=>'Saved copy'
 window.testVault={
  live:()=>ready&&!!db,
  state:()=>({title,spaceName,warning:vaultWarning}),
  read:key=>tx('readonly',s=>s.get(key)),
  keys:()=>tx('readonly',s=>s.getAllKeys()),
  save:value=>{title=value;return persist()},
  saveCopy:async()=>{await vault();await vaultCopy(0);dlg.close()},
  switchCopy:async()=>{await spaces();await changeSpace(spaceKeys.indexOf('space:Saved copy'));await vaultPending},
  clear:()=>clearDesk(),
  closeEvent:()=>window.dispatchEvent(new PageTransitionEvent('pagehide')),
  pending:()=>vaultPending
 }
}
async function browserTest(){
 const check=(v,message)=>{if(!v)throw Error(message)}
 const until=async(condition,msg)=>{
  for(let n=0;n<150;n++){
   if(condition())return
   await new Promise(resolve=>setTimeout(resolve,50))
  }
  throw Error(msg)
 }
 const openApp=async(url='/app.html')=>{
  const tab=window.open(url,'_blank')
  check(tab,'cannot open a fresh test tab')
  await until(()=>tab.testVault?.live(),'workspace boot failed')
  return tab
 }
 const a=await openApp(),b=await openApp(),x=a.testVault,y=b.testVault
 await x.save('Approved')
 await until(()=>y.state().warning==='stale','update notification missing')
 y.closeEvent();await y.pending()
 check((await y.read('latest')).title==='Approved','no-op pagehide clobbered the update')
 await y.save('Local edits')
 check(y.state().warning==='draft','missing recovery status')
 check(b.document.querySelector('#vaultWarning').innerText.includes('查看副本'),'missing copy action')
 await y.saveCopy()
 check((await x.read('space:Saved copy')).title==='Local edits','draft not recoverable')
 await y.clear()
 check((await x.read('latest')).title==='Approved','stale clear succeeded')
 b.close()
 const c=await openApp(),z=c.testVault
 check(z.state().title==='Approved','reopen failed')
 await z.switchCopy()
 check(z.state().spaceName==='Saved copy'&&z.state().title==='Local edits','switch failed')
 check((await z.read('space:默认工作区')).title==='Approved','source workspace missing')
 await z.clear()
 await x.save('Old work')
 check(x.state().warning==='reset','did not fence older tab')
 check((await x.keys()).length===1&&(await x.read('latest')).vaultCleared,'old data resurrected')
 await z.save('Fresh workspace')
 a.close();c.close()
 const one=await openApp(),two=await openApp()
 check(one.testVault.state().title==='Fresh workspace','work not saved after clear')
 await Promise.all([one.testVault.save('A'),two.testVault.save('B')])
 const keys=(await one.testVault.keys()).filter(k=>k.startsWith('draft:'))
 check(keys.length===1,'expected one recovery copy')
 const titles=await Promise.all(['latest',keys[0]].map(async key=>(await one.testVault.read(key)).title))
 check(titles.sort().join(',')==='A,B','concurrent edit lost')
 one.close();two.close()
 // Isolate the generic import in another tab. Use real controls, not a
 // manually initialized completion rule, and capture only the generated CSV.
 const testLog=await openApp()
 const find=sel=>testLog.document.querySelector(sel)
 const rows=testLog.csv(await (await fetch('/completion.csv')).text())
 testLog.previewFile(rows,'completion.csv',null)
 find('button[onclick="acceptLog()"]').click()
 testLog.go(3)
 check(!find('button[onclick="startRun()"]'),'execution enabled before confirming completion')
 find('article button[onclick="go(2)"]').click()
 check(find('#confirmTerminal')?.disabled,'generic log assumed complete')
 const picked=[...testLog.document.querySelectorAll('.terminalOption')].find(x=>x.innerText.includes('批准完成'))
 check(picked,'missing completed event')
 picked.querySelector('input').click()
 check(!find('#confirmTerminal').disabled,'selection did not enable confirmation')
 find('#confirmTerminal').click()
 check(find('#completionSummary').textContent.includes('2 笔在途'),'missing open cases')
 find('#preview button[onclick="go(3)"]').click()
 find('button[onclick="startRun()"]').click()
 check(find('#entries').textContent.includes('在途'),'run did not show open cases')
 let downloaded
 testLog.save=(name,text)=>{downloaded={name,text}}
 find('button[onclick="downloadRows(true)"]').click()
 check(downloaded?.name==='archive.csv'&&testLog.csv(downloaded.text,['case_id']).flat().join(',')==='C','in-progress case archived')
 testLog.go(2)
 find('#terminalAllOpen').click()
 find('#confirmTerminal').click()
 check(find('#completionSummary').textContent.includes('3 笔在途'),'all-open log failed')
 await testLog.testVault.pending()
 testLog.close()
 // Load the actual single-file bundle with all network connections blocked.
 // It must find the saved work and keep the confirmed all-open selection.
 const standalone=await openApp('/offline.html')
 standalone.go(2)
 check(standalone.document.querySelector('#terminalAllOpen')?.checked,'offline completion rule lost')
 check(standalone.document.querySelector('#completionSummary').textContent.includes('3 笔在途'),'offline cases changed')
 check(standalone.routing().every(row=>row.status==='在途'),'offline confirmation lost')
 standalone.close()
}
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'processlens-vault-'))
const bundle=path.join(profile,'offline.html')
execFileSync(process.execPath,['scripts/bundle.mjs',bundle])
let child,timeout,complete=false
function stop(error){
 if(complete)return
 complete=true;clearTimeout(timeout)
 if(error){console.error(error);process.exitCode=1}
 else console.log('PASS · real Chrome tabs, IndexedDB, stale close, draft recovery, switch, clear, reopen race, approval CSV and offline bundle recovery')
 child?.kill('SIGTERM');server.close();server.closeAllConnections()
}
const server=http.createServer((req,res)=>{
 const p=req.url
 const send=(type,text)=>{res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(text)}
 if(p==='/'){
  return send('text/html','<!doctype html><meta charset="UTF-8"><script>('+browserTest.toString()+
    ')().then(()=>fetch("/ok"),e=>fetch("/fail",{method:"POST",body:String(e.message)+" "+e.stack}))</script>')
 }
 if(p==='/completion.csv')return send('text/csv',fs.readFileSync('examples/completion.csv'))
 if(p==='/app.html'||p==='/offline.html'){
  const offline=p==='/offline.html'
  if(offline)res.setHeader('Content-Security-Policy',"connect-src 'none'")
  const page=offline?fs.readFileSync(bundle,'utf8'):index
  return send('text/html',page.replace('</html>',()=>'<script>('+bridge.toString()+')()</script></html>'))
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
 timeout=setTimeout(()=>stop(Error('Timed out testing isolated browser tabs')),45000)
})
