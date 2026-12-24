// The same browser entrypoints and CSV export used in a manual workflow.
// Run entirely in memory. No external uploads, timers or production data.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {execute:cli}=require('../cli/runner.cjs')
const scripts=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
const source=scripts.map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;')
const elements=new Map()
const document={
 querySelector(key){
  if(!elements.has(key))elements.set(key,{
   value:'',innerHTML:'',close(){this.open=false},showModal(){this.open=true},checkValidity(){return true}
  })
  return elements.get(key)
 },
 querySelectorAll(){return []}
}
vm.runInNewContext(source+String.raw`
;(function verifyTerminalRules(){
 const capture=[]
 save=(name,body)=>capture.push([name,body])
 const event=(id,step,time)=>[id,step,'2026-03-01T'+time+':00Z']
 const rows=['A','B','C'].flatMap(id=>[event(id,'申请','10:00'),event(id,id==='C'?'批准完成':'待审批','11:22')])
 const text='case_id,activity,timestamp\r\n'+rows.map(x=>x.join(',')).join('\r\n')
 function ingest(rows){
  previewFile(rows,'current.csv',null)
  acceptLog()
  $('#hours').valueAsNumber=48;$('#cost').valueAsNumber=80;$('#min').valueAsNumber=6
  $('#block').checked=true
  go(2)
 }
 const choose=(name,checked=true)=>changeTerminal({value:d.ns.findIndex(t=>t.n===name),checked})
 const allOpen=()=>changeTerminal({id:'terminalAllOpen',checked:true})
 const states=()=>routing().map(x=>x.status).join(',')
 const archiveIds=()=>{
  downloadRows(true)
  const [file,data]=capture.at(-1)
  assert.equal(file,'archive.csv')
  return csv(data,['case_id']).flat().join(',')
 }
 ingest(rows)
 assert.equal(rule.end,'待审批')
 assert.equal(states(),'待确认,待确认,待确认')
 assert.equal(Lab.completionReady(rule),false)
 assert.equal(compare().manual.n,0)
 assert(!execute().includes('startRun()'))
 assert(!agentPage().includes('runAgent()'))
 assert.throws(()=>cli(text,config()),/Confirm completion/)
 startRun();scheduleOnce();exportRules();downloadRows(true)
 assert.equal(deadline,0);assert.equal(run,null);assert.equal(capture.length,0)
 assert.equal(commitRun(config(),'test'),false)
 choose('批准完成');assert.equal(Lab.completionReady(rule),false)
 confirmTerminals()
 assert.equal(states(),'在途,在途,自动归档')
 assert.equal(compare().manual.n,1)
 assert.equal(compare().results[0].n,0)
 assert.equal(outcomes()[2].in_progress,2)
 assert.equal(outcomes()[2].auto,1)
 const policy=config(),report1=cli(text,policy)
 assert.equal(report1.summary.in_progress,2)
 assert.equal(report1.summary.pending,0)
 assert.equal(report1.summary.archived,1)
 assert.throws(()=>cli(text,{...policy,end:'待审批'}))
 startRun()
 assert.equal(run.rows.filter(x=>x.task).length,0)
 assert.equal(archiveIds(),'C')
 assert.equal(summaryPayload().in_progress,2)
 assert(!decisionView(run.rows[0],0).includes('recordDecision'))
 assert.throws(()=>decide(run.rows[0],'批准','a','test',run.id))
 const preserved=structuredClone(picture())
 applyPicture(preserved)
 assert.equal(archiveIds(),'C')
 // An endpoint suggestion cannot change the confirmed set without a new decision.
 const proposal2=candidate({end:'待审批',hours:24,repeat:true,team:'运营组'})
 assert.equal(Lab.completionReady(proposal2),false)
 assert.equal(commitRun(proposal2,'test'),false)
 // Open review work is suspended while the case is no longer terminal.
 decide(run.rows[2],'重新打开','A','Review',run.id)
 const due=run.rows[2].task.due
 allOpen()
 const previousExports=capture.length
 downloadRows(true);assert.equal(capture.length,previousExports)
 confirmTerminals()
 assert.equal(commitRun(policy,'stale timer'),false)
 startRun()
 assert.equal(archiveIds(),'')
 assert.equal(run.rows.every(x=>x.status==='在途'&&!x.task),true)
 assert(run.rows[2].suspended)
 choose('批准完成');confirmTerminals();startRun()
 assert.equal(run.rows[2].status,'待复核')
 assert.equal(run.rows[2].task.due,due)
 assert.equal(run.rows[2].log[0].note,'Review')
 // A completed case reopened in the log no longer qualifies. A second
 // valid endpoint can still qualify. Repetition remains a separate check.
 ingest([...rows,event('A','已撤回','12:00'),event('C','重开','13:00'),event('D','批准完成','14:00'),
  event('E','批准完成','13:00'),event('E','重开','14:00'),event('E','批准完成','15:00')])
 choose('批准完成');choose('已撤回');confirmTerminals()
 assert.equal(states(),'自动归档,在途,在途,自动归档,待复核')
 $('#delay').value='15';scheduleOnce();assert.ok(deadline>0)
 choose('已撤回',false);assert.equal(deadline,0)
 assert(!Lab.completionReady(rule))
 choose('已撤回');confirmTerminals();startRun()
 assert.equal(archiveIds(),'A,D')
 assert.equal(summaryPayload().in_progress,2)
 assert.equal(run.rows[4].task.owner,'')
 // Old generic runs need confirmation and a re-run before a new archive export.
 const legacy=structuredClone(picture())
 delete legacy.rule.completion;delete legacy.run.rule.completion
 applyPicture(legacy)
 assert(!Lab.completionReady(rule));assert.equal(run.rows.filter(x=>x.status==='自动归档').length,0)
 const saved=capture.length
 downloadRows(true);assert.equal(capture.length,saved)
 ingest([event('only','<waiting>','10:00')])
 assert(terminalPanel().includes('&lt;waiting&gt;'))
 allOpen();confirmTerminals();startRun();assert.equal(archiveIds(),'')
 restoreDemo()
 assert.equal(routing().filter(x=>!x.reason).length,185)
})()
`,{document,window:{scrollTo(){}},assert,atob,cli,structuredClone,confirm:()=>true,setTimeout:()=>1,clearTimeout(){}})
console.log('PASS · explicit completion, in-progress exclusion, multiple endpoints, all open, replay, legacy, scheduling, archive CSV and CLI')
