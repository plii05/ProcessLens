// Run the browser's actual local path against the fixed procurement demo.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const el={value:'',close(){},showModal(){}}
vm.runInNewContext(code+`
const {rows,score,local,hybrid}=PL100
assert.equal(rows.length,100)
assert.equal(new Set(rows.map(r=>r.input.text)).size,100)
assert.equal(holdout100.length,100)
assert.equal(new Set([...rows,...holdout100,...challenge100].map(r=>r.input.text)).size,300)
assert.equal(challenge100.length,100)
for(const r of challenge100){assert.ok(!("expected" in r.input));assert.ok(!Object.values(r.expected).includes(undefined))}
assert.equal(new Set([...rows,...holdout100].map(r=>r.input.text)).size,200)
for(const r of holdout100){assert.ok(!old.includes(r.input.text));assert.ok(!("expected" in r.input))}
const misses=[]
for(const r of rows){
 assert.ok(!old.includes(r.input.text))
 assert.ok(!('expected' in r.input))
 const base=local(r),errors=score(r,base)
 if(errors.length)misses.push([r.id,errors.join('/')])
 assert.deepEqual(score(r,null).join(), 'missing')
 if(r.task!=='explain')assert.equal(score(r,r.expected).length,0)
}
assert.equal(score(rows[99],{hypothesis:'必然',checks:''}).length,3)
console.log('PL100-A local failures',JSON.stringify(misses))
`,{old:require('./ai-cases.json').map(r=>r.text),assert,console,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}})
// Exercise the complete runner with mocked transport and verify no label leakage.
const cache=new Map(),sent=new Set()
const mock=async(url,options)=>{
 const body=JSON.parse(options.body)
 assert.deepEqual(Object.keys(body),['task','input'])
 assert.equal(url,'/api/assist')
 assert.equal(options.headers['X-ProcessLens-Eval'],'PL100-A')
 sent.add(body.input.text)
 return {ok:true,json:async()=>({prediction:{},result:{},warnings:[],elapsedMs:50,apiMs:49})}
}
vm.runInNewContext(code+`
connection={authenticated:true,version:'test',model:'gpt-4.1-mini'}
Study100.run()
`,{console,structuredClone,clearTimeout,document:{querySelector:s=>s==='#study100'?null:el},window:{scrollTo(){}},performance,AbortSignal,fetch:mock,sessionStorage:{setItem:(k,v)=>cache.set(k,v)}}).then(()=>{
 assert.equal(sent.size,100)
 const completed=JSON.parse([...cache.values()][0])
 assert.equal(completed.filter(Boolean).length,100)
 assert.ok(completed.every(r=>r.errors.raw.length))
 console.log('PASS · PL100-A transport and scoring')
})
vm.runInNewContext(code+`
const first=PL100.rows[0],truth=first.expected
const saved={id:first.id,base:PL100.local(first),prediction:{...truth,amount:'wrong'},result:{...truth},errors:{hybrid:[]}}
const reduced=PL100.ablate([saved],PL100.rows)
assert.equal(reduced[0].gained,1)
assert.equal(reduced[1].gained,0)
assert.equal(saved.prediction.amount,'wrong')
assert.equal(PL100.ablate([{...saved,result:null,errors:{hybrid:['missing']}}],PL100.rows)[0].reduced,0)
`,{assert,console,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}})
vm.runInNewContext(code+`
assert.equal(RouteTrial.parse('  olá  \\n  \\n atraso ')[1].text,'atraso')
assert.throws(()=>RouteTrial.parse('a\\n'.repeat(101)))
assert.throws(()=>RouteTrial.parse('x'.repeat(3501)))
`,{assert,console,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}})
