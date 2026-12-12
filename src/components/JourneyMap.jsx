import { useMemo, useState } from 'react';
import { Plus, Minus, LocateFixed } from 'lucide-react';
export default function JourneyMap({venue,route,mode,currentNode,floor,progress=0,pickup}) {
  const [zoom,setZoom]=useState(1);
  const bounds=useMemo(()=>{
    const points=mode==='outdoor'?[pickup,{lat:venue.lat,lon:venue.lon},...(route?[route.bay]:[])]:venue.nodes;
    const lats=points.map(n=>n.lat),lons=points.map(n=>n.lon),midLat=(Math.max(...lats)+Math.min(...lats))/2,midLon=(Math.max(...lons)+Math.min(...lons))/2;
    const dx=Math.max((Math.max(...lons)-Math.min(...lons))*82000,100),dy=Math.max((Math.max(...lats)-Math.min(...lats))*111000,100),scale=Math.min(620/dx,350/dy);
    return n=>[400+(n.lon-midLon)*82000*scale,260-(n.lat-midLat)*111000*scale];
  },[venue,mode,pickup,route]);
  const lookup=new Map(venue.nodes.map(n=>[n.id,n]));
  const indoor=route?.indoor.nodes||[],start=bounds(pickup),end=bounds(route?.bay||venue);
  const bend=[end[0],start[1]],car=progress<.5?[start[0]+(bend[0]-start[0])*progress*2,start[1]]:[end[0],start[1]+(end[1]-start[1])*(progress-.5)*2];
  const visible=n=>floor==='all'||String(n.level)===String(floor);
  const seen=new Set();
  return <div className="map-drawing">
    <svg viewBox="0 0 800 520" role="img" aria-label={mode==='outdoor'?'Illustrative outdoor route to the selected entrance':'Indoor pathway schematic from the supplied GTFS data'}>
      <defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="#b9c9be"/></pattern><pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line y2="7" stroke="#cbdccc" strokeWidth="2"/></pattern><filter id="shadow"><feDropShadow dx="0" dy="3" stdDeviation="4" floodOpacity=".12"/></filter></defs>
      <rect width="800" height="520" fill="#eef2ec"/><rect width="800" height="520" fill="url(#dots)" opacity=".65"/>
      <g transform={`translate(400 260) scale(${zoom}) translate(-400 -260)`}>
      {mode==='outdoor'?<>
        <path d="M-20 430 Q130 355 190 400 T390 540 L-20 540Z" fill="#c7e3e3"/><path d="M-10 420 Q130 345 195 390 T400 530" fill="none" stroke="#b2d2d0" strokeWidth="4"/>
        {[[38,50,105,70],[175,30,100,110],[312,30,125,90],[480,35,105,105],[640,35,120,100],[35,170,110,100],[190,180,120,75],[350,165,95,115],[505,190,100,80],[650,195,110,100],[300,335,130,90],[470,345,120,105],[635,345,120,105]].map((r,i)=><rect key={i} x={r[0]} y={r[1]} width={r[2]} height={r[3]} rx="7" fill={i===3||i===9?'#d4e3c6':'#e0e5dd'} stroke="#d5dcd1" strokeWidth="2"/>)}
        <path d="M0 150 H800 M0 310 H800 M160 0 V380 M460 0 V520 M620 0 V520" stroke="#fff" strokeWidth="20" fill="none"/><path d="M0 150 H800 M0 310 H800 M160 0 V380 M460 0 V520 M620 0 V520" stroke="#d9dfd5" strokeWidth="1" fill="none"/>
        <text x="35" y="143" className="street-label">CITY APPROACH</text><text x="478" y="304" className="street-label">STATION ACCESS</text><text x="68" y="466" className="water-label">BOSTON AREA</text>
        <polyline points={[start,bend,end].map(p=>p.join(',')).join(' ')} fill="none" stroke="white" strokeWidth="12" strokeLinejoin="round"/><polyline points={[start,bend,end].map(p=>p.join(',')).join(' ')} fill="none" stroke="#187b59" strokeWidth="6" strokeLinejoin="round" strokeDasharray="11 5"/>
        <circle cx={start[0]} cy={start[1]} r="10" fill="white" stroke="#187b59" strokeWidth="4"/>
        <g transform={`translate(${start[0]-35} ${start[1]-42})`}><rect width="115" height="28" rx="7" fill="white" filter="url(#shadow)"/><text x="12" y="19" className="map-label">Demo pickup</text></g>
        <g transform={`translate(${end[0]} ${end[1]})`}><circle r="32" fill="#187b59" opacity=".12"/><circle r="14" fill="#187b59" stroke="white" strokeWidth="4"/><path d="M-4 0 L-1 3 L5 -4" stroke="white" strokeWidth="2" fill="none"/><rect x="-80" y="28" width="160" height="44" rx="9" fill="white" filter="url(#shadow)"/><text y="47" textAnchor="middle" className="map-label">{venue.name}</text><text y="62" textAnchor="middle" className="map-sub-label">Selected entrance</text></g>
        {progress>0&&<g transform={`translate(${car[0]} ${car[1]})`}><circle r="17" fill="#213d33" stroke="white" strokeWidth="3"/><text textAnchor="middle" y="5" fill="white" fontSize="13">CAB</text></g>}
      </>:<>
        {venue.edges.map(e=>{const a=lookup.get(e.source),b=lookup.get(e.target),key=[e.source,e.target].sort().join('|');if(!a||!b||(!visible(a)&&!visible(b))||seen.has(key))return null;seen.add(key);const p=bounds(a),q=bounds(b);return <line key={e.id} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={e.mode===5?'#839dc4':e.mode===2?'#d7b792':'#c4d1c5'} strokeWidth={e.mode===5?4:2} strokeDasharray={e.mode===2?'3 3':undefined}/>;})}
        {indoor.slice(1).map((n,i)=>{const a=indoor[i];if(!visible(n)&&!visible(a))return null;const p=bounds(a),q=bounds(n);return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="#16845b" strokeWidth="6" strokeLinecap="round"/>;})}
        {venue.nodes.filter(n=>visible(n)&&(n.kind==='entrance'||n.kind==='platform')).map(n=>{const p=bounds(n),active=indoor.some(a=>a.id===n.id);return <g key={n.id}><circle cx={p[0]} cy={p[1]} r={active?7:4} fill={n.kind==='entrance'?'#14875c':'#748ca7'} stroke="white" strokeWidth="2"><title>{n.name}</title></circle>{active&&<text x={p[0]+12} y={p[1]-10} className="map-label outlined">{n.name.slice(0,38)}</text>}</g>;})}
        {currentNode&&visible(currentNode)&&<g transform={`translate(${bounds(currentNode).join(' ')})`}><circle r="18" fill="#ebb04c" opacity=".3"/><circle r="8" fill="#e9a536" stroke="white" strokeWidth="3"/></g>}
      </>}
      </g>
      <g transform="translate(750 42)"><circle r="21" fill="white" stroke="#d9e2d9"/><path d="M0 -12 L-5 7 L0 3 L5 7Z" fill="#395e4a"/><text y="-27" textAnchor="middle" className="map-sub-label">N</text></g>
    </svg>
    <div className="zoom-controls"><button aria-label="Zoom in" onClick={()=>setZoom(z=>Math.min(3,z+.25))}><Plus size={18}/></button><button aria-label="Zoom out" onClick={()=>setZoom(z=>Math.max(.6,z-.25))}><Minus size={18}/></button><button aria-label="Reset map zoom" onClick={()=>setZoom(1)}><LocateFixed size={18}/></button></div>
  </div>;
}
