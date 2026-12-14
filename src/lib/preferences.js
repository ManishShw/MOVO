import {useEffect,useState} from 'react'

const key='movo.preferences.v1'
const defaults={language:'en',contrast:false,large:false,voice:true,profile:'wheelchair',escort:false,maxWalk:500,strict:false,designatedOnly:false}

function load(){
 const result={...defaults}
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(!saved)return result
  for(const name of Object.keys(defaults)){
   if(typeof defaults[name]==='boolean'&&typeof saved[name]==='boolean')result[name]=saved[name]
  }
  if(['en','hi','bn'].includes(saved.language))result.language=saved.language
  if(['wheelchair','senior','vision','standard'].includes(saved.profile))result.profile=saved.profile
  if(Number.isInteger(saved.maxWalk)&&saved.maxWalk>=50&&saved.maxWalk<=1500&&saved.maxWalk%50===0)result.maxWalk=saved.maxWalk
 }catch{ /* Invalid data or blocked browser storage. */ }
 return result
}

export function usePreferences(){
 const [values,set]=useState(load)
 const [persistent,setPersistent]=useState(true)
 useEffect(()=>{
  try{
   if(Object.keys(defaults).every(name=>values[name]===defaults[name]))localStorage.removeItem(key)
   else localStorage.setItem(key,JSON.stringify(values))
   setPersistent(true)
  }catch{setPersistent(false)}
 },[values])
 const change=name=>value=>set(old=>({...old,[name]:typeof value==='function'?value(old[name]):value}))
 return {values,change,persistent,restore:()=>set({...defaults})}
}
