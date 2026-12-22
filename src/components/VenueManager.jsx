import {useState,useEffect,useRef} from 'react'
import L from 'leaflet'
import {buildVenue} from '../lib/managed'

import './manager.css'

const uid=()=>crypto.randomUUID()
const types=['Railway station','Hospital','Airport','Mall','Other']
const kinds={entrance:'Entrance',platform:'Destination',waypoint:'Landmark'}
const modes={1:'Walkway',2:'Stairs',3:'Moving walkway',4:'Escalator',5:'Elevator',6:'Fare gate',7:'Exit gate'}
const emptyPoint={name:'',kind:'entrance',level:0,lat:'',lon:'',access:'unknown',bayLat:'',bayLon:''}
const emptyEdge={source:'',target:'',mode:1,bidirectional:true,status:'unknown',width:'',length:'',slope:''}
const options=items=>Object.entries(items).map(([k,v])=><option key={k} value={k}>{v}</option>)
const replace=(rows,item)=>rows.some(r=>r.id===item.id)?rows.map(r=>r.id===item.id?item:r):[...rows,item]
const number=v=>v===''?null:Number(v)
function EditorMap({draft,point,place}){
 const host=useRef(),map=useRef(),click=useRef()
 click.current=place
 useEffect(()=>{
  const first=draft.nodes[0]
  const m=map.current=L.map(host.current).setView(first?[first.lat,first.lon]:[0,0],first?18:2)
  L.tileLayer(import.meta.env.VITE_OSM_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:21,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(m)
  m.on('click',e=>click.current(e.latlng))
  const obs=new ResizeObserver(()=>m.invalidateSize())
  obs.observe(host.current)
  return()=>{obs.disconnect();m.remove()}
 },[])
 useEffect(()=>{
  const m=map.current,g=L.layerGroup().addTo(m)
  const lookup=new Map(draft.nodes.map(n=>[n.id,n]))
  const coord=n=>[+n.lat,+n.lon]
  for(const e of draft.edges){
   const a=lookup.get(e.source),b=lookup.get(e.target)
   if(a.level===+point.level||b.level===+point.level)L.polyline([coord(a),coord(b)],{color:e.status==='closed'?'#b94523':'#136249',interactive:false}).addTo(g)
  }
  for(const n of draft.nodes.filter(n=>n.level===+point.level)){
   const tip=document.createElement('span');tip.textContent=n.name
   L.circleMarker(coord(n),{radius:7,color:'#fff',fillColor:'#105443',fillOpacity:1}).bindTooltip(tip).addTo(g)
  }
  if(point.lat!==''&&point.lon!==''&&Math.abs(point.lat)<=90&&Math.abs(point.lon)<=180){
   L.circleMarker(coord(point),{radius:9,color:'#e46419',interactive:false}).addTo(g)
   m.setView(coord(point),Math.max(17,m.getZoom()),{animate:false})
  }
  return()=>g.remove()
 },[draft.nodes,draft.edges,point.level,point.lat,point.lon])
 return <div className="editor-map" ref={host} aria-label="Select point on map"/>
}

export default function VenueManager({managed,commit,open,back}){
 const [draft,setDraft]=useState(null),[point,P]=useState(emptyPoint),[edge,E]=useState(emptyEdge)
 const [error,warn]=useState(''),[tab,select]=useState('Points')
 function edit(v){
  setDraft(v);P(emptyPoint);E(emptyEdge);warn('');select('Points')
 }
 function save(){
  if(point.name||point.id||edge.id||edge.target)return warn('Add or update the current point or path before saving.')
  try{
   const v=buildVenue(draft)
   commit(replace(managed,v))
   edit(null)
  }catch(e){warn(e.message)}
 }
 function remove(v){
  if(!confirm('Remove '+v.name+' from this browser?'))return
  try{commit(managed.filter(x=>x.id!==v.id),v.id)}catch(e){warn(e.message)}
 }
 const alert=error&&<p role="alert">{error}</p>
 if(!draft)return <section className="manager">
  <div className="mgr-row"><button className="secondary" onClick={back}>All venues</button>
   <button className="primary" onClick={()=>edit({schemaVersion:1,id:uid(),name:'',type:types[0],nodes:[],edges:[]})}>+ New venue</button></div>
  <p>Saved in this browser. Open a venue to plan a route. Export a copy before clearing site data.</p>
  {alert}
  {!managed.length&&<div className="mgr-empty">Create your first venue by marking an entrance and a destination, then connect them with a path.</div>}
  {managed.map(v=><article key={v.id}><h3>{v.name}</h3><small>{v.type} · {v.nodes.length} points · {v.edges.length} paths</small>
   <div className="mgr-row"><button className="primary" onClick={()=>open(v)}>Open</button><button className="secondary" onClick={()=>edit(v)}>Edit</button>
   <a className="secondary" download={v.id+'.json'} href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(v,null,2))}>Export</a>
   <button className="secondary" onClick={()=>remove(v)}>Delete</button></div></article>)}
 </section>
 const nodes=draft.nodes
 const byId=id=>nodes.find(n=>n.id===id)
 const update=patch=>setDraft({...draft,...patch})
 const place=({lat,lng})=>{if(tab==='Points')P(old=>({...old,lat:lat.toFixed(7),lon:lng.toFixed(7)}))}
 function locate(){
  if(!navigator.geolocation)return warn('Location unavailable. Enter coordinates or tap the map.')
  navigator.geolocation.getCurrentPosition(({coords})=>{
   place({lat:coords.latitude,lng:coords.longitude})
   warn('Device estimate ±'+Math.ceil(coords.accuracy)+' m. Verify the point on the map.')
  },()=>warn('Location unavailable. Enter coordinates or tap the map.'),{enableHighAccuracy:true,timeout:10000})
 }
 const resolve=n=>n.name+' · L'+n.level
 function addPoint(e){
  e.preventDefault()
  if(!point.name.trim())return warn('Name this point.')
  if(point.kind==='entrance'&&((point.bayLat==='')!==(point.bayLon==='')))return warn('Enter both bay coordinates or leave both blank.')
  const n={...point,id:point.id||uid(),name:point.name.trim(),lat:+point.lat,lon:+point.lon,level:+point.level,levelName:point.levelName?.trim()||'Level '+point.level,
    wheelchair:point.access==='unknown'?null:point.access==='yes',bayLat:number(point.bayLat),bayLon:number(point.bayLon)}
  update({nodes:replace(nodes,n)})
  P({...emptyPoint,kind:'platform',level:n.level,levelName:n.levelName})
  warn('')
 }
 function addPath(e){
  e.preventDefault()
  const a=byId(edge.source),b=byId(edge.target)
  if(!a||!b||a===b)return warn('Choose two different points.')
  if(a.level!==b.level&&+edge.mode===1&&edge.slope==='')return warn('For a ramp between levels, enter the slope. Otherwise choose stairs, escalator or elevator.')
  const item={...edge,id:edge.id||uid(),mode:+edge.mode,width:number(edge.width),slope:number(edge.slope),length:number(edge.length)}
  update({edges:replace(draft.edges,item)});E({...emptyEdge,source:item.target});warn('')
 }
 const numeric=(item,set,key,label,min,max,required=false)=><label>{label}<input type="number" step="any" min={min} max={max} required={required} value={item[key]??''} onChange={e=>set({...item,[key]:e.target.value})}/></label>
 const pointOptions=nodes.map(n=><option key={n.id} value={n.id}>{resolve(n)}</option>)
 return <section className="manager">
  <div className="mgr-grid"><label>Venue name<input value={draft.name} onChange={e=>update({name:e.target.value})}/></label>
   <label>Venue type<select value={draft.type} onChange={e=>update({type:e.target.value})}>{types.map(t=><option key={t}>{t}</option>)}</select></label></div>
  <div className="mgr-row">{['Points','Paths'].map(name=><button key={name} aria-pressed={tab===name} className={tab===name?'primary':'secondary'} onClick={()=>{warn('');select(name)}}>{name} ({name==='Points'?nodes.length:draft.edges.length})</button>)}</div>
  <EditorMap draft={draft} point={point} place={place}/>
  {tab==='Points'?<>
   <small>Tap the map or enter coordinates. Showing level {point.level}. <button className="mgr-locate" onClick={locate}>Use my location</button></small>
   <form onSubmit={addPoint}>
    <label>Point name<input required value={point.name} onChange={e=>P({...point,name:e.target.value})}/></label>
    <label>Point type<select value={point.kind} onChange={e=>P({...point,kind:e.target.value})}>{options(kinds)}</select></label>
    {numeric(point,P,'lat','Latitude',-90,90,true)}{numeric(point,P,'lon','Longitude',-180,180,true)}
    <label>Floor number<input type="number" required value={point.level} onChange={e=>P({...point,level:e.target.value,levelName:''})}/></label>
    <label>Floor name<input placeholder="Optional" value={point.levelName||''} onChange={e=>P({...point,levelName:e.target.value})}/></label>
    <label>Wheelchair access<select value={point.access} onChange={e=>P({...point,access:e.target.value})}>{options({unknown:'Unknown',yes:'Yes',no:'No'})}</select></label>
    {point.kind==='entrance'&&<details><summary>Drop-off bay</summary>
     <small>Blank coordinates use the entrance as an unverified approach.</small>
     {numeric(point,P,'bayLat','Bay latitude',-90,90)}{numeric(point,P,'bayLon','Bay longitude',-180,180)}
     <label><input type="checkbox" checked={!!point.designated} onChange={e=>P({...point,designated:e.target.checked})}/> Designated bay</label>
    </details>}
    <button className="primary">{point.id?'Update point':'Add point'}</button>
    {(point.id||point.name)&&<button type="button" className="secondary" onClick={()=>{P(emptyPoint);warn('')}}>Clear point</button>}
   </form>
   {nodes.map(n=><div className="mgr-item" key={n.id}><span>{resolve(n)}<small>{kinds[n.kind]}</small></span>
    <button onClick={()=>P({...n,bayLat:n.bayLat??'',bayLon:n.bayLon??''})}>Edit</button>
    <button onClick={()=>{
     if(draft.edges.some(e=>[e.source,e.target].includes(n.id)))return warn('Remove connected paths first.')
     update({nodes:nodes.filter(x=>x!==n)});P(emptyPoint);E(emptyEdge);warn('')
    }}>Remove</button></div>)}
  </>:<>
   <form onSubmit={addPath}>
    {['source','target'].map(key=><label key={key}>{key==='source'?'From':'To'}<select required value={edge[key]} onChange={e=>{E({...edge,[key]:e.target.value});if(key==='source'&&e.target.value)P({...emptyPoint,level:byId(e.target.value).level})}}><option value="">Select point</option>{pointOptions}</select></label>)}
    <label>Path type<select value={edge.mode} onChange={e=>E({...edge,mode:e.target.value})}>{options(modes)}</select></label>
    <label>Status<select value={edge.status} onChange={e=>E({...edge,status:e.target.value})}>{options({unknown:'Unknown',open:'Open',closed:'Closed'})}</select></label>
    {numeric(edge,E,'length','Length (m)',0)}{numeric(edge,E,'width','Width (m)',0)}
    {numeric(edge,E,'slope','Slope (0.05 = 5%)',0)}
    <label><input type="checkbox" checked={edge.bidirectional} onChange={e=>E({...edge,bidirectional:e.target.checked})}/> Both directions</label>
    <small>Blank length uses an estimate. Leave unverified measurements empty.</small>
    <button className="primary">{edge.id?'Update path':'Add path'}</button>
    {(edge.id||edge.target)&&<button type="button" className="secondary" onClick={()=>{E(emptyEdge);warn('')}}>Clear path</button>}
   </form>
   {draft.edges.map(e=><div className="mgr-item" key={e.id}><span>{byId(e.source).name} {e.bidirectional?'↔':'→'} {byId(e.target).name}<small>{modes[e.mode]} · {e.status}</small></span>
    <button onClick={()=>E({...e,width:e.width??'',length:e.length??'',slope:e.slope??''})}>Edit</button>
    <button onClick={()=>{update({edges:draft.edges.filter(x=>x!==e)});E(emptyEdge)}}>Remove</button></div>)}
  </>}
  <footer>{alert}<div className="mgr-row"><button className="secondary" onClick={()=>edit(null)}>Cancel</button><button className="primary" onClick={save}>Save venue</button></div></footer>
 </section>
}
