// Only change signals and presence travel over the socket. The authenticated
// HTTP endpoint is the source of truth, including after every reconnect.
const TeamLive=(()=>{
 function connect({room,actor,local,signal,status},host=globalThis){
  const doc=host.document
  if(!host.addEventListener||!doc?.addEventListener)return ()=>{}
  let active=true,ws=null,retry,tick,watch,attempts=0,last=0,connected=false
  const canStream=!local&&host.location.protocol==='https:'&&!!host.WebSocket
  const now=()=>Date.now()
  function drop(){
   const old=ws
   ws=null;connected=false
   host.clearTimeout(watch)
   try{old?.close(1000,'Leaving')}catch{}
  }
  function poll(){
   host.clearTimeout(tick)
   tick=host.setTimeout(()=>{
    if(!active)return
    if(!doc.hidden&&host.navigator?.onLine!==false)signal()
    poll()
   },connected?120000:local?4000:15000)
  }
  function reconnect(){
   drop()
   if(!active)return
   host.clearTimeout(retry)
   const offline=host.navigator?.onLine===false
   status(offline?'offline':'poll')
   poll()
   if(!canStream||offline)return
   const wait=Math.min(30000,1000*2**Math.min(attempts++,5))
   retry=host.setTimeout(open,wait+Math.floor(500*Math.random()))
  }
  function open(){
   if(!active||ws)return
   if(!canStream||host.navigator?.onLine===false)return reconnect()
   let s
   try{s=ws=new host.WebSocket('wss://'+host.location.host+'/api/team/live')}
   catch{return reconnect()}
   status(attempts?'poll':'connecting')
   watch=host.setTimeout(()=>{if(s===ws)reconnect()},12500)
   function heartbeat(){
    if(s!==ws||!active)return
    if(now()-last>100000)return reconnect()
    try{s.send('ping')}catch{return reconnect()}
    watch=host.setTimeout(heartbeat,45000)
   }
   s.onmessage=e=>{
    if(s!==ws||!active)return
    if(e.data==='pong'){last=now();return}
    let m
    try{m=JSON.parse(e.data)}catch{return}
    if(!m||!['ready','change','presence'].includes(m.type))return
    if(m.room!==room||m.actor!==actor){
     drop();signal('context');return
    }
    last=now()
    if(m.type==='ready'){
     connected=true;attempts=0
     host.clearTimeout(watch)
     watch=host.setTimeout(heartbeat,45000)
     poll()
    }
    if(!connected)return
    status('live',Number.isSafeInteger(m.online)?m.online:0,Array.isArray(m.onlineIds)?m.onlineIds:[])
    if(m.type!=='presence')signal(m.type)
   }
   s.onclose=e=>{
    if(!active||s!==ws)return
    reconnect()
    signal(e.code===4401?'expired':e.code===4403?'role':'reconnect')
   }
   s.onerror=()=>{if(active&&s===ws){reconnect();signal('reconnect')}}
  }
  function resume(){
   if(!active||doc.hidden)return
   if(connected&&now()-last>100000)drop()
   if(!ws){host.clearTimeout(retry);open()}
   signal('resume')
  }
  function suspend(){drop();host.clearTimeout(retry);host.clearTimeout(tick)}
  const events=[[host,'online',resume],[host,'offline',reconnect],[host,'focus',resume],
   [doc,'visibilitychange',resume],[host,'pagehide',suspend],[host,'pageshow',resume]]
  for(const [el,name,fn] of events)el.addEventListener(name,fn)
  poll();open()
  return ()=>{
   active=false;suspend()
   for(const [el,name,fn] of events)el.removeEventListener(name,fn)
  }
 }
 return {connect}
})()
if(typeof module!=='undefined')module.exports=TeamLive
