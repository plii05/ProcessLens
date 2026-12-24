const fs=require('node:fs'),http=require('node:http')
const {mine,csv}=require('../web/engine'),Lab=require('../web/lab')
function execute(input,r) {
 if(Buffer.byteLength(input)>8000000)throw Error('CSV too large')
 if(!Lab.completionReady(r))throw Error('Confirm completion events before running this workflow')
 if(!Array.isArray(r.steps)||!['end','hours'].every(k=>r.steps.includes(k))||!r.steps.every(k=>Object.hasOwn(Lab.gates,k))||!Number.isFinite(r.hours)||r.hours<0||!Array.isArray(r.seq)||!r.owners||typeof r.end!=='string')throw Error('Invalid rules')
 const data=mine(csv(input)),rows=Lab.plan(data,{...r,docs:Object.assign(Object.create(null),r.docs||{})})
 const archived=rows.filter(x=>!x.reason).length,inProgress=rows.filter(x=>x.status==='在途').length
 return {summary:{batch:1,generated_at:new Date().toISOString(),total:rows.length,archived,pending:rows.length-archived-inProgress,approved:0,returned:0,...(r.completion?{in_progress:inProgress}:{})},rows}
}
function api(r){
 return http.createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json; charset=utf-8')
 res.setHeader('Cache-Control','no-store')
 if(req.headers.origin||req.headers.host!=='127.0.0.1:8787'||req.method!=='POST'||req.url!=='/run'||req.headers['content-type']?.split(';')[0]!=='text/csv'){res.writeHead(403);return res.end('{}')}
 try{let a=[],n=0;for await(let chunk of req){n+=chunk.length;if(n>8000000)throw Error('CSV too large');a.push(chunk)}
 res.end(JSON.stringify(execute(Buffer.concat(a).toString('utf8'),r)))}catch(e){res.writeHead(400);res.end(JSON.stringify({error:e.message}))}
 })
}
if(require.main===module){
 const r=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),path=process.argv[3]
 if(path==='--serve')api(r).listen(8787,'127.0.0.1',()=>console.log('POST http://127.0.0.1:8787/run'))
 else console.log(JSON.stringify(execute(fs.readFileSync(path,'utf8'),r),null,2))
}
module.exports={execute,api}
