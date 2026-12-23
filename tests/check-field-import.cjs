const assert=require('node:assert/strict')
const {parse,example}=require('../web/field-import.js')
const {evaluate}=require('../web/field-core.js')

const units=parse(example('rows')),totals=parse(example('summary'))
assert.deepEqual({...units,mode:'summary'},totals)
assert.equal(units.mode,'rows')
assert.equal(units.control,'A')
assert(units.randomized)
assert.equal(units.currency,'CNY')
assert.deepEqual(units.arms.map(r=>[r.id,r.n,r.events,r.weight,r.fixed]),[
 ['A',600,120,2,0],['B',300,96,1,50],['C',300,30,1,20]
])
const result=evaluate(units)
assert.equal(result.srm.status,'ok')
assert.deepEqual(result.comparisons.map(c=>[c.net,c.verdict]),[[730,'positive'],[-1520,'negative']])

// Column order, UTF-8 BOM, locale-specific names, escaped quotes, quoted newlines,
// blank records, a non-first control and no disclosure of unit identifiers.
const quoted=parse('\ufeff NOTE,ID,Arm,control,OUTCOME,direction\r\n'+
 '"extra\r\nline","case,42","一组,人工",0,0,lower\r\n\r\n'+
 'x,case-43,"二组""提醒",1,1,lower\r\n'+
 'x,case-44,"一组,人工",0,,lower')
assert.equal(quoted.control,'二组"提醒')
assert.equal(quoted.randomized,false)
assert.equal(quoted.currency,'')
assert.equal(quoted.arms[0].id,'一组,人工')
assert(!JSON.stringify(quoted).includes('case'))
assert.deepEqual(evaluate(quoted).comparisons[0].bounds,[.5,1])
const plain=parse('id,arm,outcome\n1,T,0\n2,C,1')
assert.equal(plain.control,'T')
assert.equal(plain.direction,'higher')
assert(plain.arms.every(g=>['revenue','cogs','cost','loss','fixed','weight'].every(k=>g[k]===null)))

const partial=parse('id,arm,outcome,revenue,cost,fixed,currency,weight\n'+
 'a,A,1,0.1,,0,eur,0.5\nb,A,1,0.20,3,,EUR,.5\nc,B,0,,0,8,EUR,0.5\nd,B,1,9,0,8,EUR,.5')
assert.deepEqual(partial.arms.map(g=>[g.revenue,g.cost,g.fixed]),[[.3,null,0],[null,0,8]])
assert.equal(evaluate(partial).comparisons[0].net,null)

const onlyMoney=parse('arm,n,events,missing,revenue,direction,currency\nA,10,,0,20,money,USD\nB,5,,0,15,money,USD')
assert.equal(onlyMoney.arms[0].events,null)
assert.equal(evaluate(onlyMoney).comparisons[0].revenue,1)
const moneyRows=parse('id,arm,outcome,revenue,direction,currency\n1,X,,2,money,EUR\n2,Y,,1,money,EUR')
assert(moneyRows.arms.every(g=>g.events===null&&g.missing===0))
assert.equal(evaluate(moneyRows).comparisons[0].delta,null)

// Every import starts fresh. Reject malformed and ambiguous inputs before exposing any result.
const invalid=(text,pattern)=>assert.throws(()=>parse(text,true),pattern)
const header='id,arm,outcome'
for(const bad of [null,'',header,header+'\n0,A,1','id,arm,outcome,ARM\n1,A,0,B',
 'arm,id,outcome,n,events,missing','id,arm','arm,n,events','arm,n,events,missing,outcome',
 header+'\n1,A,0\n1,B,0',header+'\n1,A,0\n2,B,0,',header+'\n1,A,0\n,B,0',
 header+'\n1,A,1\n2,B,"0',header+'\n1,A,1\n2,"B"x,0',header+'\n1,A,1\n2,B",0',
 header+'\n1,A,1\n2,B\x00,0',header+'\n1,A,1\n2,\uFFFD,0',
 ...['=x','<script>','x\u202e','a'.repeat(81),'','@A'].map(v=>header+'\n1,A,1\n2,'+v+',0')
])invalid(bad)
for(const x of ['yes','NA','01','true','-1','1e0','1.0','+1','2'])invalid(header+'\n1,A,0\n2,B,'+x,/outcome/)
for(const [key,a,b] of [
 ['weight','1',''],['weight','1','0'],['weight','1e-8','1'],['weight','1','-1'],['weight','1','NaN'],
 ['weight','1','0.000000001'],['weight','1','1000000001'],['control','1','1'],['control','0','0'],
 ['control','yes','0'],['randomized','1','0'],['randomized','0','true'],['direction','lower','higher'],
 ['direction','up','up'],['direction','money','money'],['currency','HKD','CNY'],['currency','Y','Y']
])invalid(header+','+key+'\n1,A,0,'+a+'\n2,B,1,'+b)
for(const key of ['weight','control','fixed'])invalid(header+','+key+',currency\n1,A,1,1,USD\n2,A,0,0,USD\n3,B,0,1,USD')
for(const x of ['1,000','-10','1e4','0.001','123.','+1','1000000000000.01','Infinity','3元'])
 invalid(header+',currency,revenue\n1,A,1,CNY,0\n2,B,1,CNY,"'+x+'"',/revenue/)
invalid(header+',cost\n1,A,0,0\n2,B,0,0',/currency/)
invalid(header+',cost,currency\n1,A,0,1000000000000,GBP\n2,A,0,0.01,GBP\n3,B,1,1,GBP',/cost/)
const summary='arm,n,events,missing\nA,4,0,0\n'
for(const tail of ['A,5,1,0','B,0,0,0','B,5,-1,0','B,1.0,1,0','B,8,7,2','B,1000000000,1,0','B,5,0,','B,5,,0'])invalid(summary+tail)
invalid('arm,n,events,missing,direction,revenue,currency\nA,1,,0,money,1,EUR\nB,1,,1,money,2,EUR')
invalid(summary+Array.from({length:12},(_,i)=>'T'+i+',1,0,0').join('\n'),/12/)
assert.throws(()=>parse(header+'\n1,A,0\n1,B,0'),/第 2 条数据.*重复/)
invalid(header+'\n1,A,0\n1,B,0',/Record 2.*duplicate/)
invalid('中'.repeat(6666667),/20 MB/)

// Capacity and integer-cent aggregation at the production import limit.
const large=[header+',currency,revenue']
for(let i=0;i<150000;i++)large.push(i+','+(i%2?'A':'B')+',1,USD,0.01')
const csv=large.join('\n')
assert.deepEqual(parse(csv).arms.map(g=>[g.n,g.revenue]),[[75000,750],[75000,750]])
invalid(csv+'\n150000,A,1,USD,0.01',/150,000/)
console.log('PASS · field CSV, external assignments, missing amounts, templates and size limits')
