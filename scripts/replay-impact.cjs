// Reuse the shipped timeline, training and ranking code. No external calls.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const file=p=>path.resolve(__dirname,'..',p)
function load(context={}){
 const code=['engine','science','tickets','study','review','study-ui','impact-replay']
  .map(n=>fs.readFileSync(file('web/'+n+'.js'),'utf8')).join('\n;\n')
 return vm.runInNewContext(code+'\n;({ImpactReplay,Review,Study})',context)
}
function run(check){
 const result=load().ImpactReplay.report()
 const data=JSON.stringify(result,null,2)+'\n'
 const dest=file('results/impact.json')
 if(check)assert.equal(fs.readFileSync(dest,'utf8'),data,'Recompute with node scripts/replay-impact.cjs')
 else fs.writeFileSync(dest,data)
 console.log(check?'PASS · equal-budget replay matches committed summary':'Updated results/impact.json')
}
if(require.main===module)run(process.argv.includes('--check'))
module.exports={load,run}
