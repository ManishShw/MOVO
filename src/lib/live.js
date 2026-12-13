import {useEffect,useRef,useState} from 'react'
import {haversine} from './routing.js'
import {roadInstruction} from './roads.js'
export function matchRoad(road,point){
 const points=road.geometry.coordinates,k=Math.cos(point.lat*Math.PI/180)*111195
 let best=Infinity,along=0,total=0
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],x=(a[0]-point.lon)*k,y=(a[1]-point.lat)*111195,dx=(b[0]-a[0])*k,dy=(b[1]-a[1])*111195,len=Math.hypot(dx,dy)
  const f=Math.max(0,Math.min(1,-(x*dx+y*dy)/(len*len||1))),distance=Math.hypot(x+dx*f,y+dy*f)
  if(distance<best){best=distance;along=total+len*f}
  total+=len
 }
 const done=along/(total||1)*road.distance,remaining=Math.max(0,road.distance-done)
 let at=0,next=road.steps[0]
 for(const step of road.steps){next=step;if(at>done+6)break;at+=step.distance}
 const [lon,lat]=road.end.location
 const near=haversine(point,{lat,lon})<35&&remaining<65
 return {offset:best,remaining,near,cue:near?'Near the road endpoint. Confirm the entrance when you reach it.':next?roadInstruction(next):'Follow the highlighted road',distance:Math.max(0,at-done)}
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
   const p={lat:c.latitude,lon:c.longitude,accuracy:c.accuracy}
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
