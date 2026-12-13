import WheelchairTag from './WheelchairTag'
import {Check, MapPin} from 'lucide-react'
export default function Dropoffs({route,choose,locked=false,preferred,language}){
 const choices=[route,...route.alternatives].sort((a,b)=>a.indoor.distance-b.indoor.distance||a.roadSeconds-b.roadSeconds)
 const minimum=choices[0].indoor.distance
 return <div className="bay-list">
  <p>Sorted by distance inside the station. Driving times exclude live traffic. The gap from the road to the entrance is unverified.</p>
  {choices.map(r=>{
   const selected=r.bay.id===route.bay.id
   const lifts=r.indoor.edges.filter(e=>e.mode===5).length
   return <button key={r.bay.id} className="bay-choice" aria-pressed={selected} disabled={locked} onClick={()=>choose(r.bay.id)}>
    {selected?<Check size={20}/>:<MapPin size={20}/>}
    <span><strong>{r.bay.name}</strong>
    <WheelchairTag language={language} place={r.bay} scope="entrance"/>
    <span>{Math.round(r.indoor.distance)} m inside · {Math.ceil(r.roadSeconds/60)} min drive · {lifts} {lifts===1?'lift':'lifts'}</span>
    <span>{r.indoor.edges.some(e=>e.mode===2)?'Includes stairs':'No stairs'} · {r.bay.designated?'Designated bay':'Stopping unverified'}</span>
    <small>{[selected&&'Selected',r.indoor.distance===minimum&&'Shortest indoor route',r.bay.id===route.recommendedId&&'Best overall'].filter(Boolean).join(' · ')}</small></span>
   </button>
  })}
  {!locked&&preferred&&<button className="secondary" onClick={()=>choose(null)}>Use automatic recommendation</button>}
 </div>
}
