const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
let active,inspected,file
const policy={method:'platt',threshold:0,cap:1}
const ctx={atob,english:true,document:{querySelector:()=>null},
 head:(a,b)=>a+b,btn:(a,b)=>a+b,table:(a,b)=>a+b,esc:String,
 save:(name,text)=>{file={name,text}},
 Industries:{
  model:()=>active,settings:()=>policy,inspect:row=>{inspected=row},
  example(i){
   const {id,categories}=active
   return {start:'2024-02-2'+(i?6:7)+(id==='scms'?'':'T10:30:15'),
    due:'2024-03-01'+(id==='boston311'?'T00:30:15':''),
    ...id==='olist'?{hours:12.5,items:2,price:100,freight:20,dest:'RJ',origin:'SP'}:
       Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,i?'__OTHER__':v[0]]))}
  },
  score(row){
   const raw=active.id==='olist'?D.predict(D.vector([4,row.hours,row.items,row.price,row.freight,0,row.dest,row.origin])):E.predict(active,E.vector(active,row))
   return {raw,risk:E.calibrate(active,raw,policy.method)}
  }
 }}
const src=name=>fs.readFileSync('web/'+name+'.js','utf8')
const {B,D,E,models}=vm.runInNewContext(
 ['olist-data','delivery','industry-engine','industry-olist','industry-scms','industry-boston311','industry-batch'].map(src).join('\n')+
 '\n'+src('app').match(/^function csvOut.*$/m)[0]+'\n'+src('research').match(/^function exportRecords[^]*?^}/m)[0]+
 '\n;({B:IndustryBatch,D:Delivery,E:IndustryEngine,models:[risk_olist,risk_scms,risk_boston311]})',ctx)
const load=(s,size=s.length)=>B.load({files:[{text:async()=>s,size}]})
async function run(){
 let previous=''
 for(const model of models){
  active=model;B.reset();B.template()
  const text=file.text
  assert.equal(file.name,model.id+'-template.csv')
  if(previous)assert.throws(()=>B.parse(previous),/Switch industry/)
  previous=text
  await load(text)
  const queue=B.queue()
  assert.equal(queue.length,2)
  assert.equal(queue[0].row.id,'CASE-2')
  assert.equal(queue[1].status,'review')
  assert.match(B.view(),/Small sample/)
  B.inspect(0)
  assert.deepEqual({...inspected},{id:'CASE-2',...ctx.Industries.example(1)})
  B.download()
  assert.equal(file.name,model.id+'-queue.csv')
  assert.match(file.text,/raw_risk.*daily_cap/)
  const duplicate=text.replace('CASE-2','CASE-1')
  await load(duplicate)
  assert.match(B.view(),/Previous results retained.*duplicate/)
  assert.equal(B.queue().length,2)
  assert.throws(()=>B.parse(text.replace('CASE-1','=SUM(A1)')),/ID format/)
  assert.throws(()=>B.parse(text+'\n"unterminated'),/Malformed/)
  assert.throws(()=>B.parse(text.replace('"id"','"due"')),/Duplicate/)
  assert.throws(()=>B.parse(text.replace('"due"','"x"')),/Missing/)
  assert.throws(()=>B.parse(text.replace('CASE-1"','CASE-1",42')),/count/)
  if(model.id==='olist'){
   assert.throws(()=>B.parse(text.replace('SP','SP+RJ')),/origin/)
   assert.throws(()=>B.parse(text.replace('12.5','')),/hours/)
  }else{
   assert.throws(()=>B.parse(text.replace('2024-02-27','2024-02-30')),/Dates/)
   assert.throws(()=>B.parse(text.replace('__OTHER__','unrecognized')),/Check record/)
  }
  if(model.id==='scms'){
   const vendor=active.categories.vendor.find(x=>x.includes(','))
   const csv='ID,vendor,due,product,unused,START,country\r\n'+
    'A-1,"'+vendor+'",2024-03-01,__OTHER__,"a ""b""",2024-02-29,__OTHER__'
   assert.equal(B.parse(csv)[0].row.vendor,vendor)
   assert.throws(()=>B.parse(csv.replace('ID','ID,reason,source,subject')),/mixed/)
  }
  const [header,record]=text.split('\r\n')
  assert.throws(()=>B.parse(header+'\n'+(record+'\n').repeat(5001)),/5,000/)
  await load([header,...Array.from({length:25},(_,i)=>record.replace('CASE-1','T'+i))].join('\n'))
  assert.equal(B.queue()[1].status,'overflow')
  assert.match(B.view(),/1–20 \/ 25/)
  B.move(20)
  assert.match(B.view(),/21–25 \/ 25/)
  policy.threshold=100
  assert.equal(B.queue()[0].status,'routine')
  policy.threshold=0
  await load('',2000001)
  assert.match(B.view(),/over 2 MB/)
  const pending=load(text)
  B.clear()
  await pending
  assert.equal(B.queue().length,0)
 }
 assert.equal(B.psi([{raw:0},{raw:1}],[1,0,0,0,0,0,0,0,0,1]),0)
 assert.ok(B.psi([{raw:0}],[0,0,0,0,0,0,0,0,0,10])>0)
 ctx.english=false
 assert.match(B.view(),/批量预测/)
 console.log('Industry CSV templates, batch policies, validation, PSI and exports passed.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
