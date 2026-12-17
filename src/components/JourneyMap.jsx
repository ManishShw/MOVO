import {useEffect,useRef,useState,useMemo} from 'react';
import {routeSampler} from '../lib/demo'
import {useCompass} from '../lib/useCompass'
import {listenForTwist} from '../lib/twist'
import L from 'leaflet';
import 'leaflet-rotate';
import 'leaflet/dist/leaflet.css';
import {direction as bearingBetween} from '../lib/live'
import {pointAlongRoute} from '../lib/roads';
export default function JourneyMap({motion,step,chooseRoad,dropName,tilted,demo,venue,route,mode,currentNode,floor,progress=0,pickup,gps,heading,sensor,north,toggleNorth,following,onPick,picking=false}) {
  const initialized=useRef(false),fitted=useRef(null)
  const hand=useRef(false),twisting=useRef(false)
  const [manualAngle,setManualAngle]=useState(false)
  const [exploring,setExploring]=useState(false)
  const [followDemo,setFollowDemo]=useState(false)
  function recenter(){
    map.current.stop()
    if(sim)setFollowDemo(true)
    setExploring(false)
  }
  function restore(){
    if(!hand.current){toggleNorth();return}
    hand.current=false
    setManualAngle(false)
    if(motion&&following){
      map.current.setBearing(north?0:-(heading??0))
      setBearing(map.current.getBearing())
      motion.draw?.(motion.fraction)
    }
  }
  const sim=motion&&mode==='outdoor'?route.road.geometry.coordinates:null
  const sample=useMemo(()=>sim?routeSampler(sim):null,[sim])
  if(sim)following=tilted||followDemo
  const compass=useCompass(sensor&&!north,heading)
  const rotating=!north&&(sensor||following)
  const host=useRef(null),map=useRef(null),moving=useRef(null),layer=useRef(null),clickHandler=useRef({onPick,picking});
  clickHandler.current={onPick,picking};const [tileError,setTileError]=useState(false);
  useEffect(()=>{
    const m=L.map(host.current,{rotate:true,rotateControl:false,touchRotate:false,shiftKeyRotate:false,zoomAnimation:false,fadeAnimation:false,zoomControl:false,scrollWheelZoom:true}).setView(venue.dropoffs.length?[venue.lat,venue.lon]:pickup?[pickup.lat,pickup.lon]:[0,0],venue.dropoffs.length||pickup?15:2);map.current=m;
    // Pitch the map plane while keeping controls and OSM attribution upright.
    const plane=document.createElement('div')
    plane.className='road-plane'
    const pane=m.getPane('mapPane')
    pane.before(plane);plane.appendChild(pane)
    const stopTwist=listenForTwist(host.current,delta=>{
      hand.current=twisting.current=true
      setManualAngle(true)
      m.setBearing(m.getBearing()+delta*180/Math.PI)
      setBearing(m.getBearing())
    },()=>{twisting.current=false},()=>{twisting.current=true})
    L.control.zoom({position:'topright'}).addTo(m);
    const tiles=L.tileLayer(import.meta.env.VITE_OSM_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:21,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',referrerPolicy:'strict-origin-when-cross-origin'}).addTo(m);
    tiles.on('tileerror',()=>setTileError(true));
    m.on('click',e=>{if(clickHandler.current.picking)clickHandler.current.onPick?.({lat:e.latlng.lat,lon:e.latlng.lng});});
    const resize=new ResizeObserver(()=>{if(map.current===m)m.invalidateSize({animate:false})});resize.observe(host.current);
    return()=>{stopTwist();resize.disconnect();m.remove();plane.remove();map.current=null;};
  },[venue.id]);
  useEffect(()=>{
    const m=map.current;if(!m)return;layer.current?.remove();const group=L.featureGroup().addTo(m);layer.current=group;
    const coord=n=>[n.lat,n.lon],tip=text=>{const el=document.createElement('span');el.textContent=text;return el;};
    const dot=(n,color,label,radius=7)=>L.circleMarker(coord(n),{radius,color:'#fff',weight:3,fillColor:color,fillOpacity:1}).bindTooltip(tip(label)).addTo(group);
    if(mode==='outdoor') {
      if(pickup)dot(pickup,'#245da1','Pickup');
      for(const bay of venue.dropoffs)dot(bay,route?.bay.id===bay.id?'#176b4d':'#8a977e',bay.name||dropName,route?.bay.id===bay.id?9:4);
      if(route?.road){
        const comparing=chooseRoad&&route.roads.length>1&&!picking
        const paths=comparing?route.roads.map((road,index)=>({road,index})).sort((a,b)=>Number(a.index===route.roadIndex)-Number(b.index===route.roadIndex)):[{road:route.road,index:route.roadIndex}]
        for(const {road,index} of paths){
          const active=road===route.road
          const points=road.geometry.coordinates.map(([lon,lat])=>[lat,lon])
          const color=active?'#086747':'#657bb5'
          L.polyline(points,{color:'#fff',weight:10,interactive:false}).addTo(group)
          L.polyline(points,{color,weight:6,interactive:false}).addTo(group)
          if(comparing){
            const label='Route '+(index+1)+' · '+Math.ceil(road.seconds/60)+' min'+(index===0?' · Recommended':'')
            const line=L.polyline(points,{className:'road-choice road-'+index,weight:20,opacity:0,bubblingMouseEvents:false}).addTo(group)
            line.bindTooltip(tip(label),{sticky:true})
            line.on('click',()=>chooseRoad(index))
            const [x,y]=pointAlongRoute(road.geometry.coordinates,.5+(index%2?.11:-.11))
            const marker=L.marker([y,x],{title:label,alt:label,keyboard:true,zIndexOffset:active?200:0,icon:L.divIcon({className:'road-time'+(active?' selected':''),iconSize:[72,32],iconAnchor:[36,16],html:(index===0?'★ ':'')+Math.ceil(road.seconds/60)+' min'})}).addTo(group)
            marker.on('click',()=>chooseRoad(index))
          }
        }

        const [lon,lat]=route.road.end.location;
        if(route.road.end.distance>2)L.polyline([[lat,lon],coord(route.bay)],{color:'#b87420',weight:3,dashArray:'5 6'}).bindTooltip(tip('Unverified connection from road to entrance')).addTo(group);
        const [startLon,startLat]=route.road.start.location;
        if(route.road.start.distance>2)L.polyline([coord(pickup),[startLat,startLon]],{color:'#b87420',weight:3,dashArray:'5 6'}).bindTooltip(tip('Connection to pickup road is unverified')).addTo(group);
        dot({lat,lon},'#cc8b21','Road approach · stopping permission unverified',7);
      }
    } else {
      const lookup=new Map(venue.nodes.map(n=>[n.id,n])),seen=new Set(),visible=n=>floor==='all'||String(n.level)===String(floor);
      for(const edge of venue.edges){const a=lookup.get(edge.source),b=lookup.get(edge.target),key=[edge.source,edge.target].sort().join('|');if(!a||!b||(!visible(a)&&!visible(b))||seen.has(key))continue;seen.add(key);L.polyline([coord(a),coord(b)],{color:edge.mode===5?'#335f9a':edge.mode===2?'#a57440':'#778f85',weight:edge.mode===5?4:2,opacity:.65,dashArray:edge.mode===2?'3 4':null}).addTo(group);}
      const nodes=route?.indoor.nodes||[];
      nodes.slice(1).forEach((n,i)=>{if(visible(n)||visible(nodes[i]))L.polyline([coord(nodes[i]),coord(n)],{color:'#087a4c',weight:6}).addTo(group);});
      venue.nodes.filter(n=>visible(n)&&(n.kind==='entrance'||n.kind==='platform')).forEach(n=>dot(n,n.kind==='entrance'?'#176b4d':'#3c6598',`${n.name} · ${n.levelName||n.level}`,5));
    }
    const transfer=mode==='indoor'&&route&&!route.road&&floor==='all'?route.indoor.nodes:null
    const bounds=transfer?L.latLngBounds(transfer.map(coord)):group.getBounds()
    const fitKey=transfer||route?.roads||venue
    if(transfer)dot(transfer.at(-1),'#ab421e',transfer.at(-1).name,9)
    if(!following&&!demo&&bounds.isValid()&&(fitted.current!==fitKey||!route||picking)){
      fitted.current=fitKey
      if(transfer&&innerWidth<=800){
        const sheet=host.current.closest('.maps').querySelector('.sheet')
        m.fitBounds(bounds,{animate:false,paddingTopLeft:[74,96],paddingBottomRight:[105,sheet.offsetHeight+42],maxZoom:21})
      }else m.fitBounds(bounds,{animate:false,paddingTopLeft:[innerWidth>800?425:32,130],paddingBottomRight:[45,innerWidth>800?70:Math.min(310,innerHeight*.43)],maxZoom:mode==='indoor'?19:16});
    }
    return()=>group.remove();
  },[venue,route,mode,floor,pickup,dropName,following,demo,chooseRoad,picking]);
  useEffect(()=>{
    const m=map.current;if(!m)return;moving.current?.remove();
    const p=mode==='outdoor'&&!sim&&progress>0?pointAlongRoute(route?.road?.geometry.coordinates,progress):mode==='indoor'&&!following&&currentNode&&(floor==='all'||String(currentNode.level)===String(floor))?[currentNode.lon,currentNode.lat]:null;
    if(p)moving.current=L.circleMarker([p[1],p[0]],{radius:9,color:'#fff',weight:3,fillColor:'#e59820',fillOpacity:1}).addTo(m);
  },[route,mode,progress,currentNode,floor,tilted,following,sim]);
  const position=mode==='indoor'?currentNode:gps
  const lat=position?.lat,lon=position?.lon
  const navigating=following||!!sim
  useEffect(()=>{
    if(!navigating){
      setExploring(false)
      setFollowDemo(false)
      return
    }
    const m=map.current
    const pan=()=>{if(!twisting.current)setExploring(true)}
    m.on('dragstart',pan)
    return()=>{m.off('dragstart',pan)}
  },[navigating,venue.id])
  const arrowHeading=(mode==='indoor'||sim?heading:compass??heading)??0
  const arrow=useRef(null),dial=useRef(null)
  const visible=navigating&&(!!motion||lat!=null&&lon!=null)
  useEffect(()=>{
    if(!visible)return
    const icon=L.divIcon({
      className:'navigation-arrow',iconSize:[42,42],iconAnchor:[21,21],
      html:'<svg role="img" aria-label="Current location" viewBox="0 0 42 42"><path d="M21 3 L37 37 L21 30 L5 37 Z" fill="#1465ed" stroke="white" stroke-width="3" stroke-linejoin="round"/><path d="M21 8 L33 33 L21 28 Z" fill="#083fbb"/></svg>'
    })
    arrow.current=L.marker(map.current.getCenter(),{icon,interactive:false,keyboard:false,rotateWithView:true,zIndexOffset:1000}).addTo(map.current)
    return()=>{arrow.current.remove();arrow.current=null}
  },[visible])
  useEffect(()=>{
    if(!motion&&arrow.current)arrow.current.setLatLng([lat,lon]).setRotation(arrowHeading*Math.PI/180)
  },[motion,visible,lat,lon,arrowHeading])
  useEffect(()=>{
    if(!motion||!arrow.current)return
    const m=map.current,marker=arrow.current
    const end=route.indoor.nodes[step+1]||currentNode
    const at=sample||(t=>({lat:currentNode.lat+t*(end.lat-currentNode.lat),lon:currentNode.lon+t*(end.lon-currentNode.lon)}))
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    const look=Math.min(.02,12/Math.max(1,route.roadDistance))
    let last=0
    function draw(t){
      const now=performance.now()
      if(reduced&&last&&now-last<450&&t<1)return
      last=now
      const p=at(t),pos=L.latLng(p.lat,p.lon)
      const course=sample?bearingBetween(at(t-look),at(t+look)):heading
      if(following&&!initialized.current&&!exploring){
        m.setView(pos,sample?16:19,{animate:false})
        initialized.current=true
      }
      if(following&&!twisting.current&&!exploring){
        const desired=north?0:-(course??0)
        const delta=((desired-m.getBearing()+540)%360+360)%360-180
        if(!hand.current&&Math.abs(delta)>.1){
          m.setBearing(m.getBearing()+delta*(reduced?1:.16))
          if(dial.current)dial.current.style.transform='rotate('+m.getBearing()+'deg)'
        }
        const offset=m.latLngToContainerPoint(pos).subtract(m.getSize().divideBy(2))
          .add([innerWidth>800?-180:0,innerWidth>800?0:85]).round()
        if(offset.x||offset.y)m.panBy(offset,{animate:false})
      }
      marker.setLatLng(pos).setRotation((course??0)*Math.PI/180)
    }
    motion.draw=draw
    draw(motion.fraction)
    return()=>{motion.draw=null}
  },[motion,following,heading,sample,route,currentNode,step,north,exploring])
  useEffect(()=>{
    if(!following){initialized.current=false;fitted.current=null;return}
    if(motion||twisting.current||exploring)return
    if(lat==null||lon==null)return
    const m=map.current,p=[lat,lon]
    if(initialized.current)m.panTo(p,{animate:false})
    else {m.setView(p,mode==="indoor"?19:17,{animate:false});initialized.current=true}
    m.panBy([innerWidth>800?-180:0,innerWidth>800?0:85],{animate:false})
  },[lat,lon,mode,route,following,floor,tilted,motion,exploring])
  const [bearing,setBearing]=useState(0)
  useEffect(()=>{
    const m=map.current
    if(!m||manualAngle||exploring||motion&&following)return
    const direction=compass??(following?heading:null)
    const target=rotating&&Number.isFinite(direction)?-direction:0
    const start=m.getBearing(),delta=((target-start+540)%360+360)%360-180
    if(Math.abs(delta)<.1)return
    let frame
    const t=performance.now()
    function animate(now){
      if(hand.current||twisting.current)return
      const f=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,(now-t)/(compass==null?360:135)))
      const angle=start+delta*f*(2-f)
      m.setBearing(angle);setBearing(angle)
      if(f<1)frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
    return()=>cancelAnimationFrame(frame)
  },[heading,compass,rotating,following,mode,motion,manualAngle,exploring])
  return <div className={`osm-wrapper ${tilted?'road-3d':''} ${picking?'picking-location':''}`}><div className="osm-map" ref={host} role="region" aria-label="OpenStreetMap street map"/>
    {exploring&&navigating?<button className="north-toggle" onClick={recenter}>Recenter</button>:
      <button className="north-toggle" aria-label={manualAngle?(rotating?'Resume automatic rotation':'Reset to north up'):rotating?'Switch to north up':'Follow phone heading'} onClick={restore}><b ref={dial} style={{transform:'rotate('+bearing+'deg)'}}>N</b>{manualAngle?(rotating?'Follow':'Reset'):!rotating?'North up':compass!=null?'Compass':following?'Follow':'Waiting…'}</button>}{picking&&<div className="map-pick-hint">Click a road to set your {picking}. You can also enter coordinates.</div>}{tileError&&<div className="tile-error" role="status">Some map tiles could not load. Check your connection, then reload.</div>}<a className="fix-map" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">Report a map issue</a></div>;
}
