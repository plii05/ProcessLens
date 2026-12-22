const fs=require('node:fs'),crypto=require('node:crypto')
const raw=fs.readFileSync('data/helpdesk.csv')
if(crypto.createHash('sha256').update(raw).digest('hex')!=='1306e06414481a1debd845ea760b5ce8331d087ddc67d7f7ec300b4bea3f41b7')throw Error('Unexpected source')
const entries=raw.toString().trim().split('\n').slice(1).map(row=>{
 const [id,a,time]=row.split(',')
 return [+id,+a,Date.parse(time.replace(' ','T')+'Z')/1000]
})
fs.writeFileSync('web/tickets.js','const ticketData='+JSON.stringify(entries)+'\n')
fs.appendFileSync('web/tickets.js','const helpLicense='+JSON.stringify(fs.readFileSync('data/LICENSE-Helpdesk.txt','utf8'))+'\n')
