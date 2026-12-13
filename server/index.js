import express from 'express';
import { readFile } from 'node:fs/promises';
import { pool } from './db.js';
import { validateVenue } from '../src/lib/routing.js';
import {planRoadJourney} from '../src/lib/roads.js';
const app=express();
app.use(express.json({limit:'2mb'}));
async function venues() {
  if(pool) {
    try { const {rows}=await pool.query('SELECT graph FROM movo_venues WHERE published = true ORDER BY name'); if(rows.length) return {venues:rows.map(r=>validateVenue(r.graph)),source:'PostgreSQL'}; } catch { /* Explicit fallback status below. */ }
  }
  return {venues:JSON.parse(await readFile(new URL('../public/data/venues.json',import.meta.url),'utf8')),source:'Bundled GTFS',note:pool?'PostgreSQL is unavailable or has no published venues. Using the imported feed.':'No database configured. Using the imported feed.'};
}
app.get('/api/health',async(req,res,next)=>{try{const d=await venues();res.json({status:'ok',source:d.source});}catch(e){next(e);}});
app.get('/api/venues',async(req,res,next)=>{try{res.json(await venues());}catch(e){next(e);}});
app.post('/api/route',async(req,res,next)=>{
  try {
    const {venueId,target,profile,pickup,options={}}=req.body;
    if(!['wheelchair','senior','vision','standard'].includes(profile) || !Number.isFinite(pickup?.lat) || !Number.isFinite(pickup?.lon) || Math.abs(pickup.lat)>90 || Math.abs(pickup.lon)>180 || (options.maxDistance!=null && (!Number.isFinite(options.maxDistance)||options.maxDistance<0)) || (options.blocked!=null && (!Array.isArray(options.blocked)||options.blocked.some(x=>typeof x!=='string')))) return res.status(400).json({error:'Invalid routing request.'});
    const venue=(await venues()).venues.find(v=>v.id===venueId);
    if(!venue) return res.status(404).json({error:'Venue not found.'});
    const route=await planRoadJourney(venue,target,profile,pickup,{bayId:typeof options.bayId==='string'?options.bayId:null,blocked:options.blocked,strict:options.strict,designatedOnly:options.designatedOnly,maxDistance:options.maxDistance});
    res.status(route?200:422).json(route?{route}:{error:'No route meets these constraints.'});
  }catch(e){next(e);}
});
app.use((error,req,res,next)=>res.status(error.type==='entity.parse.failed'?400:500).json({error:'The request could not be processed.'}));
app.listen(process.env.PORT||3001,'127.0.0.1',()=>console.log('MOVO API ready on http://127.0.0.1:'+(process.env.PORT||3001)));
