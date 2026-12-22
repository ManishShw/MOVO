import {validateVenue,shortestPath} from './routing.js'

const key='movo.managed.v1'
export function readManaged(){
 try{return JSON.parse(localStorage.getItem(key)||'[]').map(validateVenue)}
 catch{return []}
}
export function writeManaged(venues){
 try{localStorage.setItem(key,JSON.stringify(venues))}
 catch{throw Error('Could not save on this device. Check browser storage and free space.')}
}
export function buildVenue(draft){
 const nodes=draft.nodes
 if(!draft.name.trim())throw Error('Enter a venue name.')
 const entrances=nodes.filter(n=>n.kind==='entrance')
 const targets=nodes.filter(n=>n.kind==='platform')
 if(!entrances.length||!targets.length)throw Error('Add an entrance and a destination.')
 const dropoffs=entrances.map(n=>({id:'bay-'+n.id,nodeId:n.id,name:n.name,lat:n.bayLat??n.lat,lon:n.bayLon??n.lon,accessible:n.wheelchair,designated:n.designated===true}))
 const v=validateVenue({...draft,name:draft.name.trim(),lat:entrances[0].lat,lon:entrances[0].lon,dropoffs,source:{name:'Local venue editor'}})
 const network={...v,edges:v.edges.map(e=>({...e,status:'unknown'}))}
 for(const target of targets){
  if(!entrances.some(n=>shortestPath(network,n.id,target.id,'standard')))
   throw Error('Connect an entrance to '+target.name+' before saving.')
 }
 return v
}
