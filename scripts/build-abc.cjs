// Self-contained session, using the same engine and UI as the workbench.
const fs=require('node:fs'),path=require('node:path')
function build(){
 const read=k=>fs.readFileSync(path.resolve(__dirname,'../web',k),'utf8')
 const scripts=['engine','study-ui','impact-abc'].map(k=>read(k+'.js')).join('\n;\n')
 const css=read('desk.css').split('/* Paired, operator-timed decisions */').at(-1)
 return read('abc-offline.html').replace('/* STYLES */',()=>css).replace('/* CODE */',()=>scripts)
}
if(require.main===module){
 const dest=process.argv[2]||'dist/ProcessLens-ABC-v2.9.1.html'
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 fs.writeFileSync(dest,build())
 console.log(dest)
}
module.exports=build
