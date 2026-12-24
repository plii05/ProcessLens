// Exercise actual CLI stdout, stderr and exit status in a disposable folder.
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const C=require('../web/impact-core.js')
const {run}=require('../cli/impact.cjs')
const file=path.resolve(__dirname,'../cli/impact.cjs')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'processlens-impact-'))
const input=path.join(root,'PRIVATE-CUSTOMER.csv')
function invoke(args,ok){
 const r=spawnSync(process.execPath,[file,...args],{cwd:root,encoding:'utf8'})
 assert.equal(r.status,ok?0:1,r.stderr)
 if(ok)assert.equal(r.stderr,'')
 else{
  assert.equal(r.stdout,'')
  assert(r.stderr.trim())
 }
 assert.doesNotMatch(r.stdout+r.stderr,/PRIVATE|processlens-impact-|node:internal/)
 return r.stdout
}
try{
 assert.match(invoke(['--help'],true),/--margin-pp/)
 const template=invoke(['--example'],true)
 assert.equal(template,C.example())
 fs.writeFileSync(input,template)
 const opts=['--hourly','30','--fixed','20','--margin-pp','1.5','--verified','--independent']
 const json=invoke([input,...opts],true)
 assert.doesNotMatch(json,/demo-01|baseline,|assisted,/)
 const r=JSON.parse(json)
 assert.deepEqual(r,C.evaluate(C.parse(template),{hourly:30,fixed:20,marginPP:1.5,verified:true,independent:true}))
 assert.equal(r.synthetic,true)
 assert.equal(r.delta.direct,5.022)
 assert.equal(r.scenario.net,79.522)
 const raw=[C.header,'PRIVATE-ID,baseline,3,3,3,8,300,10,0.001,0,CNY','PRIVATE-ID,assisted,3,2,2,9,380,30,0.001009,,CNY'].join('\n')
 fs.writeFileSync(input,raw)
 const one=JSON.parse(invoke([input],true))
 assert.equal(one.synthetic,false)
 assert.equal(one.delta.api_cost,-.000009)
 assert.equal(one.delta.direct,null)
 assert.equal(one.quality,'descriptive')
 assert.equal(one.scenario.net,null)
 assert.equal(one.settings.independent,false)
 assert.equal(one.settings.verified,false)
 invoke([input,'--PRIVATE'],false)
 invoke([path.join(root,'MISSING-PRIVATE.csv')],false)
 for(const args of [[],[input,'--hourly'],[input,'--fixed','-1'],[input,'--hourly','1e6'],
   [input,'--margin-pp','100.001'],[input,'--margin-pp','0.0001'],[input,'--fixed','1.0000009'],
   [input,'--hourly','30','--hourly','30'],[input,'--verified','--verified'],[input,'--verified','true'],
   ['--example','--verified'],[root]]){
  assert.throws(()=>run(args))
 }
 fs.writeFileSync(input,raw.replace('0.001009','PRIVATE-INVALID'))
 invoke([input],false)
 fs.truncateSync(input,C.limits.bytes+1)
 invoke([input],false)
 console.log('PASS · impact CLI, example, aggregate JSON, settings, precision, input limits and private failures')
}finally{fs.rmSync(root,{recursive:true,force:true})}
