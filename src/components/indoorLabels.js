import * as THREE from 'three'

export function indoorLabels({canvas,camera,scene,nodes,coords,arrow,popup,explore}){
 const entries=nodes.map(node=>({
  node,point:coords(node),size:['platform','entrance'].includes(node.kind)?2.3:1
 }))
 const markers=new THREE.InstancedMesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshStandardMaterial(),entries.length)
 const transform=new THREE.Matrix4()
 entries.forEach(({node,point,size},i)=>{
  markers.setMatrixAt(i,transform.makeScale(size,size,size).setPosition(point))
  markers.setColorAt(i,new THREE.Color(node.kind==='entrance'?0x16895c:node.kind==='platform'?0x5d779d:0x64847b))
 })
 scene.add(markers)
 const projected=new THREE.Vector3()
 const ray=new THREE.Raycaster()
 const pointer=new THREE.Vector2()
 const events=new AbortController()
 const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal})
 const name=popup.querySelector('strong'),floor=popup.querySelector('small')
 let selected=null,pinned=false,down=null
 const label=entry=>entry.node.name?.trim()||entry.node.id
 function show(entry,lock=false){
  selected=entry
  pinned=!!entry&&lock
  popup.hidden=!entry
  popup.classList.toggle('pinned',pinned)
  canvas.style.cursor=entry?'pointer':'grab'
  if(!entry)return
  name.textContent=label(entry)
  floor.textContent=entry.node.levelName||'Level '+entry.node.level
  update()
 }
 function update(){
  if(!selected)return
  projected.copy(selected.point).project(camera)
  popup.hidden=Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))>1
  if(popup.hidden)return
  const x=(1+projected.x)*50,y=(1-projected.y)*50
  popup.style.left=x+'%'
  popup.style.top=y+'%'
  popup.style.setProperty('--node-x',x+'vw')
  popup.classList.toggle('below',y*canvas.clientHeight/100<210)
 }
 function hit(e){
  const rect=canvas.getBoundingClientRect()
  const x=e.clientX-rect.left,y=e.clientY-rect.top
  pointer.set(2*x/rect.width-1,1-2*y/rect.height)
  ray.setFromCamera(pointer,camera)
  if(arrow.visible&&ray.intersectObject(arrow,true).length){
   const current=entries.find(item=>item.node.id===canvas.dataset.checkpoint)
   if(current)return current
  }
  const direct=ray.intersectObject(markers)[0]
  if(direct)return entries[direct.instanceId]
  // Give small markers a larger touch target while preferring the closest center.
  let best=null,radius=e.pointerType==='touch'?22:9
  for(const item of entries){
   projected.copy(item.point).project(camera)
   if(Math.abs(projected.z)>1)continue
   const d=Math.hypot((1+projected.x)*rect.width/2-x,(1-projected.y)*rect.height/2-y)
   if(d<radius){radius=d;best=item}
  }
  return best
 }
 listen(canvas,'pointerdown',e=>{
  if(!e.isPrimary){down=null;explore();return}
  down={x:e.clientX,y:e.clientY}
 })
 listen(canvas,'pointermove',e=>{
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){
   down=null;explore()
   if(!pinned)show(null)
  }
  if(!pinned&&!down&&!e.buttons&&e.pointerType!=='touch'){
   const item=hit(e)
   if(item!==selected)show(item)
  }
 })
 listen(canvas,'pointerup',e=>{
  if(down&&e.button===0){
   const item=hit(e)
   show(pinned&&selected===item?null:item,true)
  }
  down=null
 })
 listen(canvas,'pointercancel',()=>{down=null})
 listen(canvas,'pointerleave',()=>{if(!pinned)show(null)})
 listen(canvas,'wheel',explore)
 listen(popup.querySelector('button'),'click',()=>show(null))
 listen(canvas,'keydown',e=>{
  if(e.key==='Escape')show(null)
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return
  e.preventDefault()
  const step=e.key==='ArrowRight'?1:-1
  const start=entries.indexOf(selected)
  for(let i=1;i<=entries.length;i++){
   const item=entries[(start+i*step+entries.length*2)%entries.length]
   projected.copy(item.point).project(camera)
   if(Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))<=1){
    show(item,true);break
   }
  }
 })
 return {update,dispose(){
  events.abort();popup.hidden=true;markers.dispose()
 }}
}
