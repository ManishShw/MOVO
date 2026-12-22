import PanelHandle,{DetailsButton,TripSections} from './components/PanelHandle'
import WheelchairTag from './components/WheelchairTag'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Accessibility, Search, ArrowLeft, ArrowUpRight, AudioLines, BadgeCheck, Building2, CarFront, Check, ChevronDown, CircleHelp, Compass, Database, Download, Eye, Footprints, Globe2, Layers, Leaf, MapPin, Navigation, Pause, PersonStanding, Play, RotateCcw, Route, Settings2, ShieldCheck, SlidersHorizontal, TrainFront, Upload, Users, Volume2, VolumeX, X } from 'lucide-react';
import { loadVenues } from './lib/data';
import IndoorPlan,{indoorTitle} from './components/IndoorPlan'
import {indoorStations} from './lib/stations'
import { instruction, validateVenue, shortestPath } from './lib/routing';
import { strings } from './lib/i18n';
import {usePlaceName} from './lib/usePlaceName'
import {usePreferences} from './lib/preferences'
import {useMapBack} from './lib/useMapBack'
import {useLive} from './lib/live';
import {demoClock} from './lib/demo'
import PlaceSearch,{nearby} from './components/PlaceSearch'
import {indoorHeading,nextTurn} from './lib/live'
import Dropoffs from './components/Dropoffs'
import {readManaged,writeManaged} from './lib/managed'
import {useIndoorPosition} from './lib/useIndoorPosition'
const VenueManager=lazy(()=>import('./components/VenueManager'))
import JourneyMap from './components/JourneyMap';
import IndoorArrow,{arrowText,usePhone} from './components/IndoorArrow'
import {useRoadJourney} from './lib/useRoadJourney';
import {roadInstruction} from './lib/roads';
const Venue3D=lazy(()=>import('./components/Venue3D'));
const emptyMap={id:'browse',name:'',nodes:[],edges:[],dropoffs:[]}
const mobilityIcons={wheelchair:Accessibility,senior:PersonStanding,vision:Eye,standard:Footprints};
const languages={en:'en-US',hi:'hi-IN',bn:'bn-IN'};
const formatDistance=m=>m>=1000?`${(m/1000).toFixed(1)} km`:`${Math.round(m)} m`;
function Modal({title,onClose,children}) {
  const ref=useRef(null);
  useEffect(()=>{const prev=document.activeElement;ref.current.showModal();return()=>{prev?.focus();};},[]);
  return <dialog ref={ref} className="modal" onCancel={onClose} onClick={e=>{if(e.target===ref.current)onClose();}}><header><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X/></button></header>{children}</dialog>;
}
export default function App(){
  const {values,change,persistent,restore}=usePreferences()
  const {language,contrast,large,voice,profile,escort,maxWalk,strict,designatedOnly}=values
  const setLanguage=change('language')
  const setContrast=change('contrast')
  const setLarge=change('large')
  const setVoice=change('voice')
  const setProfile=change('profile')
  const setEscort=change('escort')
  const setMaxWalk=change('maxWalk')
  const setStrict=change('strict')
  const setDesignatedOnly=change('designatedOnly')
  const [baseVenues,setVenues]=useState([]),[venueId,setVenueId]=useState(null),[target,setTarget]=useState('');
  const [source,setSource]=useState('Loading data'),[note,setNote]=useState(''),[loadError,setLoadError]=useState(''),[modal,setModal]=useState('');
  const [managed,setManaged]=useState(readManaged)
  const venues=useMemo(()=>[...managed,...baseVenues.filter(v=>!managed.some(m=>m.id===v.id))],[baseVenues,managed])
  function commitManaged(next,removed){
    writeManaged(next)
    setManaged(next)
    if(removed===venueId)clearTrip()
    else if(next.find(v=>v.id===venueId)!==managed.find(v=>v.id===venueId)){
      reset();setTarget('');setBay(null);setBlocked([])
      if(inside)setInsideFrom('')
      else clearTrip()
    }
  }
  const [blocked,setBlocked]=useState([]);
  const [mapMode,setMapMode]=useState('outdoor'),[view3d,setView3d]=useState(false),[floor,setFloor]=useState('all'),[stage,setStage]=useState('ready'),[running,setRunning]=useState(false),[progress,setProgress]=useState(0),[step,setStep]=useState(0),[checkpoint,setCheckpoint]=useState(''),[message,setMessage]=useState(''),[tab,setTab]=useState('route');
  const t=strings[language], fileInput=useRef(null), routeSection=useRef(null);
  const reload=()=>{setLoadError('');loadVenues().then(data=>{setVenues(data.venues);setSource(data.source);setNote(data.note||'');}).catch(e=>setLoadError(e.message));};
  useEffect(reload,[]);
  useEffect(()=>{document.documentElement.lang=language;},[language]);
  const [pickupPlace,setPickupPlace]=useState(null)
  const [drop,setDrop]=useState(null),[north,setNorth]=useState(false)
  const [bayId,setBay]=useState(null),[original,setOriginal]=useState(null)
  const stations=useMemo(()=>indoorStations(venues),[venues])
  const [venueFilter,setVenueFilter]=useState('')
  const filteredStations=stations.filter(v=>v.name.toLowerCase().includes(venueFilter.trim().toLowerCase()))
  const station=venues.find(v=>v.id===venueId)||stations.find(v=>v.id===venueId)||emptyMap
  const venue=useMemo(()=>drop?{...drop,roadOnly:true,id:'outdoor',nodes:[],edges:[],dropoffs:[{...drop,id:'destination'}]}:station,[drop,station])
  const suggestion=drop&&nearby(drop,venues)
  const browsing=venue===emptyMap
  const roadOnly=!!drop||browsing;
  const destination=venue?.nodes.find(n=>n.id===target);
  const pickup=pickupPlace
  const hasIndoor=!!(!roadOnly&&destination&&venue?.edges.length&&venue.dropoffs.length)
  const [insideFrom,setInsideFrom]=useState(null)
  const inside=insideFrom!==null
  const {chooseRoad,route:driveRoute,roadLoading,roadError,retryRoad}=useRoadJourney(venue,target,profile,pickup,{bayId,blocked,strict,designatedOnly,maxDistance:profile==='senior'?maxWalk:Infinity},!!pickup&&!browsing&&!inside)
  const insideRoute=useMemo(()=>{
    if(!insideFrom||!target||insideFrom===target)return null
    const indoor=shortestPath(venue,insideFrom,target,profile,{blocked,strict,maxDistance:profile==='senior'?maxWalk:Infinity})
    return indoor?{indoor}:null
  },[venue,insideFrom,target,profile,blocked,strict,maxWalk])
  const route=inside?insideRoute:driveRoute
  const [picking,setPicking]=useState(false),[locating,setLocating]=useState(false);
  const gpsRequest=useRef(0)
  const [deviceLocation,setDeviceLocation]=useState(null)
  const searchOrigin=deviceLocation||(!pickup?.example?pickup:null)
  const pickLocation=(point,initial=false)=>{gpsRequest.current++;setLocating(false);setPickupPlace(point);if(!initial)setPicking(false);};
  const [hideTools,setHideTools]=useState(false)
  const [panel,show]=useState('compact'),[manual,manualMode]=useState(false)
  function selectBay(id){
    reset();setBay(id);setModal('');setTab('route');show('compact');setCheckpoint('')
  }
  function openIndoor(){
    const pin=drop
    chooseDrop(suggestion);setOriginal(pin);setMapMode('indoor');show('compact');setModal('bays')
  }
  function chooseDrop(point){
    setOriginal(null);setBay(null)
    reset();setPicking(false);setMapMode('outdoor');setView3d(false);setTab('route')
    if(point.id){changeVenue(point.id);return}
    setDrop(point)
  }
  const beforePin=useRef('compact'),beforeDemo=useRef(null)
  function cancelPin(){setPicking(false);show(beforePin.current)}
  function pin(kind){beforePin.current=panel;if(kind==='pickup'){gpsRequest.current++;setLocating(false)}reset();setPicking(kind);show('compact');setMapMode('outdoor');setView3d(false)}
  const live=useLive(route,pickLocation)
  const quick=panel==='where'||panel==='origin'
  function quickSelect(point){
    if(panel==='origin'){
      pickLocation(point)
      show(browsing?'where':'compact')
    }else{
      chooseDrop(point)
      show('compact')
    }
  }
  const pickupName=usePlaceName(pickup,pickup?.device||pickup?.accuracy!=null?'Current location':'Pinned pickup',live.active)
  const dropName=usePlaceName(drop,'Pinned drop-off')||venue.name
  const bayName=roadOnly?dropName:route?.bay?.name
  useEffect(()=>{if(live.position)setDeviceLocation(live.position)},[live.position])
  useEffect(()=>{
    const root=document.querySelector('.maps')
    const el=root.querySelector(panel==='plan'&&!live.active?'.planner':'.sheet')
    if(!el)return
    const watch=new ResizeObserver(()=>root.style.setProperty('--sheet-height',el.offsetHeight+'px'))
    watch.observe(el);return()=>watch.disconnect()
  },[panel,venue,live.active])
  const [sensor,setSensor]=useState(false)
  function enableSensor(){
    setSensor(true)
    const requests=[window.DeviceOrientationEvent,window.DeviceMotionEvent].filter(api=>api?.requestPermission)
    if(requests.length)Promise.allSettled(requests.map(async api=>api.requestPermission())).then(results=>{
      if(results.every(r=>r.value!=='granted')){setSensor(false);setMessage('Motion access off. Using route direction.')}
    })
  }
  const begin=()=>{
    gpsRequest.current++;setLocating(false);setMessage('')
    reset();startView();enableSensor();setNorth(false);setPicking(false);show('compact');setMapMode('outdoor');live.start()
  }
  const enter=()=>{live.stop();manualMode(true);setStage('indoor');setStep(0);setMapMode('indoor');setFloor('all')}
  const [gpsNote,setGpsNote]=useState('')
  const locate=(initial=false)=>{
    const id=++gpsRequest.current
    const report=initial?setGpsNote:setMessage
    if(!navigator.geolocation){report('Your browser does not support location. Choose your pickup on the map.');return;}
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position=>{
      const here={device:true,lat:position.coords.latitude,lon:position.coords.longitude}
      if(id!==gpsRequest.current){if(initial)setDeviceLocation(old=>old||here);return}
      setDeviceLocation(here);setGpsNote("");pickLocation(here,initial);if(initial)return;setMessage(`Pickup set from GPS (accuracy approximately ${Math.round(position.coords.accuracy)} m). Indoor guidance appears where data is available.`);},error=>{if(id!==gpsRequest.current)return;setLocating(false);report(error.code===1?'Location permission was denied. Select a pickup on the map or enter coordinates.':'Could not get your location. Select a pickup on the map or enter coordinates.');},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
  };
  useEffect(()=>{
    const timer=setTimeout(()=>locate(true),0)
    return()=>{clearTimeout(timer);gpsRequest.current++}
  },[])
  function demo(){
    beforeDemo.current=pickup
    pickLocation({lat:42.3601,lon:-71.082,name:'Example pickup · Boston',example:true})
    changeVenue('place-sstat');setTarget('70079');show('compact')
  }
  const tracking=useIndoorPosition(manual&&stage==='indoor',route?.indoor,step,setStep)
  const currentNode=tracking.point??route?.indoor.nodes[Math.min(step,route.indoor.nodes.length-1)];
  const elevators=useMemo(()=>venue?[...new Map(venue.edges.filter(e=>e.mode===5).map(e=>[e.facilityId||e.id,{id:e.facilityId||e.id,name:e.facilityId?`Elevator ${e.facilityId}`:e.name||e.id}])).values()]:[],[venue]);
  const reset=()=>{if(manual)setSensor(false);manualMode(false);setRunning(false);setStage('ready');setProgress(0);setStep(0);setFloor('all');window.speechSynthesis?.cancel();};
  useEffect(()=>{reset();setMessage('');},[venueId,target,profile,pickup,strict,designatedOnly,maxWalk,blocked]);
  const motion=useMemo(()=>!manual&&route&&['outdoor','indoor'].includes(stage)
    ?demoClock(stage==='outdoor'?route.road:null):null,[manual,route,stage,step])
  function completeLeg(){
    if(stage==='outdoor'){
      setProgress(1)
      if(roadOnly){setRunning(false);setStage('arrived');return}
      setStage('indoor');setMapMode('indoor');setStep(0)
    }else if(stage==='indoor'){
      if(step>=route.indoor.edges.length-1){setStep(route.indoor.nodes.length-1);setStage('arrived');setRunning(false)}
      else setStep(s=>s+1)
    }
  }
  function advance(){
    if(!route)return
    if(stage==='outdoor'&&motion.fraction<.999){
      const left=nextTurn(route.road,motion.fraction*route.roadDistance).distance
      motion.seek(Math.min(1,motion.fraction+Math.min(.1,(left+7)/Math.max(1,route.roadDistance))))
      setProgress(motion.fraction)
    }else completeLeg()
  }
  useEffect(()=>{
    if(!running||!motion)return
    let frame,last,shown=0
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    function animate(now){
      const dt=last==null?0:Math.min(100,now-last)
      last=now
      if(!document.hidden){
        const done=motion.tick(dt)
        if(stage==='outdoor'&&now-shown>=(reduced?500:120)){
          shown=now;setProgress(motion.fraction)
        }
        if(done){completeLeg();return}
      }
      frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
    return()=>cancelAnimationFrame(frame)
  },[running,motion])
  const demoTurn=stage==='outdoor'&&route?nextTurn(route.road,progress*route.roadDistance):null
  const phone=usePhone()
  const [arrowOpen,setArrowOpen]=useState(false)
  const canUseArrow=phone&&stage==='indoor'&&mapMode==='indoor'&&!!route?.indoor.edges[step]
  const showArrow=canUseArrow&&arrowOpen
  useEffect(()=>{if(!canUseArrow)setArrowOpen(false)},[canUseArrow])
  const leg=route?.indoor.edges[step]
  const progressEdge=tracking.fraction?{...leg,distance:Math.max(1,leg.distance*(1-tracking.fraction))}:leg
  const currentInstruction=stage==='arrived'?t.arrived:stage==='indoor'&&route?.indoor.edges[step]?instruction(progressEdge,route.indoor.nodes[step+1],language):demoTurn?demoTurn.announcement:'';
  useEffect(()=>{if(modal==='directions'&&!live.issue)setModal('')},[live.issue,modal])
  const cue=route?.selectionUnavailable?'Your drop-off is unavailable. Choose another entrance before continuing.':(live.match?.near&&roadOnly?"Near drop-off. Confirm arrival.":"")||live.status||roadError||(live.off?'Off route. Recalculating…':live.match?.cue||'Calculating from your location…')
  const guidance=live.active&&live.match&&!live.off&&!live.match.near&&!route?.selectionUnavailable?live.match:null
  const speak=text=>{
    if(!('speechSynthesis' in window)){setMessage('Voice guidance is unavailable in this browser. Written instructions remain available.');return;}
    window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=live.active||demoTurn?'en-US':languages[language];u.rate=.85;
    const voices=window.speechSynthesis.getVoices(),match=voices.find(v=>v.lang.startsWith(u.lang.split('-')[0]));
    if(match)u.voice=match;else if(language!=='en')setMessage('A matching language voice is not installed. Your browser will choose a fallback; written guidance remains available.');
    window.speechSynthesis.speak(u);
  };
  const speechKey=guidance?[guidance.index,guidance.phase,guidance.cue].join('|'):live.active?cue:demoTurn?['demo',demoTurn.index,demoTurn.phase].join('|'):manual&&stage==='indoor'?'indoor-'+step:currentInstruction
  useEffect(()=>{
    if(!voice||!speechKey){window.speechSynthesis?.cancel();return}
    speak(guidance?.announcement||(live.active?cue:currentInstruction))
  },[voice,speechKey,language])
  useEffect(()=>()=>window.speechSynthesis?.cancel(),[]);
  const startView=()=>{setHideTools(false);setView3d(true)}
  function openStation(v){
    gpsRequest.current++
    setLocating(false)
    reset()
    setInsideFrom('')
    setTarget(v.id===venue.id?target:'')
    setVenueId(v.id)
    if(v.id!==venue.id)setBlocked([])
    setBay(null);setOriginal(null);setDrop(null);setPicking(false)
    setMapMode('indoor');setView3d(false);setHideTools(false);show('compact')
    setMessage('')
  }
  function startInside(simulate){
    if(!insideRoute)return
    startView()
    setFloor('all');setMapMode('indoor');setStep(0);setStage('indoor')
    manualMode(!simulate);setRunning(simulate)
    if(!simulate){enableSensor();setNorth(false)}
  }
  const start=()=>{if(inside)return startInside(true);show("compact");if(!route)return;startView();setStage('outdoor');setRunning(true);setProgress(0);setStep(0);setMapMode('outdoor');setFloor('all');};
  const changeVenue=id=>{setOriginal(null);setBay(null);setDrop(null);setTab("route");setMapMode("outdoor");const v=venues.find(v=>v.id===id);setVenueId(id);setTarget(v.nodes.find(n=>n.kind==='platform')?.id||'');setBlocked([]);};
  const importFile=async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>10*1024*1024)throw new Error('Choose a JSON file under 10 MB.');const json=JSON.parse(await file.text()),incoming=(Array.isArray(json)?json:[json]).map(validateVenue);if(!incoming.length)throw new Error('The file has no venues.');if(new Set(incoming.map(v=>v.id)).size!==incoming.length)throw new Error('Duplicate venue IDs in the import.');setInsideFrom(null);setVenues(old=>[...old.filter(v=>!incoming.some(n=>n.id===v.id)),...incoming]);setOriginal(null);setBay(null);setDrop(null);setMapMode("outdoor");setVenueId(incoming[0].id);setTarget(incoming[0].nodes.find(n=>n.kind==='platform')?.id||'');setBlocked([]);setSource('Imported JSON');setNote('Session-only import. Export your data to keep changes.');setMessage(`Imported ${incoming.length} venue(s).`);setLoadError('');}catch(error){setMessage(error.message);}finally{e.target.value='';}};
  const exportVenue=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(venue,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`${venue.id}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  const matchCheckpoint=()=>{if(!route)return;const id=checkpoint.trim().replace(/^movo:/,'');const index=route.indoor.nodes.findIndex(n=>n.id===id||n.checkpoint===id);if(index<0){setMessage('This checkpoint is not on your current route. Check the code or plan a new journey.');return;}startView();setRunning(false);manualMode(true);setStage(index===route.indoor.nodes.length-1?'arrived':'indoor');setStep(index);show("compact");setMapMode('indoor');setFloor('all');setMessage('Position updated from your checkpoint.');};
  function clearTrip(){
    setInsideFrom(null)
    reset();setPicking(false);setDrop(null);setVenueId(null);setTarget('');setBay(null);setOriginal(null)
    setBlocked([]);setCheckpoint('');setMapMode('outdoor');setView3d(false);setTab('route')
    show('compact');setMessage('')
    if(pickup?.example)setPickupPlace(beforeDemo.current||(deviceLocation?{...deviceLocation,device:true}:null))
  }
  const layers=[]
  const add=(title,close)=>layers.push({title,close})
  if(!browsing)add('Back to map',clearTrip)
  if(original)add('Back to selected drop-off',()=>chooseDrop(original))
  const guiding=live.active||manual||stage!=='ready'
  function endGuidance(){
    live.stop();reset();setSensor(false);setMapMode(inside?'indoor':'outdoor');setView3d(false);setMessage('');show('compact')
  }
  if(guiding){
    add('Back to route preview',endGuidance)
  }else{
    if(!inside&&mapMode==='indoor')add('Back to outdoor map',()=>setMapMode('outdoor'))
    if(view3d)add('Back to 2D map',()=>setView3d(false))
  }
  const parent=picking?beforePin.current:panel
  if(parent==='where'||parent==='origin'&&browsing)add('Back to map',()=>show('compact'))
  if(parent==='origin')add('Back to '+(browsing?'destination search':'trip'),()=>show(browsing?'where':'compact'))
  if(parent==='plan'||parent==='details')add('Back to trip',()=>show('compact'))
  if(picking)add('Cancel map selection',cancelPin)
  if(showArrow)add('Back to indoor map',()=>setArrowOpen(false))
  if(modal)add('Close dialog',()=>setModal(''))
  const back=useMapBack(layers)
  return <div className={`app maps panel-${panel} ${guiding?"navigating":""} ${contrast?'high-contrast':''} ${large?'large-text':''}`}>
    <a className="skip-link" href="#map" onClick={()=>show("plan")}>Skip to journey planner</a>
    <header className="topbar"><button className="map-back" aria-label="Back" title={layers.at(-1)?.title||"Back to home"} onClick={back}><ArrowLeft size={22}/></button><a href="#" className="brand" aria-label="MOVO home"><span className="brand-mark"><Route size={25}/></span><span>movo<span className="brand-dot">.</span></span></a><nav aria-label="Main navigation"><button disabled={live.active} className="nav-active" onClick={()=>show('plan')}>{t.plan}</button><button disabled={guiding} onClick={()=>setModal('data')}>{t.data}</button><button onClick={()=>setModal('about')}>How it works</button></nav><div className="header-actions"><div className="language-select"><Globe2 size={17}/><select aria-label="Interface language" value={language} onChange={e=>setLanguage(e.target.value)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="bn">বাংলা</option></select><ChevronDown size={13}/></div><button className="accessibility-button" aria-label={t.settings} onClick={()=>setModal('accessibility')}><Settings2 size={17}/><span>{t.settings}</span></button><span className="avatar" aria-label="Guest user">M</span></div></header>
    <nav className="mobile-nav" aria-label="Mobile navigation"><button aria-label={t.data} disabled={guiding} onClick={()=>setModal('data')}><Database size={16}/>{t.data}</button><button aria-label="How it works" onClick={()=>setModal('about')}><CircleHelp size={16}/>How it works</button></nav>
    <main>
      <section className="intro"><div><div className="eyebrow"><span/>{t.eyebrow}</div><h1>{t.title}</h1><p>{t.subtitle}</p></div><div className="prototype-tag"><span className="pulse-dot"/> INTERACTIVE PROTOTYPE <span className="tag-divider"/> MBTA network</div></section>
      {message&&<div className="message" role="status"><span>{message}</span><button aria-label="Dismiss notification" onClick={()=>setMessage('')}><X size={17}/></button></div>}
      {loadError?<div className="empty-state" role="alert"><Database size={36}/><h2>Venue data could not be loaded</h2><p>{loadError}</p><button className="primary" onClick={reload}>Retry</button><button className="secondary" onClick={()=>fileInput.current.click()}>Import venue JSON</button></div>:!venue?<div className="loading-state"><span className="spinner"/> Loading your indoor navigation network…</div>:<div className="workspace">
        {!quick&&<aside hidden={panel!=='plan'||live.active} className="planner card" id="planner"><PanelHandle key={panel} title={t.journey}/><div className="card-heading"><span className="heading-icon"><Navigation size={19}/></span><h2>{t.journey}</h2><button aria-label="Close planner" onClick={()=>show('compact')}><X/></button></div>
          <div className="planner-form">
          <PlaceSearch origin={searchOrigin} fromGPS={!!deviceLocation} label="Pickup" venues={venues} selected={pickupName||(locating?'Finding your location…':'')} choose={pickLocation} map={()=>pin('pickup')}><WheelchairTag place={pickupPlace} language={language}/></PlaceSearch>
          <div className="pickup-actions"><button className="secondary" disabled={locating} onClick={()=>locate()}><Navigation size={16}/>{locating?'Locating…':'Use my location'}</button></div>
          <PlaceSearch origin={searchOrigin} fromGPS={!!deviceLocation} label="Drop-off" venues={venues} selected={dropName} choose={chooseDrop} map={()=>pin('drop-off')}><WheelchairTag place={drop||destination} scope={drop?null:'target'} language={language}/></PlaceSearch>
          {drop&&<p className="coverage">{suggestion?<button className="secondary" onClick={openIndoor}>Use {suggestion.name} indoor map</button>:'Road directions only. No indoor map found here.'}</p>}
          {hasIndoor&&<><div className="field-group destination-field"><label htmlFor="target">{t.target}</label><div className="select-wrap"><TrainFront size={18}/><select id="target" value={target} onChange={e=>{setBay(null);setTarget(e.target.value)}}>{venue.nodes.filter(n=>n.kind==='platform').map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select><ChevronDown size={16}/></div></div>
          <div className="form-divider"/><h3>{t.mobility}</h3><div className="mobility-grid">{Object.entries(mobilityIcons).map(([key,Icon])=><button key={key} className={`mobility-option ${profile===key?'selected':''}`} aria-pressed={profile===key} onClick={()=>setProfile(key)}><Icon size={23}/><span>{t[key]}</span>{profile===key&&<Check className="option-check" size={13}/>}</button>)}</div>
          {profile==='senior'&&<label className="range-label">Maximum indoor distance <b>{maxWalk} m</b><input type="range" min="50" max="1500" step="50" value={maxWalk} onChange={e=>setMaxWalk(Number(e.target.value))}/></label>}
          <label className="checkbox-row"><input type="checkbox" checked={escort} onChange={e=>setEscort(e.target.checked)}/><Users size={17}/><span>{t.escort}</span></label>{escort&&<p className="field-hint">Preference noted. This prototype does not book staff; arrange assistance with the venue.</p>}
          </>}
          <button disabled={browsing||!pickup} className="primary find-button" onClick={()=>{reset();show('compact');}}><Route size={18}/>{roadOnly?"Show driving route":t.find}</button><p className="privacy-note">{searchOrigin?'Nearby search shares an approximate area with the search provider.':'Search by place, address or latitude, longitude.'}</p></div>
          <div className="planner-footer"><Leaf size={19}/><div><strong>A smoother way to get there.</strong><p>The right entrance makes all the difference.</p></div></div>
        </aside>}
        <section className="journey-panel" ref={routeSection} aria-label="Journey result">
          <div className="map-card card">
            {showArrow?<button className="finder-map" onClick={()=>setArrowOpen(false)}><Layers size={18}/>{arrowText[language].map}</button>:
            <div className={`map-toolbar ${hideTools?'tools-folded':''}`}>
              <button className="toggle-tools" aria-expanded={!hideTools} aria-label={hideTools?'Expand map controls':'Collapse map controls'} onClick={()=>setHideTools(v=>!v)}>{hideTools?<Layers size={19}/>:<ChevronDown size={18}/>}</button>
              <div className="segmented">
                <button disabled={inside} className={mapMode==='outdoor'?'active':''} onClick={()=>{setMapMode('outdoor')}}><CarFront size={16}/>{t.outdoor}</button>
                <button className={mapMode==='indoor'?'active':''} disabled={live.active||roadOnly} onClick={()=>{setPicking(false);setMapMode('indoor')}}><Building2 size={16}/>{t.indoor}</button>
              </div>
              <div className="map-tools">
                {!guiding&&mapMode==='indoor'&&<><select aria-label="Displayed floor" className="floor-select" value={floor} onChange={e=>setFloor(e.target.value)}><option value="all">All levels</option>{[...new Set(venue.nodes.map(n=>n.level))].sort((a,b)=>b-a).map(l=><option key={l} value={l}>{venue.nodes.find(n=>n.level===l)?.levelName} ({l})</option>)}</select></>}
                <button disabled={!!picking} className={`view-toggle ${view3d?'active':''}`} aria-pressed={view3d} onClick={()=>setView3d(v=>!v)}><Layers size={16}/>{view3d?'2D map':'3D view'}</button>
                {canUseArrow&&<button className="finder-open" onClick={()=>{setArrowOpen(true);if(!sensor)enableSensor()}}><Compass size={18}/>{arrowText[language].arrow}</button>}
                {!guiding&&<button className="icon-button" disabled={roadOnly} aria-label="Route and elevator settings" onClick={()=>setModal('settings')}><SlidersHorizontal size={18}/></button>}
              </div>
            </div>
            }
            <div className="map-viewport">
              {showArrow?<IndoorArrow progress={tracking.fraction} indoor={route.indoor} step={step} motion={motion} sensor={sensor} language={language}/>:
              mapMode==='indoor'&&view3d?<Suspense fallback={<div className="loading-state">Loading 3D venue…</div>}><Venue3D motion={stage==='indoor'?motion:null} following={stage==='indoor'} step={step} venue={venue} route={route} currentNode={currentNode} floor={floor}/></Suspense>:<JourneyMap motion={stage===mapMode?motion:null} step={step} chooseRoad={!live.active&&stage==='ready'?chooseRoad:null} dropName={dropName} tilted={view3d&&mapMode==='outdoor'} demo={stage==='outdoor'} key={`${venue.id}-${mapMode}`} venue={venue} route={route} mode={mapMode} currentNode={currentNode} floor={floor} pickup={pickup} progress={progress} gps={live.position} heading={mapMode==='indoor'&&stage==='indoor'?indoorHeading(route?.indoor.nodes||[],step):live.position?.heading??live.match?.heading} sensor={sensor} north={north} toggleNorth={()=>{if(north||!sensor&&!live.active&&!manual){enableSensor();setNorth(false)}else{setNorth(true);setSensor(false)}}} following={live.active||stage==='indoor'&&mapMode==='indoor'} onPick={p=>{if(picking==='drop-off')chooseDrop(p);else pickLocation(p)}} picking={mapMode==='outdoor'?picking:false}/>}
              {!showArrow&&view3d&&mapMode==='indoor'&&<div className="map-bottom"><span>{venue.source?.name||venue.name} · 3D pathway schematic</span></div>}
            </div><div className="journey-phases"><button className={stage==='outdoor'||stage==='ready'?'current':''} onClick={()=>setMapMode('outdoor')}><span><CarFront size={16}/></span><div><strong>01 <b>{t.outdoor}</b></strong><small>Pickup to entrance</small></div></button><div className="phase-connector"/><button className={stage==='indoor'||stage==='arrived'?'current':''} onClick={()=>setMapMode('indoor')}><span><Footprints size={16}/></span><div><strong>02 <b>{t.indoor}</b></strong><small>Entrance to destination</small></div></button><span className="seamless-label"><BadgeCheck size={15}/> One connected journey</span></div>
          </div>
          <div className="sheet" hidden={panel==='plan'&&!live.active}>
          <PanelHandle key={[panel,guiding,picking,browsing,inside].join('-')} title={live.active?cue:manual||stage!=='ready'?currentInstruction:panel==='where'?'Where to?':panel==='origin'?'Pickup':dropName||'Where to?'}/>
          {picking?<button className="secondary" onClick={cancelPin}>Cancel map selection</button>:quick?<div className="simple-search">
            <button className="icon-button" aria-label="Close search" onClick={back}><X size={20}/></button>
            <PlaceSearch key={panel} focus origin={searchOrigin} fromGPS={!!deviceLocation} label={panel==='where'?'Drop-off':'Pickup'} venues={venues} choose={quickSelect} map={()=>pin(panel==='where'?'drop-off':'pickup')}/>
            {panel==='where'?<button className="quick-edit" onClick={()=>show('origin')}><Navigation size={16}/><span>{pickupName||'Choose pickup'}</span></button>:<button className="secondary" onClick={()=>{locate();show(browsing?'where':'compact')}}>Use my location</button>}
          </div>:browsing?<div className="browse-trip">
            <button className="quick-edit" onClick={()=>show('where')}><Search size={19}/>Where to?</button>
            {!!stations.length&&<button className="quick-edit" onClick={()=>openStation(stations.find(v=>v.id==='place-sstat')||stations[0])}><Building2 size={19}/>{indoorTitle(language)}</button>}
            <small>{pickup?pickupName:locating?'Finding your location…':gpsNote||'Choose a pickup'}</small>
            <div><button className="secondary" onClick={()=>pin(pickup?'drop-off':'pickup')}><MapPin size={16}/>Pin {pickup?'drop-off':'pickup'}</button>
            {venues.some(v=>v.id==='place-sstat')&&<button className="secondary" onClick={demo}>Try demo</button>}</div>
          </div>:live.active?<div className="turn">
            <strong aria-live="polite">{guidance?.prepare&&<small className="prepare-turn">Get ready. </small>}{guidance?.index>0&&<span className="turn-distance">{guidance.phase==='now'?'Now':'In '+formatDistance(guidance.distance)} </span>}{cue}</strong>


            {route?.selectionUnavailable&&<button className="secondary" onClick={()=>{live.stop();setSensor(false);reset();setModal("bays")}}>Choose another entrance</button>}
            {route&&!route.selectionUnavailable&&live.position&&!live.off&&<button className="primary" onClick={()=>{if(roadOnly){live.stop();setStage("arrived");manualMode(true)}else enter()}}>{roadOnly?"Finish trip":"I'm at the entrance"}</button>}
            {live.issue&&<>
              <button className="primary" onClick={live.start}>Retry GPS</button>
              {route?.road.steps.length>0?<button className="secondary" onClick={()=>setModal('directions')}>View directions</button>:!pickup&&<button className="secondary" onClick={()=>{live.stop();setSensor(false);show('plan')}}>Choose pickup</button>}
            </>}
            {roadError&&<button className="secondary" onClick={retryRoad}>Retry route</button>}
            <button className="secondary" onClick={endGuidance}>Stop</button>
            <button className="secondary" aria-label="Voice guidance" aria-pressed={voice} onClick={()=>{setVoice(!voice);window.speechSynthesis?.cancel()}}>{voice?<Volume2/>:<VolumeX/>}</button>
          </div>:guiding?<div className="turn">
            <strong aria-live="polite" className="live-instruction">{currentInstruction}</strong>
            {manual&&stage==='indoor'&&<div className="position-choice">
              <label>Position <select aria-label="Indoor positioning" value={tracking.mode} onChange={e=>{
                if(e.target.value==='steps')enableSensor()
                tracking.setMode(e.target.value)
              }}>
                <option value="off">Manual</option>
                <option value="device">Live location</option>
                {profile!=='wheelchair'&&<option value="steps">Step estimate</option>}
              </select></label>
              {tracking.label&&<small role="status">{tracking.label}</small>}
            </div>}
            {!manual&&(stage==='arrived'
              ?<button className="primary" onClick={start}><Play size={17}/>Replay demo</button>
              :<button className="primary" onClick={()=>setRunning(r=>!r)}>{running?<Pause size={17}/>:<Play size={17}/>} {running?t.pause:t.resume}</button>)}
            {stage!=='arrived'&&(manual||!running)&&<button className={manual?'primary':'secondary'} onClick={advance}>{t.next}</button>}
            <button className="secondary" aria-label={t.voice} aria-pressed={voice} onClick={()=>setVoice(v=>!v)}>{voice?<Volume2/>:<VolumeX/>}</button>
            <button className="secondary" onClick={endGuidance}>{manual?'End guidance':'End demo'}</button>
          </div>:inside?<IndoorPlan venues={stations} venue={venue} selectVenue={openStation}
            from={insideFrom} to={target} setFrom={setInsideFrom} setTo={setTarget}
            profile={profile} setProfile={setProfile} maxWalk={maxWalk} setMaxWalk={setMaxWalk}
            language={language} t={t} path={route?.indoor} start={startInside}/>:<>
          <div className="trip-head"><div><strong>{dropName}</strong><small>{roadOnly?'Road directions only':destination?.name+' · '+t[profile]}</small></div>
          {stage==='ready'&&<button className="secondary" onClick={()=>show('plan')}>Edit trip</button>}
          <DetailsButton expanded={panel==='details'} onToggle={()=>{show(panel==='details'?'compact':'details');if(matchMedia('(max-width:800px)').matches)requestAnimationFrame(()=>{
            const sheet=document.querySelector('.sheet')
            if(panel==='details')sheet.scrollTop=0
            else sheet.querySelector(roadOnly?'.driving-directions':'.details-card')?.scrollIntoView({block:'start'})
          })}}/></div>
          {!roadOnly&&venue.edges.length>0&&<button className="quick-edit" onClick={()=>openStation(venue)}><Building2 size={18}/>{indoorTitle(language)}</button>}
          <WheelchairTag place={drop||destination} scope="target" language={language}/>
          {stage==='ready'&&<><button className="quick-edit" onClick={()=>show('origin')}><Search size={17}/><span>{pickupPlace?pickupName:'Choose pickup'}</span></button>{suggestion&&<button className="secondary" onClick={openIndoor}>Indoor map available · {suggestion.name}</button>}</>}
          {stage==='ready'&&!roadOnly&&<button className="bay-open" onClick={()=>setModal('bays')}><MapPin size={18}/><span>Choose drop-off{route?' · '+(route.alternatives.length+1)+' options':''}</span><ChevronDown size={18}/></button>}
          {route?.selectionUnavailable&&<p role="alert">Your selected drop-off is unavailable. Showing the best reachable alternative.</p>}
          {stage==='ready'&&route?.roads.length>1&&<div className="route-options" role="group" aria-label="Driving routes">
            {route.roads.map((road,i)=><button key={i} aria-pressed={route.roadIndex===i} onClick={()=>{chooseRoad(i);setMapMode('outdoor')}}>
              <strong>{Math.ceil(road.seconds/60)} min · {formatDistance(road.distance)}</strong>
              <span>{i===0?'★ Recommended':'Route '+(i+1)}</span>
              {road.via&&<small title={road.via}>via {road.via}</small>}
            </button>)}
          </div>}
          {stage==='ready'&&<div className="launch"><button className="primary" onClick={begin}><Navigation size={19}/>Start</button>{route&&<span>{Math.ceil((route.roadSeconds+route.indoor.seconds)/60)} min · {formatDistance(route.roadDistance)} drive<br/>{roadOnly?"Road only":Math.round(route.indoor.distance)+" m inside"}</span>}</div>}
          {stage==='ready'&&<small className="gps-note">Start uses live GPS and sends your position to the routing service. {route&&!route.bay.designated?'Drop-off unverified.':''}</small>}

          <div className="trip-body">
          {!pickup?<p>Choose a pickup or tap Start to use GPS.</p>:route?<>
            <div className="route-summary card"><div className="route-summary-top"><div><div className="eyebrow compact">BUILT AROUND YOUR NEEDS</div><h2>{t.route}</h2></div><span className="route-badge"><ShieldCheck size={15}/>{route.indoor.edges.some(e=>[2,4].includes(e.mode))?'Profile-matched':'Step-free graph'}</span></div><div className="route-metrics"><div><strong>{Math.max(1,Math.ceil((route.roadSeconds+route.indoor.seconds)/60))}<small> {t.minutes}</small></strong><span>{t.estimated}</span></div><div><strong>{Math.round(route.indoor.distance)}<small> m</small></strong><span>{t.distance} distance</span></div><div><strong>{route.indoor.edges.filter(e=>e.mode===5).length}<small> {t.elevators}</small></strong><span>{route.indoor.edges.some(e=>e.mode===2)?'Includes stairs':'No stairs on this route'}</span></div></div><div className="dropoff-recommendation"><span className="dropoff-icon"><MapPin size={21}/></span><div><span>{roadOnly?"DROP-OFF":bayId&&!route.selectionUnavailable?"YOUR DROP-OFF":"RECOMMENDED ENTRANCE"}</span><strong>{bayName}</strong>{!roadOnly&&<WheelchairTag place={route.bay} scope="entrance" language={language}/>}<p>{route.bay.designated?'Designated drop-off bay':'Unverified drop-off approach'} · {route.alternatives.length+1} eligible entrances compared</p></div><span className="recommendation-check"><Check size={18}/></span></div>
              <p className="road-source-note">OSM road route · no live traffic · {Math.round(route.road.end.distance)} m unverified connection from road to selected point. Total time excludes this connection.</p><details className="driving-directions"><summary>Driving directions · {formatDistance(route.roadDistance)}</summary><ol>{route.road.steps.map((s,i)=><li key={i}>{roadInstruction(s)} <span>{formatDistance(s.distance)}</span></li>)}</ol></details><div className="simulation-actions"><button className="primary" onClick={start}><Play size={17}/>{t.start}</button><button className={`voice-button ${voice?'enabled':''}`} aria-pressed={voice} aria-label={t.voice} onClick={()=>{setVoice(v=>!v);if(voice)window.speechSynthesis?.cancel();}}>{voice?<Volume2 size={19}/>:<VolumeX size={19}/>}<span>{t.voice}</span></button></div>

            </div>
            {!roadOnly&&<div className="details-card card">
              <TripSections key={venue.id} tab={tab} setTab={setTab} labels={[t.details,'Compare entrances','Checkpoints']}>
                <ol className="route-steps"><li><span className="step-icon"><CarFront size={17}/></span><div><strong>Drive to {bayName}</strong><p>{formatDistance(route.roadDistance)} · {Math.max(1,Math.ceil(route.roadSeconds/60))} min estimate · OSRM driving route · no live traffic</p></div></li>{route.indoor.edges.map((e,i)=><li key={`${e.id}-${i}`} className={stage==='indoor'&&i===step?'active-step':''}><span className="step-icon">{e.mode===5?<Layers size={17}/>:<Footprints size={17}/>}</span><div><strong>{instruction(e,route.indoor.nodes[i+1],language)}</strong><p>{route.indoor.nodes[i+1].levelName} · {Math.round(e.distance)} m{e.estimated?' · estimated':''}</p></div></li>)}<li><span className="step-icon destination-icon"><Check size={17}/></span><div><strong>{destination?.name}</strong><p>Your indoor destination</p></div></li></ol>
                <Dropoffs language={language} route={route} preferred={bayId} choose={selectBay} locked={stage!=='ready'}/>
                <div className="checkpoint-panel"><p>At a signed checkpoint, enter its node ID or a decoded <code>movo:node-id</code> QR value. This demo uses manual position confirmation; it does not track your device indoors.</p><label htmlFor="checkpoint">Checkpoint code</label><div className="checkpoint-input"><input id="checkpoint" value={checkpoint} onChange={e=>setCheckpoint(e.target.value)} placeholder={route.indoor.nodes[0].id}/><button className="secondary" onClick={matchCheckpoint}>Confirm</button></div><details><summary>Show route checkpoint codes</summary>{route.indoor.nodes.map((n,i)=><button className="checkpoint-code" key={`${n.id}-${i}`} onClick={()=>setCheckpoint(n.id)}>{n.id}</button>)}</details></div>
              </TripSections>
            </div>}
            <details hidden={roadOnly} className="data-notice"><summary><CircleHelp size={16}/> About this route’s accessibility data</summary><ul>{route.warnings.map(w=><li key={w}>{w}</li>)}</ul><p>Driving geometry and travel times come from OSRM using OSM roads. The animation is a simulation; curb-to-door connections are unverified. Indoor distances and times may include estimates. Source: {venue.source?.name||'Imported venue'} · {venue.source?.type||'Custom graph'}. {note}</p></details>
          </>:<div className="empty-state card" role="status"><Route size={32}/><h2>{roadLoading?'Finding a road route…':roadError?'Road route unavailable':'No matching route'}</h2><p>{roadLoading?'Comparing driving approaches using OpenStreetMap road data.':roadError||('No entrance can reach this destination under the selected constraints. Try another destination, adjust the walking limit, or review the route settings.')}</p>{roadError&&<button className="primary" onClick={retryRoad}>Retry road routing</button>}<button className="secondary" onClick={()=>setModal('settings')}>Review route settings</button></div>}
          </div></>}</div>
        </section>
      </div>}
      <footer className="page-footer"><span className="footer-brand"><Route size={16}/> MOVO <span>Movement, for everyone.</span></span><span>{source} <span className="footer-separator">/</span> Built for a more accessible world</span></footer>
    </main>
    <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" aria-label="Import venue JSON" onChange={importFile}/>
    {modal==='directions'&&route&&<Modal title="Planned directions" onClose={()=>setModal('')}><div className="modal-body">
      <p>From your selected pickup. No live position.</p>
      <ol className="driving-directions">{route.road.steps.map((s,i)=><li key={i}>{roadInstruction(s)} {s.distance>0&&formatDistance(s.distance)}</li>)}</ol>
    </div></Modal>}
    {modal==='bays'&&<Modal title="Choose your drop-off" onClose={()=>setModal('')}><div className="modal-body bay-dialog">
      <label>Indoor destination<select aria-label="Indoor destination" value={target} onChange={e=>{setTarget(e.target.value);setBay(null)}}>{venue.nodes.filter(n=>n.kind==='platform').map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>
      <button className="secondary" onClick={()=>{setModal('');setFloor('all');setMapMode('indoor')}}><Building2 size={17}/>View indoor map</button>
      {original&&<button className="secondary" onClick={()=>{chooseDrop(original);setModal('')}}>Keep original drop-off</button>}
      {roadLoading?<p role="status">Checking accessible entrances…</p>:route?<Dropoffs language={language} route={route} preferred={bayId} choose={selectBay}/>:<p role="status">{roadError||'No entrance meets your current route settings.'}</p>}
    </div></Modal>}
    {modal==='accessibility'&&<Modal title={t.settings} onClose={()=>setModal('')}><div className="modal-body"><label className="setting-row"><span><strong>High contrast</strong><small>Stronger text, borders, and focus indicators</small></span><input type="checkbox" checked={contrast} onChange={e=>setContrast(e.target.checked)}/></label><label className="setting-row"><span><strong>Large text</strong><small>Increase interface text size</small></span><input type="checkbox" checked={large} onChange={e=>setLarge(e.target.checked)}/></label><label className="setting-row"><span><strong>{t.voice}</strong><small>Uses voices installed in your browser</small></span><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);if(!e.target.checked)window.speechSynthesis?.cancel();}}/></label><p>Primary controls and navigation instructions are translated. Place names and source data retain their original language.</p><button className="secondary" onClick={()=>speak(language==='hi'?'आपकी यात्रा के लिए आवाज़ में निर्देश तैयार हैं।':language==='bn'?'আপনার যাত্রার কণ্ঠ নির্দেশনা প্রস্তুত।':'Voice guidance is ready for your journey.')}><AudioLines size={18}/> Test voice</button>
      <section className="saved-preferences">
        <h3>Saved preferences</h3>
        <p>{persistent?'This browser remembers your language, display, voice, mobility and routing choices on this device.':'Browser storage is unavailable. Changes may be lost when you leave.'}</p>
        <button className="secondary" disabled={live.active||stage!=='ready'} onClick={restore}><RotateCcw size={16}/>Reset saved preferences</button>
        {(live.active||stage!=='ready')&&<small>End guidance to reset preferences.</small>}
      </section>
    </div></Modal>}
    {modal==='settings'&&<Modal title="Route preferences & simulation" onClose={()=>setModal('')}><div className="modal-body"><label className="setting-row"><span><strong>Verified accessibility only</strong><small>Step-free profiles require known width, slope and open status. The supplied GTFS may have no fully verified route.</small></span><input type="checkbox" checked={strict} onChange={e=>setStrict(e.target.checked)}/></label>{!inside&&<label className="setting-row"><span><strong>Designated drop-off bays only</strong><small>Exclude entrance-based demo candidates.</small></span><input type="checkbox" checked={designatedOnly} onChange={e=>setDesignatedOnly(e.target.checked)}/></label>}<h3>Simulate an elevator outage</h3><p>Blocking a facility recalculates the route and resets the demo. These toggles do not report real outages.</p><div className="elevator-list">{elevators.map(l=><label className="checkbox-row" key={l.id}><input type="checkbox" checked={blocked.includes(l.id)} onChange={e=>setBlocked(old=>e.target.checked?[...old,l.id]:old.filter(id=>id!==l.id))}/><Layers size={16}/>{l.name} unavailable</label>)}</div>{!elevators.length&&<p>No elevator pathways are included for this venue.</p>}<button className="secondary" onClick={()=>{setStrict(false);setDesignatedOnly(false);setBlocked([]);}}>Restore demo defaults</button></div></Modal>}
    {modal==='manage'&&<Modal title="Venue manager" onClose={()=>setModal('')}>
      <Suspense fallback={<p>Loading editor…</p>}><VenueManager managed={managed} commit={commitManaged} back={()=>setModal('data')}
        open={v=>{setModal('');openStation(v)}}/></Suspense>
    </Modal>}
    {modal==='data'&&<Modal title="Your venue network" onClose={()=>setModal('')}><div className="modal-body"><button className="primary" onClick={()=>setModal("manage")}><Building2 size={18}/>Manage venues</button><p>MBTA snapshot through December 12, 2026. Select an indoor map to plan a trip. Stations without pathways are available in outdoor search.</p><div className="data-stats"><div><strong>{venues.length}</strong><span>venues</span></div><div><strong>{venues.reduce((s,v)=>s+v.nodes.length,0)}</strong><span>nodes</span></div><div><strong>{venues.reduce((s,v)=>s+v.edges.length+(v.transfers?.length||0),0)}</strong><span>pathways</span></div></div><input type="search" className="venue-filter" placeholder="Find an indoor map" aria-label="Find an indoor map" value={venueFilter} onChange={e=>setVenueFilter(e.target.value)}/>
      <div className="venue-list">{filteredStations.map(v=><button key={v.id} onClick={()=>{setModal('');setVenueFilter('');openStation(v)}}>
        <Building2 size={20}/><span><strong>{v.name}</strong><small>{v.nodes.length} nodes · {new Set(v.nodes.map(n=>n.level)).size} levels · {v.edges.length} pathways</small></span><ArrowUpRight size={16}/>
      </button>)}{!filteredStations.length&&<p>No matching indoor map.</p>}</div>
      <div className="modal-actions"><button className="primary" onClick={()=>fileInput.current.click()}><Upload size={17}/> Import venue JSON</button><button className="secondary" disabled={roadOnly} onClick={exportVenue}><Download size={17}/> Export current venue</button></div><p>Imports are validated and kept for this session. PostgreSQL/Supabase storage is supported through the included schema and server importer. Current source: <strong>{source}</strong>.</p>{note&&<p>{note}</p>}<p className="source-version">{venue?.source?.version}</p></div></Modal>}
    {modal==='about'&&<Modal title="One journey. The right entrance." onClose={()=>setModal('')}><div className="modal-body how-it-works"><div><CarFront/><h3>Start with your indoor destination</h3><p>MOVO compares entrance candidates by OSM-based driving time and mobility-weighted indoor travel, instead of sending everyone to the same pin.</p></div><div><Accessibility/><h3>Find a path that fits</h3><p>Wheelchair and limited-walking profiles exclude stairs and escalators. Known widths, slopes, direction restrictions, closed facilities, and walking limits are respected.</p></div><div><Compass/><h3>Continue inside</h3><p>Explore the imported pathways in 2D or 3D, follow landmark instructions, and confirm your position at a checkpoint. The demo automatically transitions at the entrance.</p></div><p>This is a planning prototype. Outdoor maps and driving routes use OpenStreetMap and OSRM. The animation is simulated, and curbside stopping and indoor accessibility still require verification. Start follows outdoor GPS while the page is open. Confirm the entrance to continue manually indoors. The venue geometry is a pathway schematic. BLE, Wi-Fi localization, live facility feeds, and assistance booking are not connected.</p></div></Modal>}
  </div>;
}
