const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const {execute}=require('../cli/runner.cjs')
const {csv,mine,eventMillis}=require('../web/engine.js')
const rules={...require('../examples/rules.json'),end:'A6'}
const web=vm.runInNewContext(['engine','operations'].map(name=>fs.readFileSync('web/'+name+'.js','utf8')).join('\n;')+'\n;({inspectLog,csv,mine})')
const h='case_id,activity,timestamp\r\n'
for(const t of ['2025-02-30T12:00:00Z','2025-02-29T12:00:00Z','2024-04-31T12:00+08:00',
 '2025-13-01T00:00Z','2025-12-31T24:00:00Z','2025-12-31T12:61:00Z',
 '2026-08-12T23:00+02:60','2025-12-31T01:01:62Z','2025-12-31T05:05Z junk']){
 const text=h+'Q,A6,'+t
 assert.equal(web.inspectLog(web.csv(text)).issues.length,1,t)
 assert.throws(()=>mine(csv(text)),/有效编号、活动或时间/)
 assert.throws(()=>execute(text,rules),/有效编号、活动或时间/)
}
const time='2024-02-29T12:00Z'
for(const cell of ['A""6','"A"6','"A6','A6"','A\u00006','A\uFFFD6']){
 const data=h+'Q,'+cell+','+time
 assert.throws(()=>web.csv(data));assert.throws(()=>execute(data,rules))
}
for(const stamp of ['2024-02-29T12:00:00.000Z','2024-03-01T01:00+1300','2024-02-29 05:00-07:00']){
 const text=h+'Q,A6,'+stamp
 assert.equal(web.inspectLog(web.csv(text)).issues.length,0)
 assert.equal(eventMillis(stamp),Date.parse(time))
 assert.equal(execute(text,rules).summary.archived,1)
}
const good='\uFEFF'+h+'Q,"Start, ""A""\r\nitem",2024-02-29T11:00Z\r\nQ,A6,'+time
const rows=csv(good)
assert.equal(rows[0][1],'Start, "A"\r\nitem')
assert.equal(web.mine(rows).list[0].h,1)
assert.equal(execute(good,rules).summary.archived,1)
assert.equal(execute(good.replaceAll('\r\n','\r'),rules).summary.archived,1)
assert.equal(web.inspectLog(web.csv(good+'\r\n,,')).issues.length,1)
assert.throws(()=>execute(good+'\r\n,,',rules))
console.log('PASS · CSV quoting, valid leap days and browser/CLI event timestamp parity')
