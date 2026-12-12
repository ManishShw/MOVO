import { createClient } from '@supabase/supabase-js';
import { validateVenue } from './routing';
export async function loadVenues() {
  const url=import.meta.env.VITE_SUPABASE_URL, key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  let note='';
  if(url && key) {
    try {
      const client=createClient(url,key,{auth:{persistSession:false}});
      const {data,error}=await client.from('movo_venues').select('graph').eq('published',true).limit(100);
      if(error) throw error;
      if(data?.length) return {venues:data.map(d=>validateVenue(d.graph)),source:'Supabase'};
      note='Supabase has no published venues. Showing bundled GTFS data.';
    } catch { note='Supabase is unavailable. Showing bundled GTFS data.'; }
  } else if(import.meta.env.DEV) {
    try {
      const r=await fetch('/api/venues',{signal:AbortSignal.timeout(2500)});
      if(r.ok) { const data=await r.json(); if(data.venues?.length) return {...data,venues:data.venues.map(validateVenue)}; }
    } catch { /* Standalone Vite uses bundled graphs. */ }
  }
  const response=await fetch(`${import.meta.env.BASE_URL}data/venues.json`);
  if(!response.ok) throw new Error('Could not load venue data. Retry or import a venue JSON file.');
  const data=await response.json();
  return {venues:data.map(validateVenue),source:'Bundled GTFS',note};
}
