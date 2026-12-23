// Synthetic Boston-style cases only. Fix the 1,000-unit sample and randomize
// before simulating behavior. These are designed probabilities, not an estimate
// of how an intervention would change the actual Boston 311 service.
const TrialDemo=(()=>{
 function make(){
  const T=typeof module==='undefined'?TrialCore:require('./trial-core.js')
  const seed=20261223,baseline=.20,mde=.08
  const trial={id:'SIM-TRIAL',seed,baseline,mde,planned:T.design(baseline,mde).total,
   loss:200,fixed:500,action:'demo',created:'2026-12-23T00:00:00Z'}
  // Independent, reproducible simulation stream, separate from the allocation.
  let state=31517
  const draw=()=>{state=state*16807%2147483647;return state/2147483647}
  const cases=Array.from({length:1000},(_,i)=>({
   id:'SIM-'+String(i+1).padStart(4,'0'),raw:.04+.32*draw()
  }))
  const rows=T.assign(cases,seed).map(r=>{
   // 90% uptake vs 5% crossover. Treatment multiplies late risk by .55.
   // Draw all values each time, irrespective of the assigned arm.
   const received=Number(draw()<(r.arm==='B'?.90:.05))
   const late=draw()<r.raw*(received?.55:1)
   const cost=2+Math.floor(3*draw())+8*received
   const damage=Number(late)*(100+Math.floor(201*draw()))
   return {...r,outcome:late?'late':'ontime',outcomeHistory:[],cost,received,damage}
  })
  return {id:trial.id,model:'boston311',demo:true,rows,trial}
 }
 return {make}
})()
if(typeof module!=='undefined')module.exports=TrialDemo
