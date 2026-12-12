import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export default function Venue3D({venue,route,currentNode,floor}) {
  const host=useRef(null), [error,setError]=useState('');
  useEffect(()=>{
    let renderer,frame,controls,observer;
    const scene=new THREE.Scene();
    try {
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
      host.current.appendChild(renderer.domElement);
      renderer.domElement.setAttribute('aria-label', 'Interactive 3D indoor pathway schematic. Drag to rotate, scroll to zoom.');
      const camera=new THREE.PerspectiveCamera(40,1,0.1,3000);
      const nodes=new Map(venue.nodes.map(n=>[n.id,n]));
      const coords=n=>new THREE.Vector3((n.lon-venue.lon)*82000,n.level*24,(venue.lat-n.lat)*111000);
      const box=new THREE.Box3().setFromPoints(venue.nodes.map(coords));
      const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),radius=Math.max(size.x,size.z,160);
      camera.position.set(center.x+radius*.85,center.y+radius*1.05,center.z+radius*1.1);
      controls=new OrbitControls(camera,renderer.domElement); controls.target.copy(center); controls.enableDamping=true; controls.minDistance=30; controls.maxDistance=radius*4;
      scene.add(new THREE.AmbientLight(0xffffff,2.3)); const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(100,300,200);scene.add(light);
      const visible=n=>floor==='all'||String(n.level)===String(floor);
      const levels=[...new Set(venue.nodes.map(n=>n.level))];
      for(const level of levels) {
        if(floor!=='all'&&String(level)!==String(floor)) continue;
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
      for(const n of venue.nodes.filter(n=>visible(n)&&(n.kind==='entrance'||n.kind==='platform'||n.id===currentNode?.id))) {
        const active=n.id===currentNode?.id;
        const marker=new THREE.Mesh(new THREE.SphereGeometry(active?4:2.3,12,8),new THREE.MeshStandardMaterial({color:active?0xf6aa42:n.kind==='entrance'?0x16895c:0x5d779d}));marker.position.copy(coords(n));scene.add(marker);
      }
      const resize=()=>{if(!host.current)return;const {width,height}=host.current.getBoundingClientRect();renderer.setSize(width,height);camera.aspect=width/Math.max(height,1);camera.updateProjectionMatrix();};
      observer=new ResizeObserver(resize);observer.observe(host.current);resize();
      const animate=()=>{controls.update();renderer.render(scene,camera);frame=requestAnimationFrame(animate);};animate();
    }catch {setError('3D is unavailable on this device. Use the 2D map for the complete route.');}
    return ()=>{cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();scene.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();});renderer?.dispose();renderer?.domElement.remove();};
  },[venue,route,currentNode?.id,floor]);
  return <div className="three-host" ref={host}>{error&&<div className="map-error">{error}</div>}<div className="three-hint">Drag to explore · Scroll to zoom · Levels separated for clarity</div></div>;
}
