import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ChevronDown,ChevronUp,Maximize2,Minimize2} from 'lucide-react'

// After a swipe some touch browsers suppress the next synthetic click.
export function DetailsButton({expanded,onToggle}){
 const press=useRef(null),handled=useRef(-Infinity)
 return <button className="secondary" aria-expanded={expanded}
  onPointerDown={e=>{press.current=e.pointerType==='touch'&&e.isPrimary?[e.clientX,e.clientY]:null}}
  onPointerCancel={()=>{press.current=null}}
  onPointerUp={e=>{
   const start=press.current
   press.current=null
   if(!start||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>10)return
   handled.current=performance.now()
   onToggle()
  }}
  onClick={e=>{if(!e.detail||performance.now()-handled.current>500)onToggle()}}>
  {expanded?'Close':'Details'}
 </button>
}

export function TripSections({tab,setTab,labels,children}){
 const [mobile,setMobile]=useState(()=>matchMedia('(max-width:800px)').matches)
 const [opened,setOpened]=useState({})
 const ids=['route','alternatives','checkpoints']
 useEffect(()=>{
  const screen=matchMedia('(max-width:800px)')
  const update=()=>setMobile(screen.matches)
  screen.addEventListener('change',update)
  return()=>screen.removeEventListener('change',update)
 },[])
 if(!mobile)return <>
  <div className="detail-tabs">{ids.map((id,i)=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id)}>{labels[i]}</button>)}</div>
  {children[ids.indexOf(tab)]}
 </>
 return ids.map((id,i)=><section className="trip-section" key={id}>
  <button aria-expanded={!!opened[id]} aria-controls={'section-'+id}
   onClick={e=>{
    const button=e.currentTarget
    if(!opened[id])requestAnimationFrame(()=>button.scrollIntoView({block:'start'}))
    setOpened(prev=>({...prev,[id]:!prev[id]}))
   }}>
   {labels[i]}{opened[id]?<ChevronUp size={18}/>:<ChevronDown size={18}/>}
  </button>
  <div id={'section-'+id} hidden={!opened[id]}>{opened[id]&&children[i]}</div>
 </section>)
}

export default function PanelHandle({title}){
 const [size,resize]=useState('normal')
 const bar=useRef(null),drag=useRef(null),animation=useRef(null)
 const saved=useRef({height:'normal',scroll:0}),swiped=useRef(false)
 const folded=size==='folded',tall=size==='tall'
 useLayoutEffect(()=>{
  if(!folded&&saved.current.scroll){
   bar.current.parentElement.scrollTop=saved.current.scroll
   saved.current.scroll=0
  }
 },[folded])
 useLayoutEffect(()=>{
  const handle=bar.current,sheet=handle.parentElement
  const desktop=matchMedia('(min-width:801px)')
  function clear(){
   animation.current?.cancel()
   animation.current=null
   drag.current=null
   delete handle.dataset.moving
   sheet.style.removeProperty('--drag-height')
  }
  desktop.addEventListener('change',clear)
  return()=>{desktop.removeEventListener('change',clear);clear()}
 },[])

 // Read the actual content-limited stops, including the device safe area.
 function stops(){
  const handle=bar.current,sheet=handle.parentElement
  const scroll=sheet.scrollTop
  const heights={}
  for(const stop of ['folded','normal','tall']){
   handle.dataset.size=stop
   heights[stop]=sheet.getBoundingClientRect().height
  }
  handle.dataset.size=size
  sheet.scrollTop=scroll
  return heights
 }
 function snap(target){
  const handle=bar.current,sheet=handle.parentElement
  const from=sheet.getBoundingClientRect().height
  const scroll=drag.current?.scroll??sheet.scrollTop
  const heights=drag.current?.heights
  drag.current=null
  animation.current?.cancel()
  animation.current=null
  delete handle.dataset.moving
  sheet.style.removeProperty('--drag-height')
  const to=(heights??stops())[target]
  if(target==='folded'&&!folded)saved.current={height:size,scroll}
  const restore=folded?saved.current.scroll:scroll
  function finish(){
   delete handle.dataset.moving
   sheet.style.removeProperty('--drag-height')
   resize(target)
   if(target!=='folded')sheet.scrollTop=restore
  }
  if(Math.abs(from-to)<2||matchMedia('(prefers-reduced-motion: reduce)').matches){
   finish()
   return
  }
  handle.dataset.moving=''
  sheet.style.setProperty('--drag-height',to+'px')
  sheet.scrollTop=restore
  const slide=sheet.animate([{height:from+'px'},{height:to+'px'}],
   {duration:220,easing:'cubic-bezier(.2,.8,.2,1)'})
  animation.current=slide
  slide.onfinish=()=>{
   if(animation.current!==slide)return
   animation.current=null
   finish()
  }
 }
 function down(e){
  if(!e.isPrimary||e.button!==0)return
  const handle=bar.current,sheet=handle.parentElement
  const height=sheet.getBoundingClientRect().height
  animation.current?.cancel()
  animation.current=null
  delete handle.dataset.moving
  sheet.style.removeProperty('--drag-height')
  drag.current={id:e.pointerId,y:e.clientY,lastY:e.clientY,time:e.timeStamp,
   velocity:0,height,scroll:sheet.scrollTop,heights:stops()}
  swiped.current=false
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 function move(e){
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  const dy=d.y-e.clientY
  if(!swiped.current&&Math.abs(dy)<5)return
  swiped.current=true
  const elapsed=e.timeStamp-d.time
  if(elapsed>0)d.velocity=(d.lastY-e.clientY)/elapsed
  d.time=e.timeStamp
  d.lastY=e.clientY
  const handle=bar.current,sheet=handle.parentElement
  handle.dataset.moving=''
  const height=Math.max(d.heights.folded,Math.min(d.heights.tall,d.height+dy))
  sheet.style.setProperty('--drag-height',height+'px')
  sheet.scrollTop=folded?saved.current.scroll:d.scroll
 }
 function up(e){
  const d=drag.current
  if(!d||d.id!==e.pointerId)return
  if(!swiped.current){drag.current=null;return}
  const velocity=e.timeStamp-d.time<90?d.velocity:0
  const projected=d.height+d.y-d.lastY+Math.max(-240,Math.min(240,velocity*200))
  const choices=['folded','normal','tall']
  const distance=id=>Math.abs(d.heights[id]-projected)
  snap(choices.reduce((a,b)=>distance(b)<distance(a)?b:a))
 }
 function cancel(){
  if(drag.current)snap(size)
 }
 return <div className="panel-handle" ref={bar} data-size={size}>
  <button type="button" className="panel-grip" aria-expanded={!folded}
   aria-label={folded?'Expand panel':'Collapse panel'}
   onPointerDown={down} onPointerMove={move} onPointerUp={up}
   onPointerCancel={cancel} onLostPointerCapture={cancel}
   onKeyDown={e=>{
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
     e.preventDefault()
     snap(e.key==='ArrowUp'?(folded?'normal':'tall'):(tall?'normal':'folded'))
    }
   }}
   onClick={e=>{
    if(!swiped.current||!e.detail)snap(folded?saved.current.height:'folded')
    swiped.current=false
   }}>
   {folded?<><ChevronUp size={20}/><span>{title}</span></>:<ChevronDown size={20}/>}
   <i/>
  </button>
  {!folded&&<button type="button" className="resize-panel" aria-label={tall?'Restore panel height':'Expand panel height'}
   onClick={()=>snap(tall?'normal':'tall')}>{tall?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>}
 </div>
}
