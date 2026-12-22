// Invoke the shipped scorer on complete vectors, without re-fitting the model.
const fs=require('node:fs'),vm=require('node:vm')
const model=vm.runInNewContext(['olist-data','delivery'].map(p=>fs.readFileSync('web/'+p+'.js','utf8')).join('\n;')+'\nDelivery',{atob})
const buf=fs.readFileSync(0)
if(buf.byteLength%(68*4))throw Error('Incomplete vector')
const arr=new Float32Array(Uint8Array.from(buf).buffer)
const scores=new Float64Array(arr.length/68)
for(let i=0;i<scores.length;i++)scores[i]=model.predict(arr.subarray(i*68,i*68+68))
process.stdout.write(Buffer.from(scores.buffer))
