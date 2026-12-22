// Run the browser's actual local path against the fixed procurement demo.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const code=[...fs.readFileSync('web/index.html','utf8').matchAll(/<script src="([^"]+)"/g)]
 .map(m=>fs.readFileSync('web/'+m[1],'utf8').replace(/^boot\(\)$/m,'')).join('\n;\n')
const el={value:'',close(){},showModal(){}}
const cases=require('./ai-cases.json')
vm.runInNewContext(code+`
restoreDemo()
for(const row of cases){
 modeAI=row.mode;aiText=row.text
 const input=aiInput(),out=localAI(input)
 const actual=row.mode==='explain'?{...input,topGap:input.topGaps[0].avgHours}:out
 for(const [k,v] of Object.entries(row.expected))if(k!=='causalClaim')assert.equal(actual[k],v,row.id+' '+k)
 if(row.mode==='explain')assert.match(out.hypothesis,/可能|无法判断/)
 console.log(row.id,JSON.stringify(out))
}
`,{cases,assert,console,structuredClone,clearTimeout,document:{querySelector:()=>el},window:{scrollTo(){}}})
