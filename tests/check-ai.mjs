import assert from 'node:assert/strict'
import service from '../worker/service.mjs'
import scenariosModule from '../web/scenarios.js'
import engine from '../web/engine.js'
import lab from '../web/lab.js'
const {scenarios,makeCases,plainRules,scenarioRules}=scenariosModule
for(const s of scenarios){
 const d=engine.mine(makeCases(s))
 assert.equal(d.list.length,s.count||120)
 const r={...scenarioRules(s),end:s.seq.at(-1),steps:['end','hours','block'],hours:s.hours,owners:{},docs:{}}
 const planned=lab.plan(d,r)
 assert.ok(planned.some(x=>!x.reason)&&planned.some(x=>x.reason))
 if(!s.count)assert.ok(planned.filter((x,i)=>(i+1)%11===0).every(x=>x.reason.includes('末节点')))
 console.log(s.title,planned.filter(x=>!x.reason).length)
}
const x={text:'36 小时，超时分派给物流组',current:{hours:48,end:'完成入库',repeat:true,standard:false,material:false,team:'运营组'},activities:['完成入库']}
const flow=plainRules(x.text,x.current,x.activities)
assert.equal(flow.hours,36)
assert.equal(flow.team,'物流组')
assert.equal(plainRules('自动付款',x.current,x.activities).clarify,true)
const origin='https://example.invalid'
const key='mock-only'
const access='a'.repeat(40)
const headers={'origin':origin,'x-processlens':'1','content-type':'application/json'}
const login=await service.fetch(new Request(origin+'/api/login',{method:'POST',headers,body:JSON.stringify({password:access})}),{OPENAI_API_KEY:key,PROCESSLENS_PASSWORD:access,LOGIN_LIMIT:{limit:()=>({success:true})}})
assert.equal(login.status,200)
headers.cookie=login.headers.get('set-cookie').split(';')[0]
const call=(task,input,env={OPENAI_API_KEY:key,PROCESSLENS_PASSWORD:access,LOGIN_LIMIT:{limit:()=>({success:true})}},h=headers)=>service.fetch(new Request(origin+'/api/assist',{method:'POST',headers:h,body:JSON.stringify({task,input})}),env)
assert.equal((await call('flow',x,{})).status,503)
assert.equal((await call('flow',x,{}, {...headers,origin:'https://other.invalid'})).status,403)
assert.equal((await call('flow',{text:'x'.repeat(20000)})).status,413)
assert.equal((await call('unknown',x)).status,400)
const get=await service.fetch(new Request(origin+'/api/assist'),{OPENAI_API_KEY:key,PROCESSLENS_PASSWORD:access,LOGIN_LIMIT:{limit:()=>({success:true})}})
assert.ok(!(await get.text()).includes(key))
let result,calls=0
globalThis.fetch=async(url,init)=>{
 calls++
 assert.equal(url,'https://api.openai.com/v1/responses')
 assert.equal(init.redirect,"manual")
 const request=JSON.parse(init.body)
 assert.equal(request.store,false)
 assert.equal(request.text.format.strict,true)
 assert.ok(!init.body.includes(key))
 if(result===null)return new Response('private upstream response',{status:429})
 return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}],usage:{total_tokens:99}})
}
result=flow
assert.deepEqual((await (await call('flow',x)).json()).result,flow)
result={...flow,end:'未知步骤'}
assert.equal((await call('flow',x)).status,422)
result={...flow,extra:'bad'}
assert.equal((await call('flow',x)).status,422)
result={team:'物流组',reference:'AB-2',date:'',amount:'8 元',risk:true,evidence:'延迟',summary:'延迟'}
const doc={text:'AB-2 物流延迟 8 元'}
assert.equal((await call('document',doc)).status,200)
result={...result,amount:'80 元'}
const pair=await (await call('document',doc,undefined,{...headers,'x-processlens-eval':'PL100-A'})).json()
assert.equal(pair.prediction.amount,'80 元')
assert.equal(pair.result.amount,'8 元')
const guarded=await (await call('document',doc)).json()
assert.equal(guarded.result.amount,'8 元')
assert.ok(guarded.warnings.length)
result={hypothesis:'80个环节效率低下',checks:'检查时间段'}
const checked=await (await call('explain',{text:'说明',cases:240,deviations:80,repeat:40,avgHours:37.5,topGaps:[],contributions:[]})).json()
assert.match(checked.result.summary,/偏离参考路径 80 笔/)
assert.ok(checked.warnings.length)
assert.doesNotMatch(checked.result.hypothesis,/效率低下/)
result={hypothesis:'物流未导致延迟',checks:'比较两组工作日和非工作日等待时长'}
const causal=await (await call('explain',{text:'能确定根因吗？',cases:240,deviations:80,repeat:40,avgHours:37.5,topGaps:[],contributions:[]})).json()
assert.match(causal.result.hypothesis,/无法确认或排除/)
assert.equal(causal.result.checks,result.checks)
result=null
const err=await call('flow',x)
assert.equal(err.status,502)
assert.ok(!(await err.text()).includes('upstream'))
assert.equal(calls,9)
console.log('PASS · templates, local parser, mocked Responses API, schema, evidence & errors')

const warnings=[],warn=console.warn,originalTimer=globalThis.setTimeout
console.warn=event=>warnings.push(JSON.parse(event))
const sentinel='private-do-not-log'
const output=text=>Response.json({status:'completed',output:[{content:[{type:'output_text',text}]}]})
const cases=[
 ['CONNECT',502,()=>{throw new TypeError(sentinel)}],
 ['REDIRECT',502,()=>new Response(null,{status:302,headers:{location:'https://example.invalid'}})],
 ['UPSTREAM_401',502,()=>new Response(sentinel,{status:401})],
 ['READ',502,()=>({ok:true,status:200,text:async()=>{throw Error(sentinel)}})],
 ['RESPONSE_JSON',502,()=>new Response(sentinel)],
 ['RESPONSE_SHAPE',422,()=>Response.json({status:'completed'})],
 ['INCOMPLETE',422,()=>Response.json({status:'incomplete'})],
 ['EMPTY_OUTPUT',422,()=>output('')],
 ['REFUSAL',422,()=>Response.json({status:'completed',output:[{content:[{type:'refusal'}]}]})],
 ['RESULT_JSON',422,()=>output(sentinel)],
 ['VALIDATION',422,()=>output('{}')],
 ['TIMEOUT',504,(_,init)=>new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(Error(sentinel))))]
]
try{
 for(const [code,status,respond] of cases){
  let count=0
  globalThis.fetch=async(url,init)=>{
   count++
   if(init.redirect!=='manual')throw Error('Incompatible Workers redirect mode')
   return respond(url,init)
  }
  if(code==='TIMEOUT')globalThis.setTimeout=(fn,ms,...args)=>originalTimer(fn,ms===60000?1:ms,...args)
  const response=await call('flow',{...x,text:sentinel})
  const body=await response.json(),log=warnings.at(-1)
  assert.equal(count,1)
  assert.equal(response.status,status)
  assert.equal(body.code,code)
  assert.equal(log.id,body.id)
  assert.equal(log.code,code)
  for(const secret of [sentinel,key,access])assert.ok(!JSON.stringify([body,log]).includes(secret))
 }
 assert.equal(warnings.length,cases.length)
}finally{console.warn=warn;globalThis.setTimeout=originalTimer}
console.log('PASS · 12 model failure paths, manual redirects, no retries and redacted logs')
globalThis.fetch=async()=>output(JSON.stringify({team:'运营组',secondary:'',risk:false,summary:'服务'}))
const reply=await (await call('support',{text:'Não recebi'},undefined,{...headers,'x-processlens-eval':'routing'})).json()
assert.equal(reply.prediction.team,'运营组')
assert.equal(reply.result.team,'物流组')
assert.equal(reply.result.risk,true)
