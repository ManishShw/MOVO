import {useRef,useState,useEffect} from 'react'
import {Search,MapPin} from 'lucide-react'
import {haversine} from '../lib/routing'
const cache=new Map()
export function nearby(point,venues){
 return venues.map(v=>({v,d:Math.min(haversine(point,v),...v.dropoffs.map(b=>haversine(point,b)))})).filter(x=>x.d<160).sort((a,b)=>a.d-b.d)[0]?.v
}
export default function PlaceSearch({label,venues,selected,choose,map,children}){
 const [query,type]=useState(''),[results,list]=useState([]),[status,note]=useState('')
 const pending=useRef()
 useEffect(()=>()=>pending.current?.abort(),[])
 const local=query.trim().length>=2?venues.filter(v=>v.name.toLowerCase().includes(query.trim().toLowerCase())):[]
 async function search(e){
  e.preventDefault()
  const q=query.trim()
  const coords=q.split(',').map(part=>part.trim())
  if(coords.length===2&&coords.every(Boolean)&&Math.abs(Number(coords[0]))<=90&&Math.abs(Number(coords[1]))<=180){
   clear('');choose({lat:Number(coords[0]),lon:Number(coords[1])});return
  }
  if(q.length<2){note('Enter at least two characters.');return}
  pending.current?.abort()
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
    cache.set(q,items)
   }
   if(!controller.signal.aborted){list(cache.get(q));note(cache.get(q).length?'':'No matches. Try adding a city or use the map.')}
  }catch{if(!controller.signal.aborted)note('Search unavailable. Try again or place a pin on the map.')}
 }
 function clear(value){pending.current?.abort();type(value);list([]);note('')}
 return <div className="place-search">
  <label htmlFor={'search-'+label}>{label}</label>
  <form onSubmit={search}><input id={'search-'+label} type="search" placeholder={selected||"Search an address or place"} value={query} onChange={e=>clear(e.target.value)}/><button className="primary" aria-label={'Search '+label} disabled={status==='Searching…'}><Search size={19}/></button></form>
  {status&&<p role="status">{status}</p>}
  <div className="choices">{[...local,...results].map((p,i)=><button key={i} onClick={()=>{clear('');choose(p)}}><MapPin size={17}/>{p.name}{p.id?' · Indoor map available':''}</button>)}</div>
  {children}
  <button className="pin-action" onClick={map}><MapPin size={16}/>Choose {label.toLowerCase()} on map</button>
 </div>
}
