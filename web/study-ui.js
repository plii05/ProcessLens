// Small, shared presentation helpers for local model and intervention studies.
const StudyUI=(()=>{
 const tr=(zh,en)=>english?en:zh
 const number=(v,d=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—'
 const fixed=(v,d=4)=>Number.isFinite(v)?v.toFixed(d):'—'
 const rate=(v,d=2)=>Number.isFinite(v)?(100*v).toFixed(d)+'%':'—'
 const points=v=>Number.isFinite(v)?(v>0?'+':'')+(v*100).toFixed(2)+tr(' 个百分点',' pp'):'—'
 const money=v=>Number.isFinite(v)?'¥ '+number(v,2):'—'
 const domains={boston311:'Boston 311',olist:'Olist',scms:'SCMS'}
 const stamp=s=>esc(s.slice(0,19).replace('T',' '))+' UTC'
 const title=(t,lead,actions='')=>'<div class="row studyTitle"><div><h1>'+t+'</h1><p>'+lead+'</p></div><div class="row">'+actions+'</div></div>'
 const stats=items=>'<div class="studyStats">'+items.map(([k,v,h])=>'<div><small>'+k+'</small><strong>'+v+'</strong>'+(h?'<small>'+h+'</small>':'')+'</div>').join('')+'</div>'
 const note=(s,warn=false)=>s?'<p class="'+(warn?'riskWarn':'studyNote')+'" role="status">'+s+'</p>':''
 const original=v=>'<span data-original>'+esc(v)+'</span>'
 const box=(k,v,tone='')=>'<div class="studyBox '+tone+'"><b>'+k+'</b><p>'+v+'</p></div>'
 const section=(k,body,actions='')=>'<section class="studyCard">'+head(k,actions)+body+'</section>'
 return {tr,number,fixed,rate,points,money,domains,stamp,title,stats,note,original,box,section}
})()
