import http from 'node:http'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {Readable} from 'node:stream'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
execFileSync(process.execPath,['scripts/bundle.mjs'])
const src=readFileSync('worker/index.js')
const app=(await import('data:text/javascript;base64,'+src.toString('base64'))).default
const flag=process.argv.indexOf('--port')
const port=Number(flag>=0?process.argv[flag+1]:process.env.PORT||3911)
const managed=Boolean(process.env.SITES_MANAGED_LINUX_CONTAINER)||flag>=0
let resetAt=0,attempts=0
const LOGIN_LIMIT={limit(){
 if(Date.now()>=resetAt){resetAt=Date.now()+60000;attempts=0}
 return {success:++attempts<=5}
}}
http.createServer(async(req,res)=>{
 try{
 if(!managed&&req.headers.host!=='127.0.0.1:'+port){res.writeHead(403);return res.end()}
 const init={method:req.method,headers:req.headers}
 if(req.method==='POST')Object.assign(init,{body:Readable.toWeb(req),duplex:'half'})
 const response=await app.fetch(new Request('http://'+req.headers.host+req.url,init),managed?{}:{...process.env,LOGIN_LIMIT})
 res.writeHead(response.status,Object.fromEntries(response.headers))
 res.end(Buffer.from(await response.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(port,'127.0.0.1',()=>console.log('ProcessLens at http://127.0.0.1:'+port))
