const assert=require('node:assert/strict')
const fs=require('node:fs')
const S=require('../web/science'),L=require('../web/lab'),E=require('../web/engine'),C=require('../web/scenarios')
const options={base:1,cap:5,load:3,service:30,sla:90,target:5}
let count=0
let summary=[]
for(const s of C.catalogue){
 const rows=C.makeCases(s)
 assert.deepEqual(rows,C.makeCases(s))
 const d=E.mine(rows)
 assert.equal(d.list.length,s.count||120)
 count+=d.list.length
 const r={...C.scenarioRules(s),steps:['end','hours','block'],owners:{},docs:{}}
 const plan=L.plan(d,r)
 const ref=plan.filter(x=>x.first==='policy')
 if(s.flag){
  assert.ok(ref.length>0)
  for(let x of ref)assert.equal(x.team,s.team)
  const easy=L.plan(d,{...r,steps:['end','hours'],hours:1e5})
  assert.equal(easy.filter(x=>x.first==='policy').length,ref.length)
 }
 const split=S.split(d)
 assert.ok(split.train.every(x=>x.a.at(-1).t<split.cut))
 assert.ok(split.test.every(x=>x.a[0].t>=split.cut))
 const f=S.forecast(d,2,r.hours)
 assert.equal(f.train+f.test+f.purged,d.list.length)
 assert.ok(f.rows.every(x=>x.lo<=x.pred&&x.pred<=x.hi))
 // Future event perturbation must not affect a prediction made at step two.
 const modified=structuredClone(d)
 modified.list[f.rows[0].i].a.at(-1).t+=36000000
 const perturbed=S.forecast(modified,2,r.hours)
 assert.deepEqual(f.rows.map(x=>x.pred),perturbed.rows.map(x=>x.pred))
 const a=S.detect(d,3.5,s.weights?C.generated(s).labels:null)
 assert.ok(S.detect(d,5).detected<=a.detected)
 const o=S.optimize(d,plan,options)
 assert.equal(o.pairs.length,plan.filter(x=>x.reason).length)
 assert.ok(o.pairs.every(x=>x.waitA>=0&&x.waitB>=0))
 assert.equal(o.plans.length,15)
 if(o.pick.pass)assert.equal(o.pick.m,Math.min(...o.plans.filter(x=>x.pass).map(x=>x.m)))
 if(s.prefix==='DS'){
  const alert=S.forecast(d,2,r.hours,.9)
  assert.equal(alert.mae,f.mae)
  assert.deepEqual(f.warnings.map(w=>[w.hits,w.falseAlarms,w.misses]),[[0,0,27],[8,16,19],[25,47,2]])
  assert.equal(alert.hits,25)
  assert.equal(alert.late,72)
  assert.deepEqual([ref.length,a.detected,a.tp,a.labels],[27,11,6,8])
  assert.deepEqual([o.baseline.late,o.pick.late,o.pick.m],[23,6,3])
 }
 summary.push([s.title,d.list.length,ref.length,f.train,f.purged,f.test,f.baseMAE.toFixed(2),f.simpleMAE.toFixed(2),f.mae.toFixed(2),a.detected,a.labels?a.tp+'/'+a.labels:'—',o.baseline.late,o.pick.late,o.pick.m,o.pick.policy,o.pick.pass?'是':'否'])
}
assert.equal(count,2520)
const raw=JSON.parse(fs.readFileSync(__dirname+'/../web/public.js','utf8').slice('const publicRuns='.length).trim().slice(0,-1))
const pub=E.mine(raw.flatMap(([id,c,s,u,out,name])=>[[String(id),'创建',c],[String(id),name,s],[String(id),out==='success'?'成功':'失败',u]]))
const p=S.forecast(pub,2,.5)
assert.deepEqual([p.train,p.purged,p.test],[187,1,86])
assert.equal((60*p.mae).toFixed(2),'2.54')
assert.equal(p.mae,p.simpleMAE)
assert.equal(S.forecast(pub,3,1),null)
assert.equal(S.split(E.mine([['x','A','2026-11-01T09:00:00Z']])),null)
const q=[[0,10,20],[2,8,13],[3,3,16],[11,1,12]].map(([t,service,due],i)=>({t,service,due,i}))
assert.deepEqual(S.dispatch(q,1,'fifo').rows.map(x=>x.i),[0,1,2,3])
assert.deepEqual(S.dispatch(q,1,'due').rows.map(x=>x.i),[0,1,3,2])
assert.deepEqual(S.dispatch(q,1,'short').rows.map(x=>x.i),[0,2,3,1])
const simultaneous=[0,1,2,3,4].map(i=>({t:42,i,due:90,service:10}))
assert.deepEqual(S.dispatch(simultaneous,3,'fifo').rows.map(x=>x.wait),[0,0,0,10,10])
assert.equal(S.optimize(pub,pub.list.map(()=>({reason:''})),options),null)
const demo=S.demoTrial(),trial=S.experiment(demo)
const fields=['unit_id','group','hours']
const csv=[fields,...demo].map(r=>r.join(',')).join('\n')
assert.deepEqual(S.experiment(E.csv(csv,fields)),trial)
assert.throws(()=>S.experiment([...demo,demo[0]]))
assert.throws(()=>S.experiment([['x','B','-1']]))
assert.equal(S.experiment(demo.map(([id,g])=>[id,g,'1'])).p,1)
assert.ok(trial.diff<0&&trial.interval[1]<0)
if(process.argv.includes('--report')){
 fs.mkdirSync('results',{recursive:true})
 const columns=['场景','笔数','强制复核','训练','剔除','测试','全局MAE(h)','活动MAE(h)','路径与历时MAE(h)','异常告警','命中/注入','基准超时','候选超时','候选人数','策略','达标']
 fs.writeFileSync('results/scenarios.csv','\ufeff'+[columns,...summary].map(r=>r.join(',')).join('\n'))
 fs.writeFileSync('results/ab-example.csv',csv)
 fs.writeFileSync('results/ab-result.json',JSON.stringify(trial,null,2))
 fs.writeFileSync('results/public-forecast.json',JSON.stringify(p,null,2))
}
console.table(summary)
console.log('PASS · 11 scenarios, 2,520 cases, public holdout, leakage check, anomaly flags, queue scheduling & A/B')
console.log('Public MAE in minutes',60*p.baseMAE,60*p.simpleMAE,60*p.mae)
console.log(trial)
