import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
execFileSync(process.execPath,['scripts/bundle.mjs'])
const source=readFileSync('worker/index.js')
const worker=(await import('data:text/javascript;base64,'+source.toString('base64'))).default
const endpoint='https://example.invalid/api/assist'
let attempts=0
const password='Workspace.测试!123'
const env={OPENAI_API_KEY:'fake-test-key',PROCESSLENS_PASSWORD:password,LOGIN_LIMIT:{limit:()=>({success:++attempts<=5})}}
const origin=new URL(endpoint).origin
const get=async(e=env,cookie='')=>(await worker.fetch(new Request(endpoint,{headers:{cookie}}),e)).json()
const post=(path,body={},headers={})=>worker.fetch(new Request(origin+'/api/'+path,{method:'POST',
 headers:{origin,'content-type':'application/json','x-processlens':'1',...headers},body:JSON.stringify(body)}),env)
globalThis.fetch=async()=>assert.fail('unexpected upstream call')
assert.equal((await get()).version,JSON.parse(readFileSync('package.json','utf8')).version)
for(const [override,issue] of [
 [{OPENAI_API_KEY:' '},'KEY_MISSING'],[{PROCESSLENS_PASSWORD:''},'PASSWORD_MISSING'],
 [{PROCESSLENS_PASSWORD:'short'},'PASSWORD_INVALID'],[{PROCESSLENS_PASSWORD:'sk-'+password},'PASSWORD_INVALID'],
 [{OPENAI_API_KEY:password},'PASSWORD_INVALID'],[{PROCESSLENS_LOCAL_ONLY:'1'},'LOCAL_ONLY'],[{LOGIN_LIMIT:null},'LIMIT_MISSING']
]){
 const data=await get({...env,...override})
 assert.equal(data.issue,issue)
 assert.equal(data.configured,false)
 assert.ok(!JSON.stringify(data).includes(password))
}
const html=await (await worker.fetch(new Request(origin),env)).text()
assert.ok(html.includes('aiPassword')&&!html.includes(password)&&!html.includes(env.OPENAI_API_KEY))
assert.equal((await post('assist',{},{authorization:'Bearer '+env.OPENAI_API_KEY})).status,401)
assert.equal((await post('login',{password},{origin:'https://other.invalid'})).status,403)
assert.equal((await post('login',{password:'wrong'})).status,401)
const res=await post('login',{password})
assert.equal(res.status,200)
const header=res.headers.get('set-cookie')
for(const item of ['__Host-','HttpOnly','Secure','SameSite=Strict','Max-Age=604800'])assert.ok(header.includes(item))
const cookie=header.split(';')[0]
assert.equal((await get(env,cookie)).authenticated,true)
assert.equal((await get(env,cookie+'x')).authenticated,false)
assert.equal((await get({...env,PROCESSLENS_PASSWORD:password+'2'},cookie)).authenticated,false)
const now=Date.now
Date.now=()=>now()+604801000
assert.equal((await get(env,cookie)).authenticated,false)
Date.now=now
assert.match((await post('logout')).headers.get('set-cookie'),/Max-Age=0/)
for(let i=0;i<3;i++)assert.equal((await post('login')).status,401)
assert.equal((await post('login',{password})).status,429)
console.log('PASS · password, same-origin login, session lifetime, rotation, logout and throttling')
