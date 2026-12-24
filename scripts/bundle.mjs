import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read=p=>readFileSync(p,'utf8')
const html=read('web/index.html').replace(/<script src="([\w.-]+)"><\/script>/g,(_,file)=>'<script>\n'+read('web/'+file)+'\n</script>').replace('<link rel="stylesheet" href="desk.css">',()=>'<style>'+read('web/desk.css')+'</style>')
const shared=['field-core','field-data','targeting-core','team-assets','backup-core']
 .map(name=>read('web/'+name+'.js').split('if(typeof module')[0]).join('\n;\n')
const team=[shared,read('worker/image.mjs').replace('export const ImageCodec','const ImageCodec'),
 ...['backup','inbox','recovery','dispatch'].map(key=>read('worker/'+key+'.mjs').replace(/^export function /gm,'function ')),
 read('worker/versions.mjs').replace('export function versionStore','function versionStore'),
 read('worker/team.mjs').replace(/^import .*$/gm,'').replace('export async function teamEndpoint','async function teamEndpoint')].join('\n;\n')
writeFileSync('worker/index.js',read('worker/service.mjs').replace("import {teamEndpoint} from './team.mjs'",()=>team).replace("import Grounding from '../web/grounding.js'",()=>read('web/grounding.js').split("if(typeof module")[0]).replace('/*PAGE*/""',()=>JSON.stringify(html)))
if(process.argv[2])writeFileSync(process.argv[2],html)
