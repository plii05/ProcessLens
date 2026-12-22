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
