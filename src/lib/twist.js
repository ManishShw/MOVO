// Leave distance and midpoint changes to the map's existing zoom/pan controls.
export function listenForTwist(surface,rotate,release=()=>{},begin=()=>{}){
 const events=new AbortController()
 let ids,previous,turning=false
 const angle=(a,b)=>Math.atan2(b.clientY-a.clientY,b.clientX-a.clientX)
 function reset(){
  if(ids)release()
  ids=null
  turning=false
 }
 function start(e){
  reset()
  if(e.touches.length!==2)return
  const [a,b]=e.touches
  ids=[a.identifier,b.identifier]
  begin()
  previous=angle(a,b)
 }
 function move(e){
  if(!ids||e.touches.length!==2)return
  const [a,b]=ids.map(id=>Array.from(e.touches).find(t=>t.identifier===id))
  if(!a||!b)return reset()
  const next=angle(a,b)
  const delta=Math.atan2(Math.sin(next-previous),Math.cos(next-previous))
  if(!turning&&Math.abs(delta)<Math.PI/45)return
  previous=next
  turning=true
  rotate(delta)
 }
 for(const [type,handler] of Object.entries({touchstart:start,touchmove:move,touchend:reset,touchcancel:reset})){
  surface.addEventListener(type,handler,{passive:true,capture:true,signal:events.signal})
 }
 return ()=>events.abort()
}
