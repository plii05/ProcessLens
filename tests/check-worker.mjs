import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
execFileSync(process.execPath,['scripts/bundle.mjs'])
const source=readFileSync('worker/index.js')
const worker=(await import('data:text/javascript;base64,'+source.toString('base64'))).default
const endpoint='https://example.invalid/api/assist'
const env={OPENAI_API_KEY:'fake-test-key',PROCESSLENS_ACCESS_TOKEN:'z'.repeat(40)}
const get=async e=>(await worker.fetch(new Request(endpoint),e)).json()
assert.equal((await get(env)).configured,true)
for(const e of [{},{OPENAI_API_KEY:'mock'},{...env,PROCESSLENS_LOCAL_ONLY:'1'},{...env,PROCESSLENS_ACCESS_TOKEN:'weak'}])
 assert.equal((await get(e)).configured,false)
for(const authorization of ['', 'Bearer wrong']){
 const res=await worker.fetch(new Request(endpoint,{method:'POST',headers:{authorization,origin:new URL(endpoint).origin,'content-type':'application/json','x-processlens':'1'},body:'{}'}),env)
 assert.equal(res.status,401)
}
const html=await (await worker.fetch(new Request(new URL(endpoint).origin),env)).text()
assert.ok(html.includes('detectAI()')&&html.includes('aiAccess'))
for(const value of Object.values(env))assert.ok(!html.includes(value))
console.log('PASS · bundled worker opt-in, access controls and secret isolation')
const token=env.PROCESSLENS_ACCESS_TOKEN
for(const [override,issue] of [
 [{OPENAI_API_KEY:' '},'KEY_MISSING'],[{PROCESSLENS_ACCESS_TOKEN:''},'ACCESS_MISSING'],
 [{PROCESSLENS_ACCESS_TOKEN:'x'.repeat(31)},'ACCESS_INVALID'],[{PROCESSLENS_ACCESS_TOKEN:'sk-'+token},'ACCESS_INVALID'],
 [{OPENAI_API_KEY:token},'ACCESS_INVALID'],[{PROCESSLENS_LOCAL_ONLY:'1'},'LOCAL_ONLY']
]){
 const data=await get({...env,...override})
 assert.equal(data.issue,issue)
 assert.equal(data.configured,false)
 assert.ok(!JSON.stringify(data).includes(token))
}
let calls=0
globalThis.fetch=async()=>{calls++;throw Error('unexpected upstream call')}
for(const [code,status] of [[token,200],['x'.repeat(40),401]]){
 const response=await worker.fetch(new Request(endpoint,{method:'POST',headers:{
  authorization:'Bearer '+code,origin:new URL(endpoint).origin,'content-type':'application/json',
  'x-processlens':'1','x-processlens-check':'access'
 }}),{...env,PROCESSLENS_ACCESS_TOKEN:' '+token+'\n'})
 assert.equal(response.status,status)
 if(status===200)assert.deepEqual(await response.json(),{verified:true})
}
assert.equal(calls,0)
console.log('PASS · setup categories and access-only verification without upstream requests')
