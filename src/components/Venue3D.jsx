import { useEffect, useRef, useState } from 'react';
import {indoorHeading} from '../lib/live'
import {indoorLabels} from './indoorLabels'
import {listenForTwist} from '../lib/twist'
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export default function Venue3D({venue,route,currentNode,floor,following,step,motion}) {
  const host=useRef(null), [error,setError]=useState('');
  const navigate=useRef(null)
  const popup=useRef(null)
  const [explore,setExplore]=useState(false)
  const zoom=useRef(null)
  useEffect(()=>setExplore(false),[following])
  useEffect(()=>{
    let renderer,frame,controls,observer,labels,stopTwist;
    const scene=new THREE.Scene();
    try {
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
      host.current.appendChild(renderer.domElement);
      renderer.domElement.tabIndex=0
      renderer.domElement.setAttribute('aria-label', '3D indoor map. Hover, tap or use left and right arrows to inspect nodes. Escape closes the label. Drag to rotate, scroll to zoom.');
      const camera=new THREE.PerspectiveCamera(40,1,0.1,3000);
      const nodes=new Map(venue.nodes.map(n=>[n.id,n]));
      const coords=n=>new THREE.Vector3((n.lon-venue.lon)*82000,n.level*24,(venue.lat-n.lat)*111000);
      const box=new THREE.Box3().setFromPoints(venue.nodes.map(coords));
      const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),radius=Math.max(size.x,size.z,160);
      camera.position.set(center.x+radius*.85,center.y+radius*1.05,center.z+radius*1.1);
      controls=new OrbitControls(camera,renderer.domElement); controls.target.copy(center); controls.enableDamping=true; controls.minDistance=30; controls.maxDistance=radius*4;
      if(following){
        controls.touches.ONE=THREE.TOUCH.PAN
        controls.mouseButtons.LEFT=THREE.MOUSE.PAN
        controls.mouseButtons.RIGHT=THREE.MOUSE.ROTATE
        renderer.domElement.setAttribute('aria-label','3D indoor map. Drag to pan, twist or right-drag to rotate, pinch or scroll to zoom. Tap a node to inspect it.')
      }
      scene.add(new THREE.AmbientLight(0xffffff,2.3)); const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(100,300,200);scene.add(light);
      const visible=n=>following||floor==='all'||String(n.level)===String(floor);
      const levels=[...new Set(venue.nodes.map(n=>n.level))];
      for(const level of levels) {
        if(!following&&floor!=='all'&&String(level)!==String(floor)) continue;
        const plane=new THREE.Mesh(new THREE.BoxGeometry(size.x+35,1,size.z+35),new THREE.MeshStandardMaterial({color:0xd1e6dc,transparent:true,opacity:0.18,depthWrite:false}));
        plane.position.set(center.x,level*24-2,center.z);scene.add(plane);
      }
      const routeIds=new Set(route?.indoor.edges.map(e=>e.id)||[]),seen=new Set();
      const line=(a,b,color,radius,opacity=1)=>{
        const direction=new THREE.Vector3().subVectors(b,a),length=direction.length();if(length<.01)return;
        const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,6),new THREE.MeshStandardMaterial({color,transparent:opacity<1,opacity}));
        mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());scene.add(mesh);
      };
      for(const e of venue.edges) {
        const a=nodes.get(e.source),b=nodes.get(e.target);if(!a||!b||(!visible(a)&&!visible(b)))continue;
        const key=[a.id,b.id].sort().join('|');if(seen.has(key)&&!routeIds.has(e.id))continue;seen.add(key);
        line(coords(a),coords(b),routeIds.has(e.id)?0x16895c:e.mode===5?0x6f8eca:0x9eafa8,routeIds.has(e.id)?1.7:e.mode===5?1:.4,routeIds.has(e.id)?1:.55);
      }
      const dot=new THREE.Group()
      scene.add(dot)
      const shape=new THREE.Shape()
      shape.moveTo(0,8);shape.lineTo(6,-6);shape.lineTo(0,-3);shape.lineTo(-6,-6);shape.closePath()
      for(const [scale,color,order] of [[1.22,0xffffff,10],[1,0x1465ed,11]]){
        const arrow=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:1.2,bevelEnabled:false}),
          new THREE.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true}))
        arrow.rotation.x=-Math.PI/2
        arrow.scale.setScalar(scale);arrow.renderOrder=order
        dot.add(arrow)
      }
      const target=new THREE.Vector3(),eye=new THREE.Vector3(),focus=new THREE.Vector3()
      let tracking=false,initial=true
      const drag=()=>{if(tracking){tracking=false;setExplore(true)}}
      zoom.current=factor=>{
        drag()
        const offset=camera.position.clone().sub(controls.target)
        const distance=THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance)
        camera.position.copy(controls.target).add(offset.setLength(distance))
        controls.update()
      }
      const vertical=new THREE.Vector3(0,1,0)
      stopTwist=listenForTwist(renderer.domElement,delta=>{
        drag()
        camera.position.sub(controls.target).applyAxisAngle(vertical,delta).add(controls.target)
        controls.update()
      })
      labels=indoorLabels({canvas:renderer.domElement,camera,scene,nodes:venue.nodes.filter(visible),coords,arrow:dot,popup:popup.current,explore:drag})
      const origin=new THREE.Vector3(),leg=new THREE.Vector3(),shift=new THREE.Vector3()
      const reduced=matchMedia('(prefers-reduced-motion: reduce)')
      let clock=null
      navigate.current=(node,index,free,playback)=>{
        clock=playback
        dot.visible=!!node&&visible(node)
        tracking=following&&!free&&!!node
        if(!node)return
        origin.copy(coords(node))
        leg.copy(coords(route.indoor.nodes[index+1]||node)).sub(origin)
        target.copy(origin).addScaledVector(leg,clock?.fraction??0)
        renderer.domElement.dataset.checkpoint=node.id
        const angle=(indoorHeading(route.indoor.nodes,index)??0)*Math.PI/180
        dot.rotation.y=-angle
        if(!tracking){dot.position.copy(target);return}
        const dx=Math.sin(angle),dz=-Math.cos(angle)
        focus.copy(target).add(new THREE.Vector3(dx*12,0,dz*12))
        eye.copy(target).add(new THREE.Vector3(-dx*65,65,-dz*65))
        if(initial){
          dot.position.copy(target);camera.position.copy(eye);controls.target.copy(focus)
          initial=false
        }
      }
      const resize=()=>{if(!host.current)return;const {width,height}=host.current.getBoundingClientRect();renderer.setSize(width,height);camera.aspect=width/Math.max(height,1);camera.updateProjectionMatrix();if(following)camera.setViewOffset(width,height,width>800?-170:0,width>800?0:height*.15,width,height);};
      observer=new ResizeObserver(resize);observer.observe(host.current);resize();
      const animate=()=>{
        if(clock&&!reduced.matches){
          shift.copy(origin).addScaledVector(leg,clock.fraction).sub(target)
          target.add(shift)
          if(tracking){eye.add(shift);focus.add(shift)}
          else dot.position.copy(target)
        }
        if(tracking){
          const amount=reduced.matches?1:.105
          dot.position.lerp(target,amount);camera.position.lerp(eye,amount);controls.target.lerp(focus,amount)
        }
        controls.update()
        // Keep the arrow legible without obscuring adjacent corridors when zooming.
        const height=renderer.domElement.clientHeight||1
        const span=2*camera.position.distanceTo(dot.position)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))
        dot.scale.setScalar(62*span/(height*14.64))
        renderer.render(scene,camera);labels.update();frame=requestAnimationFrame(animate);};animate();
    }catch {setError('3D is unavailable on this device. Use the 2D map for the complete route.');}
    return ()=>{navigate.current=null;cancelAnimationFrame(frame);stopTwist?.();labels?.dispose();observer?.disconnect();controls?.dispose();scene.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();});renderer?.dispose();renderer?.domElement.remove();};
  },[venue,route,following,floor]);
  useEffect(()=>navigate.current?.(currentNode,step,explore,motion),[venue,route,currentNode,step,explore,following,floor,motion])
  return <div className="three-host" ref={host}>
    {!error&&<div className="indoor-zoom">
      <button aria-label="Zoom in" onClick={()=>zoom.current?.(.75)}>+</button>
      <button aria-label="Zoom out" onClick={()=>zoom.current?.(1/.75)}>−</button>
    </div>}
    <div className="node-anchor" ref={popup} hidden>
      <div className="node-label"><div aria-live="polite"><strong/><small/></div><button aria-label="Close node label">×</button></div>
    </div>
    {error&&<div className="map-error">{error}</div>}
    {following&&explore?<button className="north-toggle" onClick={()=>setExplore(false)}>Recenter</button>:<div className="three-hint">{following?'Following · '+(currentNode?.levelName||'Indoor route'):'Hover or tap a node · Drag to rotate'}</div>}
  </div>;
}
