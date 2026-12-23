// Called by scripts/industry.py --check with temporary native predictions and SHAP values.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const [key,path]=process.argv.slice(2)
const code=['olist-data','delivery','industry-engine','industry-'+key].map(f=>fs.readFileSync('web/'+f+'.js','utf8')).join('\n;')
const {D,E,m}=vm.runInNewContext(code+'\n;({D:Delivery,E:IndustryEngine,m:risk_'+key+'})',{atob,Math})
const o=key==='olist',width=o?68:m.groups.flat().length,stride=width+4
const a=new Float64Array(Uint8Array.from(fs.readFileSync(path)).buffer)
const shap=o?null:new Float32Array(Uint8Array.from(fs.readFileSync(path+'.shap')).buffer)
const bytes=Buffer.from(m.sequence,'base64')
let nativeError=0,mapError=0,phiError=0
assert.equal(a.length,m.counts[3][0]*stride)
for(let i=0;i<a.length/stride;i++){
 const j=i*stride,x=Float32Array.from(a.subarray(j,j+width))
 const p=o?D.predict(x):E.predict(m,x),k=j+width
 nativeError=Math.max(nativeError,Math.abs(p-a[k]))
 for(const [h,method] of ['raw','platt','isotonic'].entries()){
  const v=E.calibrate(m,p,method)
  mapError=Math.max(mapError,Math.abs(v-a[k+1+h]))
  assert.equal(Math.floor(100*v),bytes[3*i+h]&127,key+' '+i+' '+method+' '+v+' '+a[k+1+h])
 }
 if(shap&&i%101===0){
  const e=E.explain(m,x)
  for(const [f,v] of [...e.phi,e.expected].entries())phiError=Math.max(phiError,Math.abs(v-shap[(i/101)*(width+1)+f]))
 }
}
console.log(key,{nativeError,mapError,phiError})
assert.ok(nativeError<5e-6&&mapError<1e-8&&phiError<1e-5)
