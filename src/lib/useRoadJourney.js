import {useEffect,useMemo,useState} from 'react';
import {planRoadJourney,selectRoad} from './roads';
export function useRoadJourney(venue,target,profile,pickup,options,enabled) {
  const [revision,setRevision]=useState(0),[state,setState]=useState({key:null});
  const encoded=JSON.stringify(options);
  const key=useMemo(()=>({venue,target,profile,pickup,options,enabled}),[venue,target,profile,pickup,encoded,enabled,revision]);
  useEffect(()=>{
    let cancelled=false;
    if(!enabled||!venue)return;
    const timer=setTimeout(()=>{planRoadJourney(venue,target,profile,pickup,options).then(route=>{if(!cancelled)setState({key,route});}).catch(error=>{if(!cancelled)setState({key,error:error.message});});},600);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[key]);
  const chooseRoad=useMemo(()=>index=>setState(old=>old.key===key&&old.route?.roads[index]?{...old,route:selectRoad(old.route,index)}:old),[key])
  return {chooseRoad,route:state.key===key?state.route:null,roadError:state.key===key?state.error:null,roadLoading:!!venue&&enabled&&state.key!==key,retryRoad:()=>setRevision(r=>r+1)};
}
