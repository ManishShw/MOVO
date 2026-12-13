import {useEffect,useRef,useState} from 'react'
import {haversine} from './routing.js'
import {roadInstruction} from './roads.js'
export function direction(a,b){
 const dy=b.lat-a.lat,dx=(b.lon-a.lon)*Math.cos(a.lat*Math.PI/180)
 return Math.hypot(dx,dy)<1e-7?null:(Math.atan2(dx,dy)*180/Math.PI+360)%360
}
export function indoorHeading(nodes,index){
 for(let i=index;i<nodes.length-1;i++){
  const heading=direction(nodes[i],nodes[i+1])
  if(heading!==null)return heading
 }
 return null
}
// A step starts at its maneuver. Its distance leads to the next maneuver.
export function nextTurn(road,done){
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
 const phase=distance<=22?'now':distance<=100?'soon':distance<=300?'approaching':'ahead'
 const prefix=distance<=22?'Now':distance>=1000?'In '+(distance/1000).toFixed(1)+' km':'In '+Math.round(distance)+' m'
 return {index,phase,cue,distance,announcement:steps.length>1?prefix+', '+cue:cue,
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
 const turn=nextTurn(road,done)
 const [lon,lat]=road.end.location
 const near=haversine(point,{lat,lon})<35&&remaining<65
 return {...turn,heading,offset:best,remaining,near,cue:near?'Near the road endpoint. Confirm the entrance when you reach it.':turn.cue}
}
export function useLive(route,updateOrigin){
 const [active,set]=useState(false),[position,fix]=useState(null),[status,say]=useState(''),origin=useRef(updateOrigin)
 origin.current=updateOrigin
 useEffect(()=>{
  if(!active)return
  let ended=false,first=true,timeout
  const stop=()=>clearTimeout(timeout)
  const id=navigator.geolocation.watchPosition(({coords:c})=>{
   if(ended)return
   stop();timeout=setTimeout(()=>{fix(null);say('Waiting for a fresh GPS fix')},20000)
   if(c.accuracy>50){say('Weak GPS signal. Waiting for better accuracy.');fix(null);return}
   const p={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy,heading:Number.isFinite(c.heading)&&c.heading>=0&&c.speed!==0?c.heading:null}
   if(first){first=false;origin.current(p)}
   fix(p);say('')
  },err=>{if(!ended){fix(null);say(err.code===1?'Location permission denied. Stop and allow location access to navigate.':'GPS unavailable. Waiting for location…')}},{enableHighAccuracy:true,timeout:15000,maximumAge:0})
  return()=>{ended=true;stop();navigator.geolocation.clearWatch(id)}
 },[active])
 const match=position&&route?.road?matchRoad(route.road,position):null
 const off=match&&match.offset>Math.max(45,position.accuracy*1.6)
 const last=useRef(0),latest=useRef(position)
 latest.current=position
 useEffect(()=>{
  if(!off||!active)return
  const timer=setTimeout(()=>{last.current=Date.now();origin.current(latest.current)},Math.max(2000,15000-(Date.now()-last.current)))
  return()=>clearTimeout(timer)
 },[off,active,route])
 return {active,position,status,match,off,start(){say('Finding your GPS position…');fix(null);set(true)},stop(){set(false);fix(null);say('')}}
}
