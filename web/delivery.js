// XGBoost logistic inference. Evaluate the Shapley game separately for each leaf.
// Unknown splits follow cover proportions. Repeated splits share the same player.
const Delivery=(()=>{
 const {trees,states,base,groups}=olistData
 const sigmoid=x=>1/(1+Math.exp(-x))
 function vector([left,hours,items,price,freight,weekday,dest,origin]){
  const sellers=origin.split('+')
  if(![left,hours,items,price,freight,weekday].every(x=>Number.isFinite(x)&&x>=0)||
     ![left,items,weekday].every(Number.isInteger)||!items||weekday>6||!states.includes(dest)||
     sellers.length>items||!sellers.every(s=>states.includes(s)))throw Error('Invalid shipment')
  return Float32Array.from([left,Math.log1p(left),Math.log1p(hours/24),items,+sellers.some(s=>s!==dest),
   Math.log1p(price),Math.log1p(freight),...Array.from({length:7},(_,i)=>+(weekday===i)),
   ...states.map(s=>+(dest===s)),...states.map(s=>+sellers.includes(s))])
 }
 function predict(x){
  let margin=base
  for(let tree of trees){
   while(typeof tree!=='number')tree=x[tree[0]]<Math.fround(tree[1])?tree[3]:tree[4]
   margin+=tree
  }
  return sigmoid(margin)
 }
 const factorial=[1,1,2,6,24]
 function explain(x){
  const phi=Array(68).fill(0),path=new Map()
  let expected=base
  function visit(node){
   if(typeof node==='number'){
    const keys=[...path.keys()],n=keys.length,m=1<<n,values=[],size=[]
    for(let mask=0;mask<m;mask++){
     let value=node,k=0
     for(let j=0;j<n;j++){
      const pair=path.get(keys[j]),known=(mask>>j)&1
      value*=pair[known];k+=known
     }
     values.push(value);size.push(k)
    }
    expected+=values[0]
    for(let j=0;j<n;j++)for(let mask=0;mask<m;mask++)if(!(mask&(1<<j))){
     const k=size[mask]
     phi[keys[j]]+=(values[mask|(1<<j)]-values[mask])*factorial[k]*factorial[n-1-k]/factorial[n]
    }
    return
   }
   const [f,cut,w,l,r]=node,old=path.get(f),[a,b]=old||[1,1],left=x[f]<Math.fround(cut)
   path.set(f,[a*w,left?b:0]);visit(l)
   path.set(f,[a*(1-w),left?0:b]);visit(r)
   if(old)path.set(f,old);else path.delete(f)
  }
  trees.forEach(visit)
  const sums=groups.map(g=>g.reduce((v,j)=>v+phi[j],0))
  return {expected,phi,sums,margin:expected+sums.reduce((a,b)=>a+b,0),risk:predict(x)}
 }
 let bytes
 function replay([threshold,cap,minutes,wage,loss,success]){
  bytes??=atob(olistData.sequence)
  let i=0,hits=0,alerts=0,late=0,overflow=0,blockedLate=0
  for(const length of olistData.lengths){
   let used=0
   for(let k=0;k<length;k++){
    const b=bytes.charCodeAt(i++),y=b>>7
    late+=y
    if((b&127)<threshold)continue
    if(used>=cap){overflow++;blockedLate+=y;continue}
    used++;alerts++;hits+=y
   }
  }
  const cost=alerts*minutes*wage/60,gross=hits*loss*success/100
  return {threshold,cap,minutes,wage,loss,success,alerts,hits,misses:late-hits,wrong:alerts-hits,overflow,blockedLate,
   precision:alerts?hits/alerts:null,recall:hits/late,hours:alerts*minutes/60,cost,gross,net:gross-cost,breakEven:hits&&loss?cost/(hits*loss):null}
 }
 return {predict,vector,explain,replay,states}
})()
