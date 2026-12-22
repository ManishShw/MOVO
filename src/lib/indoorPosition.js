import {haversine} from './routing.js'

// Project only onto the current, confirmed floor and current route segment.
export function matchIndoor(a,b,fix){
 if(a.level!==b.level||!Number.isFinite(fix.accuracy)||fix.accuracy<=0||fix.accuracy>8)return null
 const length=haversine(a,b)
 if(length<Math.max(4,fix.accuracy*2))return null
 const scale=Math.cos(a.lat*Math.PI/180)
 const x=(b.lon-a.lon)*scale,y=b.lat-a.lat
 const t=Math.max(0,Math.min(1,((fix.lon-a.lon)*scale*x+(fix.lat-a.lat)*y)/(x*x+y*y)))
 const point={lat:a.lat+t*(b.lat-a.lat),lon:a.lon+t*(b.lon-a.lon)}
 if(!(haversine(fix,point)<=Math.max(3,fix.accuracy)))return null
 return {fraction:t,near:haversine(fix,b)<=3&&fix.accuracy<=4&&t>=.85}
}
export function countSteps(){
 let last=-Infinity,armed=true
 return (acc,time)=>{
  if(!acc||![acc.x,acc.y,acc.z].every(Number.isFinite))return false
  const magnitude=Math.hypot(acc.x,acc.y,acc.z)
  if(magnitude<.8)armed=true
  if(!armed||magnitude<2||magnitude>15||time-last<340)return false
  last=time
  armed=false
  return true
 }
}
