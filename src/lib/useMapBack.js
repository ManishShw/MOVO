import {useLayoutEffect,useRef} from 'react'

// Store only the depth, never GPS coordinates or search text, in browser history.
export function useMapBack(layers){
 const current=useRef(layers)
 const pending=useRef(false)
 const depth=()=>history.state?.movoDepth??0
 function sync(){
  if(pending.current||location.hash!=='#map')return
  const count=current.current.length
  if(count<depth()){
   pending.current=true
   history.go(count-depth())
   return
  }
  for(let i=depth()+1;i<=count;i++){
   history.pushState({...history.state,movoDepth:i},'')
  }
 }
 useLayoutEffect(()=>{
  current.current=layers
  sync()
 })
 useLayoutEffect(()=>{
  function pop(){
   if(location.hash!=='#map')return
   if(pending.current){
    pending.current=false
    sync()
    return
   }
   const stack=current.current
   // A forward entry cannot safely restart GPS or a previous trip.
   if(depth()>stack.length){sync();return}
   for(let i=stack.length-1;i>=depth();i--)stack[i].close()
  }
  window.addEventListener('popstate',pop)
  return()=>window.removeEventListener('popstate',pop)
 },[])
 return ()=>{
  if(pending.current)return
  if(layers.length||history.state?.movoFromHome)history.back()
  else location.replace('#')
 }
}
