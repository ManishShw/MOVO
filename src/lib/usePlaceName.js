import {useEffect,useState} from 'react'
import {haversine} from './routing'

// Resolve display labels independently of the route and its exact coordinates.
export function usePlaceName(point,fallback,paused=false){
 const [match,setMatch]=useState(null)
 const lat=point?.lat.toFixed(3),lon=point?.lon.toFixed(3)
 const key=lat+','+lon
 const name=point?.name
 useEffect(()=>{
  if(!lat||!lon||name||paused)return
  const controller=new AbortController()
  async function lookup(){
   try{
    const url=new URL(import.meta.env.VITE_PHOTON_REVERSE_URL||'https://photon.komoot.io/reverse')
    url.search=new URLSearchParams({lat,lon,limit:'4',radius:'0.25'})
    const res=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)])})
    if(!res.ok)return
    const data=await res.json()
    for(const item of data.features){
     const [x,y]=item.geometry.coordinates
     if(!Number.isFinite(x)||!Number.isFinite(y)||haversine({lat:+lat,lon:+lon},{lat:y,lon:x})>250)continue
     const p=item.properties
     const label=[...new Set([p.street||p.name,p.district||p.locality,p.city].filter(Boolean))].join(', ')
     if(!label)continue
     if(!controller.signal.aborted)setMatch({key,label})
     return
    }
   }catch{ /* Keep the pin label if the service is unreachable. */ }
  }
  const timer=setTimeout(lookup,250)
  return()=>{clearTimeout(timer);controller.abort()}
 },[lat,lon,key,name,paused])
 if(!point)return ''
 if(name)return name
 if(match?.key===key)return 'Near '+match.label
 return fallback
}
