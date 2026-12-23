const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const E=vm.runInNewContext(fs.readFileSync('web/industry-engine.js','utf8')+'\nIndustryEngine',{atob})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
const sc={id:'scms',categories:{country:['A','B'],product:['kit'],vendor:['V']},
 base:0,trees:[[0,2,.5,1,-1]],groups:[[0,1],[2,3,4,5,6,7,8],[9,10],[11],[12]],
 platt:[2,Math.log(2)],isotonic:[[.2,.5,.8],[0,.25,.85]],lengths:[2,1],
 sequence:Buffer.from([40,60,0, 168,60,75, 138,90,10]).toString('base64')}
const example={start:'2024-02-26',due:'2024-02-29',country:'B',product:'kit',vendor:'__OTHER__'}
const v=E.vector(sc,example)
assert.deepEqual([...v],[3,Math.fround(Math.log(4)),1,0,0,0,0,0,0,0,1,1,0])
near(E.predict(sc,v),1/(1+Math.E))
for(const bad of [{due:'2024-02-25'},{due:'2024-02-30'},{start:'2024-02-25T00:00:00Z'},
 {country:''},{product:'unseen'},{vendor:undefined}])assert.throws(()=>E.vector(sc,{...example,...bad}))
const city={...sc,id:'boston311',categories:{subject:['roads'],reason:['snow'],source:['app']}}
const ticket={start:'2023-12-31T23:45:00',due:'2024-01-01T00:15:00',subject:'roads',reason:'snow',source:'app'}
assert.deepEqual([...E.vector(city,ticket)],[1,Math.fround(Math.log(2)),0,0,0,0,0,0,1,1,1,1,23,.5])
assert.throws(()=>E.vector(city,{...ticket,due:'2023-12-31T23:44:59'}))
assert.throws(()=>E.vector(city,{...ticket,due:'2023-12-31T24:00:00'}))
// Repeated split on feature 0. Empty, {0}, {1}, full leaf expectations: 5.25, 3, 5, 2.
const interaction={base:-1,trees:[[0,2,.5,[0,1,.5,0,[1,1,.5,2,4]],9]],groups:[[0],[1]]}
const exp=E.explain(interaction,[1,0])
near(exp.expected,4.25)
near(exp.phi[0],-.5*(5.25-3+5-2))
near(exp.phi[1],-.5*(5.25-5+3-2))
near(exp.expected+exp.sums[0]+exp.sums[1],1)
near(exp.risk,1/(1+Math.exp(-1)))
near(E.calibrate(sc,.5,'platt'),2/3)
near(E.calibrate(sc,.5,'raw'),.5)
for(const [x,y] of [[0,0],[.2,0],[.5,.25],[.65,.55],[.9,.85]])near(E.calibrate(sc,x,'isotonic'),y)
assert.throws(()=>E.calibrate(sc,1.5,'raw'))
const policy={method:'raw',threshold:40,cap:1,minutes:10,wage:60,loss:200,success:25}
const a=E.replay(sc,policy)
assert.deepEqual([a.alerts,a.hits,a.wrong,a.overflow,a.blockedLate,a.net],[1,0,1,1,1,-10])
const b=E.replay(sc,{...policy,method:'platt'})
assert.deepEqual([b.alerts,b.hits,b.misses,b.cost,b.gross,b.net,b.breakEven],[2,1,1,20,50,30,.1])
assert.equal(E.replay(sc,{...policy,method:'isotonic'}).hits,1)
assert.equal(E.replay(sc,{...policy,cap:0}).precision,null)
assert.throws(()=>E.replay(sc,{...policy,threshold:14.5}))
assert.throws(()=>E.replay(sc,{...policy,cap:-1}))
assert.throws(()=>E.replay({...sc,lengths:[1]},policy))
const rows=[{...example,id:'tomorrow',start:'2024-02-27',due:'2024-02-27'},{...example,id:'low'},
 {...example,id:'first',due:example.start},{...example,id:'second',due:example.start}]
const q=E.queue(sc,rows,policy)
assert.equal(q.map(r=>r.id+':'+r.status).join(),'low:routine,first:review,second:overflow,tomorrow:review')
assert.equal(rows[0].id,'tomorrow')
assert.equal(E.queue(sc,rows,{...policy,method:'isotonic',threshold:80})[1].status,'routine')
assert.throws(()=>E.queue(sc,[rows[0],rows[0]],policy))
const retail={id:"olist",sequence:sc.sequence,lengths:sc.lengths,platt:sc.platt,isotonic:sc.isotonic}
near(E.calibrate(retail,.65,"isotonic"),.55)
assert.equal(E.replay(retail,{...policy,method:"platt"}).net,30)
console.log('PASS · industry vectors, raw SHAP, calibration, capped review and replay')
