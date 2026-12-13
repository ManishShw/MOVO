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
 const bar=useRef(null),saved=useRef({height:'normal',scroll:0})
 function setSize(value){
  if(value==='folded'&&size!=='folded'){
   saved.current={height:size,scroll:bar.current.parentElement.scrollTop}
  }
  resize(value)
 }
 useLayoutEffect(()=>{
  if(size!=='folded'&&saved.current.scroll){
   bar.current.parentElement.scrollTop=saved.current.scroll
   saved.current.scroll=0
  }
 },[size])
 const start=useRef(null),swiped=useRef(false)
 const folded=size==='folded',tall=size==='tall'
 function down(e){
  if(!e.isPrimary)return
  start.current=e.clientY
  swiped.current=false
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 function up(e){
  if(start.current===null)return
  const dy=e.clientY-start.current
  start.current=null
  if(Math.abs(dy)<25)return
  swiped.current=true
  setSize(dy<0?'tall':'folded')
 }
 return <div className="panel-handle" ref={bar} data-size={size}>
  <button type="button" className="panel-grip" aria-expanded={!folded}
   aria-label={folded?'Expand panel':'Collapse panel'}
   onPointerDown={down} onPointerUp={up} onPointerCancel={()=>{start.current=null}}
   onClick={e=>{
    if(!swiped.current||!e.detail)setSize(folded?saved.current.height:'folded')
    swiped.current=false
   }}>
   {folded?<><ChevronUp size={20}/><span>{title}</span></>:<><ChevronDown size={20}/><i/></>}
  </button>
  {!folded&&<button type="button" className="resize-panel" aria-label={tall?'Restore panel height':'Expand panel height'}
   onClick={()=>setSize(tall?'normal':'tall')}>{tall?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>}
 </div>
}
