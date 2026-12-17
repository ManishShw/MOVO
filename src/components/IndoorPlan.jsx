import {ArrowUpDown,Navigation,Play} from 'lucide-react'

const labels={
 en:['Indoor only','Station','From','To','Choose a point','Swap points','Choose two different points.','No path matches these settings. Check your mobility or elevator settings.','Start','Demo','Confirm each checkpoint as you reach it.'],
 hi:['केवल अंदर','स्टेशन','से','तक','स्थान चुनें','स्थान बदलें','दो अलग स्थान चुनें।','इन सेटिंग्स से रास्ता नहीं मिला।','शुरू करें','डेमो','हर पड़ाव पर पहुँचने की पुष्टि करें।'],
 bn:['শুধু ভিতরে','স্টেশন','শুরু','গন্তব্য','স্থান বাছুন','স্থান বদলান','দুটি আলাদা স্থান বাছুন।','এই সেটিংসে পথ পাওয়া যায়নি।','শুরু','ডেমো','প্রতিটি চেকপয়েন্টে পৌঁছে নিশ্চিত করুন।']
}
export const indoorTitle=language=>labels[language][0]

export default function IndoorPlan({venues,venue,selectVenue,from,to,setFrom,setTo,profile,setProfile,maxWalk,setMaxWalk,t,language,path,start}){
 const [title,station,origin,destination,choose,swap,same,missing,go,demo,hint]=labels[language]
 const names=new Set(),duplicates=new Set()
 for(const n of venue.nodes){
   if(names.has(n.name))duplicates.add(n.name)
   names.add(n.name)
 }
 const options=['platform','entrance','other'].map(kind=>
   <optgroup key={kind} label={{platform:'Destinations',entrance:'Entrances',other:'Landmarks'}[kind]}>
     {venue.nodes.filter(n=>kind==='other'?!['platform','entrance'].includes(n.kind):n.kind===kind).map(n=>
       <option value={n.id} key={n.id}>{n.name||n.id} · {n.levelName||'Level '+n.level}{duplicates.has(n.name)?' · '+n.id:''}</option>)}
   </optgroup>)
 const point=(label,value,set)=><label>{label}<select value={value} onChange={e=>set(e.target.value)}>
   <option value="">{choose}</option>{options}
 </select></label>
 return <div className="inside-plan">
   <h2>{title}</h2>
   <label>{station}<select value={venue.id} onChange={e=>selectVenue(venues.find(v=>v.id===e.target.value))}>
     {venues.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
   </select></label>
   <div className="inside-points">
     {point(origin,from,setFrom)}
     <button className="secondary" aria-label={swap} onClick={()=>{setFrom(to);setTo(from)}}><ArrowUpDown size={19}/></button>
     {point(destination,to,setTo)}
   </div>
   <label>{t.mobility}<select value={profile} onChange={e=>setProfile(e.target.value)}>
     {['wheelchair','senior','vision','standard'].map(key=><option key={key} value={key}>{t[key]}</option>)}
   </select></label>
   {profile==='senior'&&<label>Maximum distance · {maxWalk} m<input type="range" min="50" max="1500" step="50" value={maxWalk} onChange={e=>setMaxWalk(Number(e.target.value))}/></label>}
   <div role="status">{path?<strong>{Math.round(path.distance)} m · ~{Math.max(1,Math.ceil(path.seconds/60))} min</strong>:from&&to?from===to?same:missing:null}</div>
   <div className="inside-actions">
     <button disabled={!path} className="primary" onClick={()=>start(false)}><Navigation size={18}/>{go}</button>
     <button disabled={!path} className="secondary" onClick={()=>start(true)}><Play size={16}/>{demo}</button>
   </div>
   <small>{hint}</small>
 </div>
}
