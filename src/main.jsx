import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './screens.css';
const Landing=React.lazy(()=>import('./components/Landing'));
function Screens(){
 const [hash,set]=React.useState(location.hash)
 React.useEffect(()=>{
  const sync=e=>{
   if(location.hash==='#map'&&new URL(e.oldURL).hash!=='#map'){
    history.replaceState({...history.state,movoFromHome:true},'')
   }
   set(location.hash)
  }
  window.addEventListener('hashchange',sync)
  return()=>window.removeEventListener('hashchange',sync)
 },[])
 return hash==='#map'?<App/>:<React.Suspense fallback={<p>Loading MOVO…</p>}><Landing/></React.Suspense>
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Screens/></React.StrictMode>);
