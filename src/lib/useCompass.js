import {useEffect,useRef,useState} from 'react'

const wrap=angle=>(angle%360+360)%360
export function useCompass(enabled,course,absoluteOnly=false){
 const fallback=useRef(course)
 fallback.current=course
 const [heading,setHeading]=useState(null)
 useEffect(()=>{
  if(!enabled){setHeading(null);return}
  let last=null,absolute=-Infinity,orientation=-Infinity,previous,offset,gyro,expiry
  function publish(value){
   const angle=wrap(value)
   clearTimeout(expiry)
   expiry=setTimeout(()=>{last=null;offset=gyro=undefined;setHeading(null)},5000)
   if(last!==null&&Math.abs(wrap(angle-last+180)-180)<1)return
   last=angle
   setHeading(angle)
  }
  function orient(e){
   const now=performance.now(),screenAngle=window.screen.orientation?.angle??window.orientation??0
   if(Number.isFinite(e.webkitCompassHeading)&&e.webkitCompassHeading>=0){
    if(absoluteOnly&&e.webkitCompassAccuracy<0)return
    absolute=now
    publish(e.webkitCompassHeading+screenAngle)
   }else if(Number.isFinite(e.alpha)){
    const raw=screenAngle-e.alpha
    if(e.absolute||e.type==='deviceorientationabsolute'){
     absolute=now
     offset=undefined
     publish(raw)
    }else{
     if(absoluteOnly||now-absolute<1500)return
     offset??=(last??fallback.current??0)-raw
     publish(raw+offset)
    }
   }else return
   gyro=undefined
   orientation=now
  }
  // If the browser supplies only motion events, project gyro rates onto gravity.
  function motion(e){
   const now=performance.now(),dt=(now-previous)/1000
   previous=now
   const g=e.accelerationIncludingGravity,r=e.rotationRate
   if(!g||!r||now-orientation<1000||!(dt>0&&dt<.3))return
   const norm=Math.hypot(g.x,g.y,g.z)
   if(norm<7||norm>12||![r.alpha,r.beta,r.gamma].some(Number.isFinite))return
   const yaw=(g.x*r.beta+g.y*r.gamma+g.z*r.alpha)/norm
   if(!Number.isFinite(yaw)||Math.abs(yaw)<1)return
   gyro=(gyro??last??fallback.current??0)-yaw*dt
   publish(gyro)
  }
  window.addEventListener('deviceorientationabsolute',orient)
  window.addEventListener('deviceorientation',orient)
  if(!absoluteOnly)window.addEventListener('devicemotion',motion)
  return()=>{
   clearTimeout(expiry)
   window.removeEventListener('deviceorientationabsolute',orient)
   window.removeEventListener('deviceorientation',orient)
   window.removeEventListener('devicemotion',motion)
  }
 },[enabled,absoluteOnly])
 return enabled?heading:null
}
