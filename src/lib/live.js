import {useEffect,useRef,useState} from 'react'
import {haversine} from './routing.js'
import {roadInstruction} from './roads.js'
export function direction(a,b){
 const dy=b.lat-a.lat,dx=(b.lon-a.lon)*Math.cos(a.lat*Math.PI/180)
 return Math.hypot(dx,dy)<1e-7?null:(Math.atan2(dx,dy)*180/Math.PI+360)%360
}
export function indoorPreview(nodes,index,language){
 const [a,b,c]=nodes.slice(index,index+3)
 if(!c||a.level!==b.level||b.level!==c.level)return ''
 const from=direction(a,b),to=direction(b,c)
 if(from==null||to==null)return ''
 const delta=((to-from+540)%360)-180
 if(Math.abs(delta)<35||Math.abs(delta)>155)return ''
 const phrases={en:['Then turn left.','Then turn right.'],hi:['फिर बाएँ मुड़ें।','फिर दाएँ मुड़ें।'],bn:['তারপর বামে ঘুরুন।','তারপর ডানে ঘুরুন।']}
 return (phrases[language]||phrases.en)[delta>0?1:0]
}
export function indoorHeading(nodes,index){
 for(let i=index;i<nodes.length-1;i++){
  const heading=direction(nodes[i],nodes[i+1])
  if(heading!==null)return heading
 }
 return null
}
// A step starts at its maneuver. Its distance leads to the next maneuver.
export function nextTurn(road,done,speed=0){
 const steps=road.steps
 let index=0,at=0
 while(index+1<steps.length){
  at+=steps[index].distance
  index++
  if(at>done-3)break
 }
 const next=steps[index]
 const distance=Math.max(0,at-done)
 const cue=next?roadInstruction(next):'Follow the highlighted road'
 // Allow about 30 seconds to prepare and 10 seconds for a reminder at higher speeds.
 const pace=Number.isFinite(speed)?Math.min(55,Math.max(0,speed)):0
 const phase=distance<=Math.max(22,pace*2)?'now':distance<=Math.max(100,pace*10)?'soon':distance<=Math.max(300,pace*30)?'approaching':'ahead'
 const prefix=phase==='now'?'Now':distance>=1000?'In '+(distance/1000).toFixed(1)+' km':'In '+Math.round(distance)+' m'
 const prepare=phase==='approaching'&&['turn','fork','merge','roundabout','rotary','off ramp','on ramp','end of road'].includes(next?.maneuver?.type)
 return {index,phase,prepare,cue,distance,announcement:steps.length>1?(prepare?'Get ready. ':'')+prefix+', '+cue:cue,
  after:steps[index+1]?roadInstruction(steps[index+1]):null}
}
export function matchRoad(road,point){
 const points=road.geometry.coordinates,k=Math.cos(point.lat*Math.PI/180)*111195
 let heading=null,best=Infinity,along=0,total=0
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],x=(a[0]-point.lon)*k,y=(a[1]-point.lat)*111195,dx=(b[0]-a[0])*k,dy=(b[1]-a[1])*111195,len=Math.hypot(dx,dy)
  const f=Math.max(0,Math.min(1,-(x*dx+y*dy)/(len*len||1))),distance=Math.hypot(x+dx*f,y+dy*f)
  if(distance<best){heading=(Math.atan2(dx,dy)*180/Math.PI+360)%360;best=distance;along=total+len*f}
  total+=len
 }
 const done=along/(total||1)*road.distance,remaining=Math.max(0,road.distance-done)
 const turn=nextTurn(road,done,point.speed)
 const [lon,lat]=road.end.location
 const near=haversine(point,{lat,lon})<35&&remaining<65
 return {...turn,heading,offset:best,remaining,near,cue:near?'Near the road endpoint. Confirm the entrance when you reach it.':turn.cue}
}
export function useLive(route,updateOrigin){
 const [active,set]=useState(false),[position,fix]=useState(null),[status,say]=useState(''),origin=useRef(updateOrigin)
 const [attempt,retry]=useState(0)
 const [issue,report]=useState(false)
 origin.current=updateOrigin
 const planned=useRef(route)
 planned.current=route
 useEffect(()=>{
  if(!active)return
  let ended=false,first=true,timeout,id,recovery=false
  const fail=message=>{
   if(ended)return
   clearTimeout(timeout)
   fix(null)
   report(true)
   say(message)
  }
  const geo=navigator.geolocation
  if(!window.isSecureContext){fail('Open MOVO over HTTPS to use location.');return}
  if(!geo?.watchPosition){fail('Location is unavailable here. Open MOVO in your browser.');return}
  function receive({coords:c}){
   if(ended)return
   if(!Number.isFinite(c.accuracy)||c.accuracy>50){
    fail('Low GPS accuracy. Move to an open area.')
    return
   }
   clearTimeout(timeout)
   timeout=setTimeout(()=>fail('GPS signal lost. Waiting for an update.'),20000)
   const p={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,speed:c.speed,heading:Number.isFinite(c.heading)&&c.heading>=0&&c.speed!==0?c.heading:null}
   if(first){
    first=false
    // Keep the chosen path when navigation begins on it.
    const plan=planned.current
    if(!plan?.road||matchRoad(plan.road,p).offset>Math.max(45,p.accuracy*1.6))origin.current(p)
   }
   fix(p);report(false);say('')
  }
  function error(err){
   if(ended)return
   if(err.code===1||err.name==='SecurityError'){
    const blocked=document.permissionsPolicy?.allowsFeature('geolocation')===false||document.featurePolicy?.allowsFeature('geolocation')===false
    fail(blocked?'Location blocked here. Open MOVO in a separate browser tab.':'Allow location for this site, then retry.')
    return
   }
   fail(err.code===3?'GPS timed out. Check location services.':'No GPS signal. Check location services.')
   // A network-assisted fix can arrive while the high-accuracy watch is warming up.
   if(!recovery&&geo.getCurrentPosition){
    recovery=true
    try{
     geo.getCurrentPosition(p=>{if(first&&!ended&&p.coords.accuracy<=50)receive(p)},e=>{if(first&&e.code===1)error(e)},{enableHighAccuracy:false,timeout:8000,maximumAge:5000})
    }catch{ /* The watch and manual retry remain available. */ }
   }
  }
  timeout=setTimeout(()=>error({code:3}),12000)
  try{
   id=geo.watchPosition(receive,error,{enableHighAccuracy:true,timeout:15000,maximumAge:5000})
  }catch(e){error(e)}
  return()=>{ended=true;clearTimeout(timeout);if(id!=null)geo.clearWatch(id)}
 },[active,attempt])
 const match=position&&route?.road?matchRoad(route.road,position):null
 const off=match&&match.offset>Math.max(45,position.accuracy*1.6)
 const last=useRef(0),latest=useRef(position)
 latest.current=position
 useEffect(()=>{
  if(!off||!active)return
  const timer=setTimeout(()=>{last.current=Date.now();origin.current(latest.current)},Math.max(2000,15000-(Date.now()-last.current)))
  return()=>clearTimeout(timer)
 },[off,active,route])
 return {active,position,status,match,off,issue,start(){say('Finding GPS…');report(false);fix(null);retry(n=>n+1);set(true)},stop(){set(false);fix(null);say('')}}
}
