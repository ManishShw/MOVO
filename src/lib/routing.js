export const profiles = {
  wheelchair: { speed: 0.9, stepFree: true, minWidth: 0.9, maxSlope: 0.0833, walkWeight: 2.6 },
  senior: { speed: 0.65, stepFree: true, minWidth: 0, maxSlope: 0.1, walkWeight: 3.8 },
  vision: { speed: 0.8, stepFree: false, minWidth: 0, maxSlope: 0.15, walkWeight: 1.8 },
  standard: { speed: 1.3, stepFree: false, minWidth: 0, maxSlope: 1, walkWeight: 1 },
};
export function haversine(a, b) {
  const r = Math.PI / 180, dlat = (b.lat-a.lat)*r, dlon=(b.lon-a.lon)*r;
  return 6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlon/2)**2)));
}
export function validateVenue(v) {
  if (!v || v.schemaVersion !== 1 || typeof v.id !== 'string' || !v.id || typeof v.name !== 'string' || !v.name || !Number.isFinite(v.lat) || !Number.isFinite(v.lon) || !Array.isArray(v.nodes) || !v.nodes.length || !Array.isArray(v.edges) || !Array.isArray(v.dropoffs)) throw new Error('Expected a version 1 venue with name, coordinates, nodes, edges and dropoffs.');
  if (v.nodes.length > 10000 || v.edges.length > 50000) throw new Error('Venue exceeds the prototype graph size limit.');
  const ids = new Set();
  for (const n of v.nodes) {
    if (!n.id || ids.has(n.id) || typeof n.name !== 'string' || !Number.isFinite(n.lat) || !Number.isFinite(n.lon) || Math.abs(n.lat)>90 || Math.abs(n.lon)>180 || !Number.isFinite(n.level)) throw new Error('Nodes need unique IDs, names, valid coordinates and numeric levels.');
    ids.add(n.id);
  }
  const edges = new Set();
  for (const e of v.edges) {
    if (!e.id || edges.has(e.id) || !ids.has(e.source) || !ids.has(e.target) || ![1,2,3,4,5,6,7].includes(e.mode) || typeof e.bidirectional !== 'boolean') throw new Error('Invalid edge ID, endpoint, pathway mode or direction.');
    for (const k of ['length','wheelchairLength','seconds','wheelchairSeconds','width']) if (e[k]!=null && (!Number.isFinite(e[k]) || e[k]<0)) throw new Error(`Invalid edge ${k}.`);
    if (e.slope!=null && !Number.isFinite(e.slope)) throw new Error('Invalid slope.');
    edges.add(e.id);
  }
  const bays = new Set();
  for (const d of v.dropoffs) {
    if (!d.id || bays.has(d.id) || !ids.has(d.nodeId) || !Number.isFinite(d.lat) || !Number.isFinite(d.lon) || (d.roadDelaySeconds != null && (!Number.isFinite(d.roadDelaySeconds) || d.roadDelaySeconds < 0))) throw new Error('Invalid drop-off ID, coordinates, node or road delay.');
    bays.add(d.id);
  }
  return v;
}
function usable(edge, from, to, profile, options) {
  if (edge.status === 'closed' || options.blocked?.includes(edge.facilityId) || options.blocked?.includes(edge.id)) return false;
  if (profile.stepFree && ([2,4].includes(edge.mode) || (edge.stairs != null && edge.stairs !== 0) || from.wheelchair === false || to.wheelchair === false)) return false;
  if (edge.width != null && edge.width < profile.minWidth) return false;
  if (edge.slope != null && Math.abs(edge.slope) > profile.maxSlope) return false;
  if (options.strict && profile.stepFree && (edge.width == null || (edge.mode !== 5 && edge.slope == null) || edge.status !== 'open')) return false;
  return true;
}
function metrics(edge, from, to, profile, key) {
  const suppliedLength = profile.stepFree ? (edge.wheelchairLength ?? edge.length) : edge.length;
  const distance = suppliedLength ?? (edge.mode === 5 ? 0 : Math.max(1,haversine(from,to)));
  const suppliedSeconds = profile.stepFree ? (edge.wheelchairSeconds ?? edge.seconds) : edge.seconds;
  const seconds = suppliedSeconds ?? (edge.mode === 5 ? 45 : distance/profile.speed);
  const cost = seconds + distance * profile.walkWeight + (key==='vision' && edge.tactile !== true ? distance*1.5 : 0) + (edge.mode===2 ? 25 : 0);
  return {distance, seconds, cost, estimated: suppliedLength == null || suppliedSeconds == null};
}
export function shortestPath(venue, start, target, key='wheelchair', options={}) {
  const profile = profiles[key] || profiles.wheelchair;
  const nodes = new Map(venue.nodes.map(n=>[n.id,n]));
  if (!nodes.has(start) || !nodes.has(target)) return null;
  const adj = new Map(venue.nodes.map(n=>[n.id,[]]));
  for (const e of venue.edges) {
    adj.get(e.source)?.push(e);
    if (e.bidirectional) adj.get(e.target)?.push({...e,source:e.target,target:e.source});
  }
  // Pareto labels retain shorter feasible routes under a walking-distance budget.
  const limit=options.maxDistance ?? Infinity, frontier=[{node:start,cost:0,distance:0,seconds:0,prev:null,edge:null}], labels=new Map([[start,[frontier[0]]]]);
  while(frontier.length) {
    frontier.sort((a,b)=>b.cost-a.cost);
    const current=frontier.pop();
    if(current.discarded) continue;
    if(current.node===target) {
      const path=[], edges=[]; let cursor=current;
      while(cursor) { path.unshift(nodes.get(cursor.node)); if(cursor.edge) edges.unshift(cursor.edge); cursor=cursor.prev; }
      return {nodes:path,edges,distance:current.distance,seconds:current.seconds,cost:current.cost};
    }
    for(const edge of adj.get(current.node)||[]) {
      const to=nodes.get(edge.target), from=nodes.get(current.node);
      if(!to || !usable(edge,from,to,profile,options)) continue;
      const m=metrics(edge,from,to,profile,key), distance=current.distance+m.distance, cost=current.cost+m.cost;
      if(distance>limit) continue;
      const existing=labels.get(to.id)||[];
      if(existing.some(l=>l.cost<=cost && l.distance<=distance)) continue;
      for(const l of existing) if(cost<=l.cost && distance<=l.distance) l.discarded=true;
      const next={node:to.id,cost,distance,seconds:current.seconds+m.seconds,prev:current,edge:{...edge,...m}};
      labels.set(to.id,[...existing.filter(l=>!l.discarded),next]);frontier.push(next);
    }
  }
  return null;
}
export function planJourney(venue, target, key, pickup, options={}) {
  const candidates=[];
  for(const bay of venue.dropoffs) {
    if(bay.status==='closed' || (profiles[key]?.stepFree && bay.accessible===false) || (options.designatedOnly && !bay.designated)) continue;
    const indoor=shortestPath(venue,bay.nodeId,target,key,options);
    if(!indoor) continue;
    // Supplied road costs exclude unreachable approaches without a straight-line fallback.
    const road=options.roadCosts?.[bay.id];
    if(options.roadCosts && (!road || !Number.isFinite(road.distance) || !Number.isFinite(road.duration))) continue;
    const roadDistance=road?.distance ?? haversine(pickup,bay)*1.3;
    const roadSeconds=(road?.duration ?? roadDistance/6.7)+(bay.roadDelaySeconds||0);
    candidates.push({bay,indoor,roadDistance,roadSeconds,score:roadSeconds+indoor.cost});
  }
  candidates.sort((a,b)=>a.score-b.score || a.bay.id.localeCompare(b.bay.id));
  if(!candidates.length) return null;
  const recommendedId=candidates[0].bay.id;
  const preferred=candidates.find(c=>c.bay.id===options.bayId);
  const best=preferred||candidates[0], warnings=[];
  if(!best.bay.designated) warnings.push('Entrance candidate only: a designated vehicle drop-off bay has not been verified.');
  if(best.indoor.edges.some(e=>e.width==null || e.slope==null)) warnings.push('Some corridor widths and slopes are not supplied by the feed.');
  if(best.indoor.edges.some(e=>e.status==='unknown')) warnings.push('Facility availability is not live. Confirm elevator service before travelling.');
  if(key==='vision' && best.indoor.edges.some(e=>e.tactile!==true)) warnings.push('A continuous tactile path has not been verified.');
  return {...best,recommendedId,selectionUnavailable:!!options.bayId&&!preferred,alternatives:candidates.filter(c=>c!==best),warnings};
}
export function instruction(edge, target, language='en') {
  const distance=Math.round(edge.distance??edge.length??0), name=edge.sign || target.name, level=target.levelName||`Level ${target.level}`;
  if(language==='hi') return edge.mode===5 ? `लिफ्ट से ${level} पर जाएँ।` : edge.mode===2 ? `${name} की ओर सीढ़ियाँ लें।` : `${distance} मीटर आगे ${name} की ओर जाएँ।`;
  if(language==='bn') return edge.mode===5 ? `লিফটে ${level}-এ যান।` : edge.mode===2 ? `${name}-এর দিকে সিঁড়ি ব্যবহার করুন।` : `${name}-এর দিকে ${distance} মিটার এগিয়ে যান।`;
  if(edge.mode===5) return `Take the elevator to ${level}.`;
  if(edge.mode===2) return `Take the stairs toward ${name}.`;
  if(edge.mode===4) return `Take the escalator toward ${name}.`;
  if(edge.mode===6 || edge.mode===7) return `Pass through the fare gate toward ${name}.`;
  return `Continue ${distance} m toward ${name}.`;
}
