// Deterministic browser transport tests. No login or network required.
const assert=require('node:assert/strict')
const TeamLive=require('../web/team-live.js')
class Socket{
 static all=[]
 constructor(url){this.url=url;Socket.all.push(this)}
 send(value){this.last=value}
 close(){this.closed=true}
 receive(type,opts={}){
  this.onmessage({data:JSON.stringify({type,room:'r',actor:'a',online:2,onlineIds:['a','b'],...opts})})
 }
}
const jobs=new Map(),listeners=new Map()
let serial=0
const host={
 WebSocket:Socket,navigator:{onLine:true},location:{protocol:'https:',host:'example.invalid'},
 setTimeout(fn,ms){jobs.set(++serial,{fn,ms});return serial},
 clearTimeout(id){jobs.delete(id)},
 addEventListener(k,fn){listeners.set(k,fn)},
 removeEventListener(k,fn){assert.equal(listeners.get(k),fn);listeners.delete(k)}
}
host.document={...host,hidden:false}
function advance(ms){
 const [n,job]=[...jobs].find(([n,j])=>Math.floor(j.ms/1000)===ms/1000)||[]
 assert(job,'Missing timer '+ms);jobs.delete(n);job.fn()
}
const states=[],signals=[]
const start=local=>TeamLive.connect({actor:'a',room:'r',local,signal:s=>signals.push(s),status:(...s)=>states.push(s)},host)
const stop=start(false)
const first=Socket.all[0]
assert.equal(first.url,'wss://example.invalid/api/team/live')
first.receive('ready')
assert.deepEqual(states.at(-1),['live',2,['a','b']])
first.receive('presence')
assert.deepEqual(signals,['ready'])
advance(45000)
assert.equal(first.last,'ping')
first.onmessage({data:'pong'})
first.receive('change')
assert.equal(signals.at(-1),'change')
first.onclose({code:1006})
assert.equal(states.at(-1)[0],'poll')
advance(15000)
advance(1000)
const second=Socket.all.at(-1)
assert.notEqual(first,second)
second.receive('ready')
first.receive('change')
assert.equal(signals.at(-1),'ready')
second.receive('change',{actor:'different'})
assert.equal(signals.at(-1),'context')
assert(second.closed)
host.navigator.onLine=false;listeners.get('offline')()
assert.equal(states.at(-1)[0],'offline')
host.navigator.onLine=true;listeners.get('online')()
const third=Socket.all.at(-1)
third.receive('ready');third.onclose({code:4403})
assert.equal(signals.at(-1),'role')
advance(1000)
Socket.all.at(-1).onclose({code:4401})
assert.equal(signals.at(-1),'expired')
stop()
assert.equal(listeners.size+jobs.size,0)
const sockets=Socket.all.length
const stopLocal=start(true)
advance(4000)
assert.equal(Socket.all.length,sockets)
assert.equal(states.at(-1)[0],'poll')
stopLocal()
assert.equal(listeners.size+jobs.size,0)
console.log('PASS · browser transport, presence, heartbeat, loss, polling, reconnect, wrong audience and teardown')
