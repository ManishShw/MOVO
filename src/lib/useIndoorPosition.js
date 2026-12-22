import {useState,useEffect} from 'react'
import {matchIndoor,countSteps} from './indoorPosition'

export function useIndoorPosition(active,path,index,setStep){
 const [mode,setMode]=useState('off')
 const [state,set]=useState(null)
 const a=path?.nodes[index],b=path?.nodes[index+1],edge=path?.edges[index]
 useEffect(()=>{
  set(null)
  if(!active){setMode('off');return}
  if(mode==='off'||!a||!b)return
  const report=(label,fraction=0)=>set({label,fraction,a,b,mode})
  if(a.level!==b.level||edge.mode===5){report('Confirm your floor after the level change');return}
  if(mode==='steps'){
   if(!edge.distance){report('Confirm this point manually');return}
   const detect=countSteps()
   let steps=0
   const timeout=setTimeout(()=>{if(!steps)report('No steps detected · check motion permission or use Manual')},12000)
   report('Waiting for steps · 0.7 m per step')
   const move=e=>{
    if(!detect(e.acceleration,e.timeStamp))return
    steps++
    report('Step estimate · confirm at landmark',Math.min(.98,steps*.7/edge.distance))
   }
   window.addEventListener('devicemotion',move)
   return()=>{clearTimeout(timeout);window.removeEventListener('devicemotion',move)}
  }
  if(!navigator.geolocation){report('Device location unavailable');return}
  let disposed=false,expiry,firstNear=null,approached=false
  function lost(){
   if(disposed)return
   firstNear=null
   approached=false
   report('No reliable fix · use landmarks')
  }
  report('Finding position…')
  const id=navigator.geolocation.watchPosition(p=>{
   if(disposed)return
   clearTimeout(expiry)
   const age=Date.now()-p.timestamp
   if(age>10000)return lost()
   const {latitude:lat,longitude:lon,accuracy}=p.coords
   const match=matchIndoor(a,b,{lat,lon,accuracy})
   if(!match)return lost()
   expiry=setTimeout(lost,10000-Math.max(0,age||0))
   report('On route · ±'+Math.ceil(accuracy)+' m',match.fraction)
   if(match.fraction<.55)approached=true
   if(!match.near){firstNear=null;return}
   // Never infer floors, skip checkpoints or declare final arrival.
   if(approached&&index<path.edges.length-1){
    firstNear??=p.timestamp
    if(p.timestamp-firstNear>=1000)setStep(s=>s===index?s+1:s)
   }
  },lost,{enableHighAccuracy:true,maximumAge:0,timeout:10000})
  return()=>{disposed=true;clearTimeout(expiry);navigator.geolocation.clearWatch(id)}
 },[active,a,b,edge,index,mode,path,setStep])
 const fix=active&&state&&state.a===a&&state.b===b&&state.mode===mode?state:null
 const fraction=fix?.fraction||0
 const point=fraction?{...a,lat:a.lat+(b.lat-a.lat)*fraction,lon:a.lon+(b.lon-a.lon)*fraction}:a
 return {point,mode,setMode,label:fix?.label,fraction}
}
