// Index the route once so each animation frame only needs a binary search.
export function routeSampler(points){
 const distances=new Float64Array(points.length)
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i]
  distances[i]=distances[i-1]+Math.hypot((u-x)*Math.cos(y*Math.PI/180),v-y)
 }
 return fraction=>{
  if(points.length===1)return {lon:points[0][0],lat:points[0][1]}
  const d=Math.max(0,Math.min(1,fraction))*distances.at(-1)
  let lo=0,hi=points.length-1
  while(hi-lo>1){
   const mid=(lo+hi)>>1
   if(distances[mid]<=d)lo=mid
   else hi=mid
  }
  const f=(d-distances[lo])/(distances[hi]-distances[lo]||1)
  const [x,y]=points[lo],[u,v]=points[hi]
  return {lon:x+(u-x)*f,lat:y+(v-y)*f}
 }
}

// A continuous speed profile with extra time to read prompts before a turn.
export function driveTimeline(road){
 const length=Math.max(1,road.distance),marks=[{d:0,t:0,slope:0}]
 function add(d,minTime){
  const last=marks.at(-1)
  if(d<=last.d)return
  const duration=Math.max(minTime,10000*(d-last.d)/length)
  const speed=(d-last.d)/duration
  if(last.speed)last.slope=2*last.speed*speed/(last.speed+speed)
  marks.push({d,t:last.t+duration,speed,slope:0})
 }
 let d=0
 for(const [i,step] of road.steps.entries()){
  if(i&&d<length&&step.maneuver?.type!=='arrive'){
   add(d-290,0)
   add(d-95,1700)
   add(d-20,1500)
   add(d,950)
  }
  d+=step.distance
 }
 add(length,1100)
 let index=1
 return {duration:marks.at(-1).t,at(ms){
  if(ms>=marks.at(-1).t)return 1
  while(index>1&&marks[index-1].t>ms)index--
  while(marks[index].t<ms)index++
  const a=marks[index-1],b=marks[index],dt=b.t-a.t
  const f=Math.max(0,(ms-a.t)/dt),s=f*f*(3-2*f)
  return (a.d+(b.d-a.d)*s+dt*f*(1-f)*((1-f)*a.slope-f*b.slope))/length
 }}
}

export function demoClock(road){
 const timeline=road?driveTimeline(road):null
 const duration=timeline?.duration??3000
 let elapsed=0
 return {fraction:0,draw:null,
  tick(dt){
   elapsed=Math.min(duration,elapsed+dt)
   const t=elapsed/duration
   this.fraction=timeline?timeline.at(elapsed):t*t*(3-2*t)
   this.draw?.(this.fraction)
   return elapsed>=duration
  },
  seek(fraction){
   if(!timeline)return
   let a=0,b=duration
   for(let i=0;i<24;i++){
    const mid=(a+b)/2
    if(timeline.at(mid)<fraction)a=mid
    else b=mid
   }
   elapsed=fraction>=1?duration:b
   this.tick(0)
  }
 }
}
