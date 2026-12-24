// Pure planning logic shared by the workbench and regression tests.
function riskSignal(text){
 return text.match(/破损|差异|不合格|丢失|错误|缺失|过期|不全|超时|未到货|延误|延迟|未完成|不符|异常|投诉|损坏|未解决|风险|damaged|missing|error|failed|delay|defect|expired/i)?.[0]||''
}
const Planner = (() => {
  const classifier = typeof module === 'undefined' ? Lab : require('./lab')
  function prepare(data, rules, samples, text, threshold) {
    if (!Number.isFinite(threshold)||threshold<.16||threshold>1) throw Error('相似度请填写 16 至 100')
    const ids = new Set(data.list.map(x => x.id))
    const lines = text.split(/\r?\n/).filter(s => s.trim())
    if (!lines.length || lines.length > 200) throw Error('请填写 1 到 200 行材料')
    const seen = new Set()
    const docs = Object.assign(Object.create(null), rules.docs)
    const holds=Object.assign(Object.create(null),rules.holds)
    const evidence = lines.map((line,i) => {
      const split = line.indexOf('|')
      const id = line.slice(0, split).trim()
      const note = line.slice(split + 1).trim()
      if (split < 1 || !note || note.length > 1000 || !ids.has(id))
        throw Error('第 '+(i+1)+' 行的编号或正文无效，请用现有编号和 1–1000 字正文')
      if (seen.has(id)) throw Error('同一批次请勿重复提交编号 '+id)
      seen.add(id)
      const {team,score,scores} = classifier.classify(note,samples)
      const flag=riskSignal(note)
      if(flag)holds[id]=flag
      const locked = Object.hasOwn(docs,id)
      const review = team==='人工分拣'||score<threshold
      if (!locked) docs[id] = review ? '人工分拣' : team
      return {id,score,flag:holds[id]||'',next:scores[1].score,team:docs[id],action:locked?'保留原分派':review?'人工确认':'自动分派'}
    })
    // A material assignment never waives another check.
    const next = {...rules,docs,holds,steps:[...new Set([...rules.steps,'doc'])]}
    const rows = typeof buildBatch==="function"?buildBatch(data,next,run):classifier.plan(data,next)
    const byId = new Map(rows.map(x => [x.id,x]))
    const selected = evidence.map(x=>({...x,status:byId.get(x.id).status,reason:byId.get(x.id).reason}))
    return {next,selected,total:rows.length,held:rows.filter(x=>x.first==='completion').length,auto:rows.filter(x=>!x.reason).length,
            assigned:selected.filter(x=>x.action==='自动分派').length,
            manual:selected.filter(x=>x.action==='人工确认').length}
  }
  return {prepare}
})()
if(typeof module!=='undefined')module.exports=Planner
