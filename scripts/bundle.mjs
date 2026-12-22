import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read=p=>readFileSync(p,'utf8')
const html=read('web/index.html').replace(/<script src="([\w.-]+)"><\/script>/g,(_,file)=>'<script>\n'+read('web/'+file)+'\n</script>').replace('<link rel="stylesheet" href="desk.css">',()=>'<style>'+read('web/desk.css')+'</style>')
writeFileSync('worker/index.js',read('worker/service.mjs').replace("import Grounding from '../web/grounding.js'",()=>read('web/grounding.js').split("if(typeof module")[0]).replace('/*PAGE*/""',()=>JSON.stringify(html)))
if(process.argv[2])writeFileSync(process.argv[2],html)
