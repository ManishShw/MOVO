import {validateVenue} from './routing.js'

// Keep individual stations available and add a shared indoor view for linked pairs.
export function indoorStations(venues){
  const stations=venues.filter(v=>v.nodes.length>1&&v.edges.length)
  const byId=new Map(stations.map(v=>[v.id,v]))
  const pairs=new Map()
  for(const v of stations){
    if(!Array.isArray(v.transfers))continue
    for(const edge of v.transfers){
      if(!byId.has(edge?.stationId)||edge.stationId===v.id)continue
      const ids=[v.id,edge.stationId].sort(),key=ids.join('+')
      if(!pairs.has(key))pairs.set(key,{ids,links:[]})
      pairs.get(key).links.push(edge)
    }
  }
  for(const [key,{ids,links}] of pairs){
    const pair=ids.map(id=>byId.get(id))
    const nodes=pair.flatMap(v=>v.nodes.map(n=>({...n,name:v.name+' · '+n.name})))
    const graph={...pair[0],id:'transfer:'+key,name:pair.map(v=>v.name).join(' ↔ '),
      nodes,edges:[...pair.flatMap(v=>v.edges),...links],dropoffs:[],transfers:[]}
    try{stations.push(validateVenue(graph))}catch{/* Updated graphs may no longer share these endpoints. */}
  }
  return stations.sort((a,b)=>a.name.localeCompare(b.name))
}
