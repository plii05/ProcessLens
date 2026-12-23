// Browser workflow regression. Run in memory against the shipped Helpdesk log.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const scripts=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
const code=scripts.map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
vm.runInNewContext(code+String.raw`
;(function testReapproval(){
let exported
save=(name,body)=>{exported={name,body}}
const read=(name,...keys)=>{
 assert.equal(exported.name,name)
 return csv(exported.body,keys)
}
const findCase=(id,batch=run)=>batch.rows.find(x=>x.id===id)
const group=(team,...keys)=>({team,keys,all:true})
const rerun=()=>commitRun(config(),'test')
loadStudy()
assert.equal(rule.hours,72)
ctrl.groups=[group('A','hours')]
rerun()
const first=findCase('3')
assert.ok(first.h>127&&first.h<128)
signCheck(first,0,'K','original review',run.id)
const due=first.task.due
// Original check keys contain only the group definition. Keep old snapshots readable.
assert.equal(first.checks[0].key,JSON.stringify(ctrl.groups[0]))
applyPicture(structuredClone(picture()))
ctrl.deadline=48
rule.cost=99
assert.equal(batchChanges().some(r=>r[0]==='3'),false)
rerun()
assert.equal(findCase('3').checks[0].ok,true)
rule.hours=96
assert.match(preRun(),/新待会签/)
exportChanges()
const changed=read('changes.csv','case_id','before','after','pending_before','pending_after').find(r=>r[0]==='3')
assert.equal(changed.join(','),'3,待复核,待复核,,A')
assert.equal(findCase('3').checks[0].ok,true)
rerun()
const revised=findCase('3')
assert.equal(revised.checks[0].ok,false)
assert.equal(revised.task.due,due)
assert.equal(revised.log[0].note,'original review')
assert.equal(findCase('3',priorRuns[0]).checks[0].ok,true)
assert.throws(()=>decide(revised,'批准','L','approve',run.id),/会签/)
downloadRows(true)
assert.ok(!read('archive.csv','case_id').some(r=>r[0]==='3'))
exportTasks()
assert.equal(read('tasks.csv','id','pending_checks').find(r=>r[0]==='3')[1],'A')
signCheck(revised,0,'K','reviewed 96 hours',run.id)
decide(revised,'批准','L','approve',run.id)
downloadRows(true)
assert.ok(read('archive.csv','case_id').some(r=>r[0]==='3'))
decide(revised,'重新打开','L','new evidence',run.id)
assert.equal(revised.team,'物流组')
assert.equal(revised.checks[0].ok,false)
// The archived item has no reviewer. Use the original run's destination.
const auto=findCase('2')
assert.equal(auto.status,'自动归档')
owners.end='新组'
decide(auto,'重新打开','L','recheck',run.id)
assert.equal(auto.team,'运营组')
assert.equal(auto.task.due,Date.parse(auto.at)+48*36e5)
exportTasks()
assert.equal(read('tasks.csv','id','team').find(r=>r[0]==='2')[1],'运营组')
auditCSV()
assert.equal(read('decisions.csv','case_id','previous_team','team').find(r=>r[0]==='2').join(','),'2,归档库,运营组')
rerun()
assert.equal(findCase('2').team,'运营组')

// Only sign-offs dependent on a changed rule or on that case's evidence reset.
reset([['X','A','2026-01-01T00:00Z'],['X','A','2026-01-01T13:00Z'],['Y','B','2026-01-01T12:00Z']],'checks')
rule.hours=10;rule.end='B';spec=['B']
ctrl.groups=['hours','block','doc','signal','end','spec'].map(k=>group(k,k))
signals.X={z:3,flags:[{from:'A',to:'A',h:13,kind:'long'}]}
holds.X='missing';docs.X='质检组';docs.Y='财务组'
rerun()
const signed=findCase('X')
assert.equal(signed.checks.length,6)
signed.checks.forEach((c,i)=>signCheck(signed,i,'K','reviewed',run.id))
const pending=r=>buildBatch(d,r,run)[0].checks.filter(c=>!c.ok).map(c=>c.team).join(',')
const base=config()
assert.equal(pending(structuredClone(base)),'')
assert.equal(pending({...base,end:'C'}),'end')
assert.equal(pending({...base,seq:['B','A']}),'spec')
assert.equal(pending({...base,hours:12}),'hours')
assert.equal(pending({...base,holds:{X:'damaged'}}),'doc')
assert.equal(pending({...base,docs:{X:'物流组'}}),'doc')
assert.equal(pending({...base,signals:{X:{...signals.X,z:4}}}),'signal')
assert.equal(pending({...base,signals:{X:{z:3,flags:[]}}}),'signal')
assert.equal(pending({...base,signals:{...signals,Y:{z:4,flags:[]}}}),'')
assert.equal(pending({...base,groups:[group('hours','hours','block')]}),'hours')
assert.equal(pending({...base,groups:[],hours:12}),'hours')
assert.ok(signed.checks.every(c=>c.ok))
const assigned=findCase('Y')
assert.equal(assigned.status,'自动归档')
decide(assigned,'重新打开','K','revisit',run.id)
assert.equal(assigned.team,'财务组')
})()
`,{assert,atob,structuredClone,clearTimeout,confirm:()=>true,
 document:{querySelector:()=>({value:'',close(){}})},window:{scrollTo(){}}})
console.log('PASS · signed evidence, inherited obligations, reopened review teams and CSV exports')
