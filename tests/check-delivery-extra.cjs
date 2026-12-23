// Exercise the same local CSV parser, prediction model and UI controller as the workbench.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
let saved
const env={
  english:false,atob,go(){},render(){},$(){return {}},dirty(){},
  head:(a,b)=>a+b,tag:String,btn:String,table:(_,rows)=>JSON.stringify(rows),esc:String,num:String,
  exportRecords(name,rows){saved={name,rows}},save(name,body){saved={name,body:JSON.parse(body)}}
}
const ship=vm.runInNewContext(['engine','olist-data','delivery','delivery-ui']
  .map(p=>fs.readFileSync('web/'+p+'.js','utf8')).join('\n;')+'\nShip',env)
const raw=[
  'order_id,dispatch_time,days_left,hours_to_dispatch,items,price_brl,freight_brl,destination,origin',
  'OID_B,2018-05-04T11:00:00,9,48,1,129,25,RJ,SP',
  'OID_A,2018-05-04T10:00:00,3,48,1,129,25,RJ,SP',
  'OID_C,2018-05-05T10:00:00,3,48,1,129,25,RJ,SP'
].join('\n')
const load=value=>ship.load({files:[{size:raw.length,text:()=>value}]})
const field=value=>({value:String(value),validity:{valid:true}})
async function test(){
  ship.set(field(1),1)
  ship.use(0)
  await load(raw)
  assert.equal(ship.queue().map(x=>x.id+':'+x.status).join(','),'OID_A:review,OID_B:overflow,OID_C:review')
  assert.match(ship.view(),/阈值 0% · 每日复核名额 1/)
  ship.inspect(1)
  assert.match(ship.view(),/批次订单 OID_B.*名额已满/)
  ship.exportReport()
  assert.equal(saved.body.batchStatus,'overflow')
  assert.equal(saved.body.explanation.risk,ship.queue()[1].risk)
  assert.equal(saved.body.replay.records,52999)
  assert.equal(saved.body.shapUnit,'log_odds')
  assert.equal(JSON.stringify(saved.body).includes('OID_B'),false)
  ship.download()
  assert.equal(saved.rows.reduce((n,x)=>n+x.scenario_labor_cny,0),20)
  assert.ok(saved.rows.every(x=>x.threshold_pct===0&&x.daily_cap===1))
  ship.set(field(2),1)
  assert.match(ship.view(),/本单已列入批次复核建议/)
  ship.edit(field(4),0)
  assert.equal(ship.queue()[1].input[0],9)
  assert.equal(ship.snapshot().order[0],4)
  assert.doesNotMatch(ship.view(),/批次订单 OID_B/)
  ship.inspect(1)
  await load(raw.replace('OID_C','OID_A'))
  assert.match(ship.view(),/数据行 3 · order_id 重复/)
  assert.equal(ship.queue().length,3)
  assert.throws(()=>ship.parse(raw.replace('2018-05-04','2018-02-30')),/1 · dispatch_time/)
  assert.throws(()=>ship.parse(raw.replace('48,1,129','48,0,129')),/1 · items/)
  assert.throws(()=>ship.parse(raw.replace('RJ','ZZ')),/1 · destination/)
  env.english=true
  assert.throws(()=>ship.parse(raw.replace('48,1','8761,1')),/Check record 1 · hours_to_dispatch/)
  assert.match(ship.view(),/4\.44% vs 7\.42%/)
  env.english=false
  // A delayed read must not revive a cleared batch, cross workspaces or overwrite a newer import.
  for(const action of ['clear','restore','replace']){
    await load(raw)
    ship.inspect(1)
    let resolve
    const pending=load(new Promise(r=>{resolve=r}))
    if(action==='replace')await load(raw.replace('OID_A','NEW'))
    else ship[action]()
    resolve(raw)
    await pending
    assert.equal(ship.queue()[0]?.id,action==='replace'?'NEW':undefined)
    assert.equal(ship.snapshot().order[0],3)
  }
  ship.restore({order:[731,48,1,129,25,4,'RJ','SP']})
  assert.equal(ship.snapshot().order[0],3)
  ship.show(1)
  ship.set(field(0),1)
  assert.match(ship.view(),/无复核成本/)
  ship.reset()
  ship.set(field(1),4)
  assert.match(ship.view(),/超过 100%，无法回本/)
  ship.csv()
  assert.equal(saved.rows.filter(r=>r.active).length,1)
  assert.ok(saved.rows[0].active&&saved.rows[0].net<0)
  assert.ok(saved.rows.every(r=>r.currency==='CNY'&&r.hypothetical&&r.cohort==='Olist 2018'))
  console.log('PASS · delivery batch isolation, capacity, policy assumptions and exports')
}
test().catch(e=>{console.error(e);process.exitCode=1})
