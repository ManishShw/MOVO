import {useRef,useState,useEffect} from 'react'
import {MapPin} from 'lucide-react'
import {haversine} from '../lib/routing'
const cache=new Map()
export function nearby(point,venues){
 return venues.map(v=>({v,d:Math.min(haversine(point,v),...v.dropoffs.map(b=>haversine(point,b)))})).filter(x=>x.d<160).sort((a,b)=>a.d-b.d)[0]?.v
}
export default function PlaceSearch({label,venues,selected,choose,map,children}){
 const [query,type]=useState(''),[results,list]=useState([]),[status,note]=useState('')
 const pending=useRef(),timer=useRef()
 function cancel(){
  clearTimeout(timer.current)
  pending.current?.abort()
 }
 useEffect(()=>cancel,[])
 const q=query.trim()
 const local=q.length>=2?venues.filter(v=>v.name.toLowerCase().includes(q.toLowerCase())):[]
 const parts=q.split(',').map(part=>part.trim())
 const point=parts.length===2&&parts.every(Boolean)&&Math.abs(Number(parts[0]))<=90&&Math.abs(Number(parts[1]))<=180
  ?{lat:Number(parts[0]),lon:Number(parts[1])}:null
 const choices=point?[{...point,name:q}]:[...local,...results]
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
   if(!cache.has(q)){
    const url=new URL(import.meta.env.VITE_PHOTON_URL||'https://photon.komoot.io/api/')
    url.searchParams.set('q',q);url.searchParams.set('limit','6')
    const res=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])})
    if(!res.ok)throw Error()
    const data=await res.json()
    const items=data.features.map(({geometry,properties:p})=>{
     const [lon,lat]=geometry.coordinates
     return {lon,lat,osmType:p.osm_type,osmId:Number(p.osm_id),wheelchair:p.wheelchair??p.extra?.wheelchair??p.extratags?.wheelchair,name:[...new Set([p.name,[p.housenumber,p.street].filter(Boolean).join(' '),p.city,p.state,p.country].filter(Boolean))].join(', ')}
    }).filter(p=>p.name&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180)
    if(controller.signal.aborted)return
    if(cache.size>=80)cache.delete(cache.keys().next().value)
    cache.set(q,items)
   }
   if(!controller.signal.aborted){list(cache.get(q));note(cache.get(q).length?'':'No matches. Try adding a city or use the map.')}
  }catch{if(!controller.signal.aborted)note('Search unavailable. Try again or place a pin on the map.')}
 }
 function clear(value){
  cancel()
  type(value);list([]);note('')
  const term=value.trim()
  if(term.length>=2&&!/^[-+0-9.\s]+,[-+0-9.\s]*$/.test(term)){
   timer.current=setTimeout(()=>search(term),350)
  }
 }
 return <div className="place-search">
  <label htmlFor={'search-'+label}>{label}</label>
  <form onSubmit={submit}><input id={'search-'+label} type="search" autoComplete="off" aria-controls={label+"-results"} placeholder={selected||"Search an address or place"} value={query} onChange={e=>clear(e.target.value)}/></form>
  {status&&!local.length&&<p role="status">{status}</p>}
  <div id={label+"-results"} className="choices" aria-live="polite">{choices.map((p,i)=><button key={i} onClick={()=>select(point||p)}><MapPin size={17}/>{p.name}{p.id?' · Indoor map available':''}</button>)}</div>
  {children}
  <button className="pin-action" onClick={()=>{clear('');map()}}><MapPin size={16}/>Choose {label.toLowerCase()} on map</button>
 </div>
}
