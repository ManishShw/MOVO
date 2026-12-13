import {planJourney} from './routing.js';
export const OSRM_URL=(import.meta.env?.VITE_OSRM_URL || globalThis.process?.env?.OSRM_URL || 'https://routing.openstreetmap.de/routed-car').replace(/\/$/,'');
const coordinate=n=>`${n.lon.toFixed(6)},${n.lat.toFixed(6)}`;
const validPoint=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;

// Deduplicate/cache requests and space public service calls at least 1.1s apart.
export function createRoadClient(fetcher=globalThis.fetch,spacing=1100) {
  const cache=new Map();let tail=Promise.resolve(),lastStart=0;
  return function request(path) {
    const old=cache.get(path);if(old&&Date.now()-old.time<300000)return old.promise;
    const promise=tail.catch(()=>{}).then(async()=>{
      const delay=lastStart+spacing-Date.now();if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
      lastStart=Date.now();let response;
      try{response=await fetcher(`${OSRM_URL}/${path}`,{signal:AbortSignal.timeout(18000)});}catch{throw new Error('Road routing is unavailable. Check your connection and retry. No estimated road line is substituted.');}
      if(!response.ok)throw new Error(response.status===429?'The road service is busy. Please retry shortly.':'The road service could not calculate this journey. Try another pickup point.');
      const json=await response.json();
      if(json.code!=='Ok')throw new Error(json.code==='NoRoute'||json.code==='NoSegment'?'No drivable route connects this pickup and station. Choose a point on a nearby road.':'The road service returned an invalid route.');
      return json;
    });
    tail=promise;cache.set(path,{time:Date.now(),promise});
    promise.catch(()=>{if(cache.get(path)?.promise===promise)cache.delete(path);});
    if(cache.size>60)cache.delete(cache.keys().next().value);
    return promise;
  };
}
export const requestRoad=createRoadClient();
export function readRoadCosts(table,bays) {
  if(!table.durations?.[0] || !table.distances?.[0] || !table.sources?.[0] || !Number.isFinite(table.sources[0].distance) || table.sources[0].distance>250)throw new Error('The pickup is not close enough to a drivable road. Select a road on the map.');
  const costs={};
  bays.forEach((bay,i)=>{const duration=table.durations[0][i],distance=table.distances[0][i],point=table.destinations?.[i];if(Number.isFinite(duration)&&duration>=0&&Number.isFinite(distance)&&distance>=0&&Number.isFinite(point?.distance)&&point.distance<=80&&validPoint(point.location)) costs[bay.id]={duration,distance,snap:point};});
  return costs;
}
export async function planRoadJourney(venue,target,profile,pickup,options={},request=requestRoad) {
  let plan
  if(venue.roadOnly){
    plan={bay:venue.dropoffs[0],indoor:{nodes:[],edges:[],distance:0,seconds:0},alternatives:[],warnings:[]}
  }else{
  if(!planJourney(venue,target,profile,pickup,options))return null;
  const bays=venue.dropoffs;
  if(bays.length>90)throw new Error('This venue exceeds the public router entrance limit. Configure a dedicated routing service or curate its drop-off bays.');
  const coordinates=[pickup,...bays].map(coordinate).join(';');
  const table=await request(`table/v1/driving/${coordinates}?sources=0&destinations=${bays.map((_,i)=>i+1).join(';')}&annotations=duration,distance&generate_hints=false`);
  plan=planJourney(venue,target,profile,pickup,{...options,roadCosts:readRoadCosts(table,bays)});
  if(!plan)throw new Error('No drivable approach within 80 m of an eligible entrance was found. Try another station or pickup.');
  }
  const radius=venue.roadOnly?500:80
  const result=await request(`route/v1/driving/${coordinate(pickup)};${coordinate(plan.bay)}?overview=full&geometries=geojson&steps=true&alternatives=true&generate_hints=false&radiuses=250;${radius}`);
  if(!Array.isArray(result.routes)||!result.routes.length)throw new Error('The road service returned incomplete route geometry. Please retry.')
  const end=result.waypoints?.[1],start=result.waypoints?.[0];
  if(!end||!start||!validPoint(end.location)||!validPoint(start.location)||!Number.isFinite(end.distance)||end.distance>radius||!Number.isFinite(start.distance)||start.distance>250)throw new Error('The road approach is too far from the selected pickup or entrance.');
  const roads=[],seen=new Set()
  for(const road of [...(result.routes||[])].sort((a,b)=>a.duration-b.duration||a.distance-b.distance)){
    const points=road.geometry?.coordinates
    if(!Number.isFinite(road.distance)||!Number.isFinite(road.duration)||road.distance<0||road.duration<0||!points?.length||!points.every(validPoint)||!Array.isArray(road.legs))continue
    const key=JSON.stringify(points)
    if(seen.has(key))continue
    seen.add(key)
    const steps=road.legs.flatMap(l=>l.steps||[])
    const via=road.legs[0]?.summary||steps.filter(s=>s.name).sort((a,b)=>b.distance-a.distance)[0]?.name
    roads.push({distance:road.distance,seconds:road.duration+(plan.bay.roadDelaySeconds||0),geometry:road.geometry,steps,via,start,end,provider:'OSRM / OpenStreetMap'})
  }
  if(!roads.length)throw new Error('The road service returned incomplete route geometry. Please retry.')
  return selectRoad({...plan,roads,warnings:[...plan.warnings,`Road endpoint is ${Math.round(end.distance)} m from the selected destination. The curb-to-door connection and stopping permission are unverified.`,'Driving times use road data, not live traffic.']},0)
}
export function selectRoad(plan,index){
  const road=plan.roads[index]
  return {...plan,roadIndex:index,road,roadDistance:road.distance,roadSeconds:road.seconds}
}
export function roadInstruction(step) {
  const {type,modifier,exit}=step.maneuver||{},road=step.name?` onto ${step.name}`:'';
  if(type==='depart')return step.name?'Start on '+step.name+'.':'Follow the highlighted road.'
  if(type==='on ramp'||type==='off ramp')return 'Take the '+(modifier?modifier+' ':'')+(type==='off ramp'?'exit':'ramp')+(step.destinations?' toward '+step.destinations:road)+'.'
  if(type==='end of road')return 'At the end of the road, turn '+(modifier||'as shown')+road+'.'
  if(type==='exit roundabout'||type==='exit rotary')return 'Exit the roundabout'+road+'.'
  if(type==='arrive')return 'Near drop-off. Check where stopping is allowed.';
  if(type==='roundabout'||type==='rotary')return `At the roundabout, take exit ${exit||'shown'}${road}.`;
  return `${type==='turn'?'Turn':type==='merge'?'Merge':type==='fork'?'Keep':'Continue'}${modifier?' '+modifier:''}${road}.`;
}
export function pointAlongRoute(points,progress) {
  if(!points?.length)return null;
  const lengths=points.slice(1).map((p,i)=>Math.hypot((p[0]-points[i][0])*Math.cos(p[1]*Math.PI/180),p[1]-points[i][1]));
  let remaining=lengths.reduce((a,b)=>a+b,0)*Math.max(0,Math.min(1,progress));
  for(let i=0;i<lengths.length;i++){if(remaining<=lengths[i]&&lengths[i]>0){const t=remaining/lengths[i];return [points[i][0]+(points[i+1][0]-points[i][0])*t,points[i][1]+(points[i+1][1]-points[i][1])*t];}remaining-=lengths[i];}
  return points.at(-1);
}
