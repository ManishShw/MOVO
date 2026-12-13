import {useEffect,useRef,useState} from 'react'
import {Route,Navigation,Accessibility,TrainFront,Volume2,Rotate3D} from 'lucide-react'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

function City(){
 const ref=useRef(),[failed,fail]=useState(false)
 useEffect(()=>{
  const host=ref.current,scene=new T.Scene(),cam=new T.OrthographicCamera(-9,9,8,-8,.1,100)
  let renderer
  try{renderer=new T.WebGLRenderer({alpha:true,antialias:true})}catch{fail(true);return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  host.append(renderer.domElement)
  cam.position.set(11,13,16);cam.lookAt(0,1,0)
  const city=new T.Group();scene.add(city)
  const mats=new Map(),geos=new Map()
  function mesh(geo,col,x,y,z,parent=city){
   if(!mats.has(col))mats.set(col,new T.MeshStandardMaterial({color:col,roughness:.86}))
   const o=new T.Mesh(geo,mats.get(col));o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o
  }
  function box(x,y,z,w,h,d,col,r=.045,parent){
   const k=[w,h,d,r].join()
   if(!geos.has(k))geos.set(k,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d))
   return mesh(geos.get(k),col,x,y,z,parent)
  }
  const white=0xfffdf1,green=0x094e41,lime=0xcaff48,glass=0x497e79,road=0x748480
  box(0,-.47,0,13,.85,10,0x9bb6a3,.38)
  box(0,-.06,0,13,.34,10,0xe1e6d6,.16)
  box(0,.13,2.6,12.92,.06,2.15,road)
  box(-3.9,.13,-.9,2.1,.06,7.95,road)
  for(let i=-6;i<=6;i++)if(i!==-4)box(i,.17,2.6,.47,.02,.055,white,0)
  for(let i=-4;i<2;i++)box(-3.9,.17,i,.055,.02,.44,white,0)
  for(let i=0;i<8;i++)box(-2.35,.18,1.78+i*.23,.65,.02,.115,white,0)
  for(let i=0;i<2;i++){
   const z=-4+i*1.42
   box(0,.15,z,12.94,.12,1.18,0xb2b8ad)
   for(let x=-6;x<=6;x+=.38)box(x,.22,z,.15,.075,1.05,0x777674,0)
   for(const s of [-1,1])box(0,.28,z+s*.33,12.94,.08,.07,0x404f4c,0)
  }
  for(let i=0;i<3;i++){
   const x=-4+i*3.78
   box(x,.93,-4,3.68,1.27,1.13,white,.23)
   box(x,.65,-4,3.7,.19,1.14,0xea6946)
   for(let j=0;j<6;j++)box(x-1.4+j*.55,1.15,-3.426,.42,.45,.035,green)
   box(x,1.58,-4,2.2,.16,.65,0xcbd6d0)
   if(i===2)box(x+1.83,1.12,-4,.055,.61,.86,green)
  }
  box(1.55,.29,-.27,7.95,.33,3.36,white,.14)
  box(1.55,1.53,-.63,7.3,2.2,2.32,glass)
  for(let i=0;i<12;i++)box(-1.95+i*.64,1.52,.56,.105,2.1,.17,white)
  for(let i=0;i<4;i++)box(5.21,1.52,-1.6+i*.65,.15,2.17,.105,white)
  box(1.55,2.69,-.56,7.95,.29,3.03,green,.12)
  for(let i=0;i<3;i++){
   const roof=mesh(new T.CylinderGeometry(1.24,1.24,2.84,30,1,false,-Math.PI/2,Math.PI),white,-1.04+i*2.6,2.84,-.56)
   roof.rotation.x=-Math.PI/2
  }
  box(1.5,1.32,.74,1.63,1.81,.48,green)
  box(1.5,2.26,1.05,2.42,.43,.47,lime)
  box(1.5,.32,1.2,1.72,.18,.93,0xb2c5b5).rotation.x=.24
  for(const [x,z,h] of [[-5.67,-.9,2.8],[-5.68,.6,1.65],[5.95,-.67,2.05]]){
   box(x,h/2+.15,z,1.1,h,1.36,0xe6e2ca)
   for(let j=.65;j<h;j+=.58)for(let i=-1;i<=1;i++)box(x+i*.3,j,z+.69,.2,.31,.04,glass,0)
  }
  for(const [x,z] of [[-5.7,4.3],[-4.65,4.35],[-3.55,4.3],[3.6,4.32],[4.7,4.3],[5.8,4.24],[4.4,1.04],[5.48,1.03],[-1.55,1],[-.5,1],[-5.6,1.25]]){
   box(x,.67,z,.12,1,.12,0x906e45)
   mesh(new T.SphereGeometry(.48,12,10),x>0?0x70a74d:0x408765,x,1.23,z).scale.y=1.5
  }
  const path=new T.CatmullRomCurve3([[-3.45,.23,-1.85],[-3.45,.23,1.4],[-3.1,.23,2.1],[-2.4,.23,2.17],[1.3,.23,2.17],[1.49,.4,1.05]].map(p=>new T.Vector3(...p)),false,'catmullrom',.18)
  mesh(new T.TubeGeometry(path,90,.102,8,false),lime,0,0,0)
  const car=new T.Group();city.add(car)
  box(0,.33,0,.82,.38,1.51,0xffa532,.13,car);box(0,.61,0,.72,.36,.88,green,.12,car);box(0,.8,0,.69,.09,.74,0xffbc3c,.04,car)
  for(const x of [-.4,.4])for(const z of [-.44,.44])mesh(new T.CylinderGeometry(.18,.18,.12,12),0x19332e,x,.2,z,car).rotation.z=Math.PI/2
  const pin=new T.Group();city.add(pin);pin.position.set(1.5,4.85,-.4)
  mesh(new T.SphereGeometry(.84,32,24),green,0,0,0,pin).scale.z=.47
  mesh(new T.ConeGeometry(.62,1.11,28),green,0,-.88,0,pin).rotation.z=Math.PI
  mesh(new T.SphereGeometry(.37,24,16),lime,0,0,.37,pin).scale.z=.22
  scene.add(new T.HemisphereLight(0xfffef6,0xc1dfd1,2.2))
  const sun=new T.DirectionalLight(0xfff2d6,2.45);sun.position.set(-7,16,7);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12});sun.shadow.bias=-.0005;scene.add(sun)
  const resize=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight,s=Math.max(8.85,6.85*w/h);cam.left=-s;cam.right=s;cam.top=s*h/w;cam.bottom=-cam.top;cam.updateProjectionMatrix();renderer.setSize(w,h)})
  resize.observe(host)
  let angle=0,drag=null,frame,last=0
  host.onpointerdown=e=>{drag=e.clientX;host.setPointerCapture(e.pointerId)}
  host.onpointermove=e=>{if(drag!==null){angle+=(e.clientX-drag)*.009;drag=e.clientX}}
  host.onlostpointercapture=()=>drag=null
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(ms){frame=requestAnimationFrame(draw);if(ms-last<32)return;last=ms
   const t=still?2:ms/1000,f=t%8/8;city.rotation.y=angle+.12*Math.sin(t*.35)
   pin.rotation.x=-.37;pin.rotation.y=.61-city.rotation.y;pin.position.y=5.35+.12*Math.sin(t*2)
   car.position.copy(path.getPointAt(f));const dir=path.getTangentAt(f);car.rotation.y=Math.atan2(dir.x,dir.z)
   renderer.render(scene,cam)}
  frame=requestAnimationFrame(draw)
  return()=>{cancelAnimationFrame(frame);resize.disconnect();scene.traverse(o=>o.geometry?.dispose());mats.forEach(m=>m.dispose());sun.shadow.dispose();renderer.dispose();renderer.domElement.remove()}
 },[])
 return <div className="city" ref={ref} aria-label="Illustration of a cab approaching a railway station">{failed?<TrainFront size={150}/>:<span><Rotate3D size={18}/> Drag to rotate</span>}</div>
}
export default function Landing(){
 return <div className="welcome"><header><a className="brand" href="#"><span className="brand-mark"><Route/></span>movo.</a><a href="#guide">How it works</a><a className="go" href="#map">Open map</a></header>
 <section className="hero"><div><div className="kicker"><span/> ACCESSIBLE TRANSIT · BOSTON</div><h1>From street<br/>to <em>platform.</em></h1><p>Find the entrance that fits your mobility needs. Follow one route from your pickup point to the right platform.</p><a className="go" href="#map"><Navigation size={20}/> Plan a journey</a></div><City/></section>
 <section id="guide">{[[Accessibility,'Choose your needs','Set a walking limit or find a step-free route.'],[Navigation,'Reach the right entrance','Compare driving approaches and follow GPS directions.'],[TrainFront,'Continue inside','Confirm your entrance and follow station checkpoints.']].map(([Icon,title,copy])=><article key={title}><Icon/><h2>{title}</h2><p>{copy}</p></article>)}</section></div>
}
