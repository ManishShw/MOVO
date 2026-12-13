import {useRef,useState,useEffect} from 'react'
import {MapPin} from 'lucide-react'
import {haversine} from '../lib/routing'
const cache=new Map()
export function nearby(point,venues){
 return venues.map(v=>({v,d:Math.min(haversine(point,v),...v.dropoffs.map(b=>haversine(point,b)))})).filter(x=>x.d<160).sort((a,b)=>a.d-b.d)[0]?.v
}
function distanceText(m){
 return m<1000?Math.round(m)+' m':(m/1000).toFixed(m<10000?1:0)+' km'
}
export default function PlaceSearch({label,venues,selected,choose,map,children,origin,fromGPS,focus=false}){
 const [query,type]=useState(''),[results,list]=useState([]),[status,note]=useState('')
 const pending=useRef(),timer=useRef()
 function cancel(){
  clearTimeout(timer.current)
  pending.current?.abort()
 }
 const q=query.trim()
 // Only send an approximate area. Use the precise position locally for ranking.
 const lat=origin?.lat.toFixed(2),lon=origin?.lon.toFixed(2)
 const key=JSON.stringify([q,lat,lon])
 useEffect(()=>{
  list([]);note('')
  if(q.length>=2&&!/^[-+0-9.\s]+,[-+0-9.\s]*$/.test(q)){
   timer.current=setTimeout(()=>search(q),350)
  }
  return cancel
 },[key])
 const local=q.length>=2?venues.filter(v=>v.name.toLowerCase().includes(q.toLowerCase())):[]
 const parts=q.split(',').map(part=>part.trim())
 const point=parts.length===2&&parts.every(Boolean)&&Math.abs(Number(parts[0]))<=90&&Math.abs(Number(parts[1]))<=180
  ?{lat:Number(parts[0]),lon:Number(parts[1])}:null
 const choices=point?[{...point,name:q}]:[...local,...results]
 if(origin)choices.sort((a,b)=>haversine(origin,a)-haversine(origin,b))
 function select(place){
  clear('')
  choose(place)
 }
 function submit(e){
  e.preventDefault()
  if(point)select(point)
  else if(choices.length)select(choices[0])
  else if(q.length>=2){cancel();search(q)}
 }
 async function search(q){
  const controller=new AbortController();pending.current=controller
  note('Searching…');list([])
  try{
   if(!cache.has(key)){
    const url=new URL(import.meta.env.VITE_PHOTON_URL||'https://photon.komoot.io/api/')
    url.searchParams.set('q',q);url.searchParams.set('limit',origin?'12':'6')
    if(origin){
     url.searchParams.set('lat',lat);url.searchParams.set('lon',lon)
     url.searchParams.set('location_bias_scale','0.2')
    }
    const res=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])})
    if(!res.ok)throw Error()
    const data=await res.json()
    const items=data.features.map(({geometry,properties:p})=>{
     const [lon,lat]=geometry.coordinates
     return {lon,lat,osmType:p.osm_type,osmId:Number(p.osm_id),wheelchair:p.wheelchair??p.extra?.wheelchair??p.extratags?.wheelchair,name:[...new Set([p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.city,p.state,p.country].filter(Boolean))].join(', ')}
    }).filter(p=>p.name&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180)
    if(controller.signal.aborted)return
    if(cache.size>=80)cache.delete(cache.keys().next().value)
    cache.set(key,items)
   }
   if(!controller.signal.aborted){list(cache.get(key));note(cache.get(key).length?'':'No matches. Try adding a city or use the map.')}
  }catch{if(!controller.signal.aborted)note('Search unavailable. Try again or place a pin on the map.')}
 }
 function clear(value){
  if(value.trim()===q){type(value);return}
  cancel()
  type(value);list([]);note('')
 }
 return <div className="place-search">
  <label htmlFor={'search-'+label}>{label}</label>
  <form onSubmit={submit}><input autoFocus={focus} id={'search-'+label} type="search" autoComplete="off" aria-controls={label+"-results"} placeholder={selected||"Search an address or place"} value={query} onChange={e=>clear(e.target.value)}/></form>
  {status&&!local.length&&<p role="status">{status}</p>}
  {origin&&choices.length>0&&!point&&<small>Nearest first · Straight-line distance from {fromGPS?'you':'pickup'}</small>}
  <div id={label+"-results"} className="choices" aria-live="polite">{choices.map((p,i)=><button key={i} onClick={()=>select(point||p)}>
   <MapPin size={17}/><span>{p.name}{p.id?' · Indoor map available':''}</span>
   {origin&&<small className="place-distance">{distanceText(haversine(origin,p))}</small>}
  </button>)}</div>
  {children}
  <button className="pin-action" onClick={()=>{clear('');map()}}><MapPin size={16}/>Choose {label.toLowerCase()} on map</button>
 </div>
}
