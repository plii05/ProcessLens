#!/usr/bin/env node
// One local CSV in, anonymized aggregate JSON out. Do not echo the file
// name, batch identifiers, values from rejected rows or filesystem errors.
const fs=require('node:fs')
const Impact=require('../web/impact-core.js')
const usage=[
 'node cli/impact.cjs input.csv [--hourly N] [--fixed N] [--margin-pp N] [--independent] [--verified]',
 'node cli/impact.cjs --example    Write a synthetic CSV to stdout',
 'node cli/impact.cjs --help       Show this help',
 '',
 '--hourly N       Assumed value of one hour in the file currency',
 '--fixed N        One-time implementation budget for the observed workload',
 '--margin-pp N    Prespecified acceptable quality drop in percentage points (default 2)',
 '--independent    Attest independence between batch pairs, not between arms',
 '--verified       Attest full scoring against a common independent reference'
].join('\n')
function readFile(path){
 let bytes
 try{
  const stat=fs.statSync(path)
  if(!stat.isFile()||stat.size>Impact.limits.bytes)throw Error()
  bytes=fs.readFileSync(path)
 }catch{
  throw Error('Provide a readable local CSV file up to 5 MB.')
 }
 return bytes.toString('utf8')
}
function run(args){
 const [file,...rest]=args
 if(file==='--help'&&!rest.length)return usage+'\n'
 if(file==='--example'&&!rest.length)return Impact.example()
 if(!file||file.startsWith('-'))throw Error(usage)
 const settings={},numbers=new Map([['--hourly','hourly'],['--fixed','fixed'],['--margin-pp','marginPP']])
 const seen=new Set()
 for(let i=0;i<rest.length;i++){
  const arg=rest[i]
  if(seen.has(arg))throw Error('Specify each option at most once.')
  seen.add(arg)
  if(arg==='--independent'||arg==='--verified')settings[arg.slice(2)]=true
  else if(numbers.has(arg)){
   const raw=rest[++i]
   const pattern=arg==='--margin-pp'?/^\d+(?:\.\d{1,3})?$/:/^\d+(?:\.\d{1,6})?$/
   if(!raw||!pattern.test(raw))throw Error('Provide a nonnegative decimal value for '+arg+'.')
   settings[numbers.get(arg)]=Number(raw)
  }else throw Error('Unknown option. See node cli/impact.cjs --help.')
 }
 const input=Impact.parse(readFile(file),true)
 return JSON.stringify(Impact.evaluate(input,settings,true),null,2)+'\n'
}
if(require.main===module){
 try{process.stdout.write(run(process.argv.slice(2)))}
 catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={run}
