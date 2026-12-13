import {useEffect,useState} from 'react'
import {Accessibility} from 'lucide-react'
const labels={
 en:{yes:'Wheelchair accessible',no:'Not wheelchair accessible',limited:'Limited wheelchair access',unknown:'Wheelchair access unverified',entrance:'Entrance',target:'Destination',pickup:'Pickup'},
 hi:{yes:'व्हीलचेयर सुलभ',no:'व्हीलचेयर के लिए सुलभ नहीं',limited:'सीमित व्हीलचेयर पहुँच',unknown:'व्हीलचेयर पहुँच अपुष्ट',entrance:'प्रवेश',target:'गंतव्य',pickup:'शुरुआत'},
 bn:{yes:'হুইলচেয়ার উপযোগী',no:'হুইলচেয়ারের জন্য অনুপযোগী',limited:'সীমিত হুইলচেয়ার প্রবেশ',unknown:'হুইলচেয়ার প্রবেশ যাচাই হয়নি',entrance:'প্রবেশপথ',target:'গন্তব্য',pickup:'শুরু'}
}
const lookup=new Map()
function access(value){
 if(value===true||value==='yes')return 'yes'
 if(value===false||value==='no')return 'no'
 return value==='limited'?'limited':'unknown'
}
export default function WheelchairTag({place,scope,language='en'}){
 const t=labels[language]||labels.en
 const kind=({N:'node',W:'way',R:'relation'})[place?.osmType]
 const key=kind&&Number.isSafeInteger(place?.osmId)&&place.osmId>0?kind+'('+place.osmId+')':null
 const [result,set]=useState(null)
 const direct=access(place?.wheelchair??place?.accessible)
 useEffect(()=>{
  if(!key||direct!=='unknown')return
  let active=true
  // Look up only the selected OSM feature. A neighbouring building may have different access.
  const timer=setTimeout(()=>{
   if(!lookup.has(key)){
    const url=new URL(import.meta.env.VITE_OVERPASS_URL||'https://overpass-api.de/api/interpreter')
    url.searchParams.set('data','[out:json][timeout:6];'+key+';out tags;')
    const request=fetch(url,{signal:AbortSignal.timeout(9000)}).then(r=>{if(!r.ok)throw Error();return r.json()})
     .then(data=>access(data.elements?.[0]?.tags?.wheelchair))
     .catch(()=>{lookup.delete(key);return 'unknown'})
    lookup.set(key,request)
   }
   lookup.get(key).then(value=>{if(active)set({key,value})})
  },300)
  return()=>{active=false;clearTimeout(timer)}
 },[key,direct])
 const status=direct==='unknown'&&key&&result?.key===key?result.value:direct
 return <span className={'wheel-tag wheel-'+status} aria-live="polite"><Accessibility size={17}/>{scope&&t[scope]+' · '}{t[status]}</span>
}
