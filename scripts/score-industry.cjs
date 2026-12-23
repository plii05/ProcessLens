// Score the supplied feature matrix with exactly the scorer used by the workbench.
const fs=require('node:fs'),vm=require('node:vm')
const E=vm.runInNewContext(fs.readFileSync('web/industry-engine.js','utf8')+'\nIndustryEngine',{Math})
const m=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),width=m.groups.flat().length
const a=new Float32Array(Uint8Array.from(fs.readFileSync(0)).buffer)
if(a.length%width)throw Error('Invalid row width')
const result=new Float64Array(a.length/width)
for(let i=0;i<result.length;i++)result[i]=E.predict(m,a.subarray(i*width,(i+1)*width))
process.stdout.write(Buffer.from(result.buffer))
