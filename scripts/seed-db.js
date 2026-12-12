import {readFile} from 'node:fs/promises';
import {pool} from '../server/db.js';
import {validateVenue} from '../src/lib/routing.js';
if(!pool) throw new Error('Set server-only DATABASE_URL before seeding.');
const venues=JSON.parse(await readFile(new URL('../public/data/venues.json',import.meta.url),'utf8')).map(validateVenue);
let client;
try {
  client=await pool.connect();await client.query('BEGIN');
  await client.query(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'));
  for(const v of venues) await client.query('INSERT INTO public.movo_venues (id,name,graph,published) VALUES ($1,$2,$3,true) ON CONFLICT(id) DO UPDATE SET name=excluded.name,graph=excluded.graph,updated_at=now()',[v.id,v.name,JSON.stringify(v)]);
  await client.query('COMMIT');console.log(`Seeded ${venues.length} venue graphs.`);
}catch(error){if(client) await client.query('ROLLBACK');console.error('Database seeding failed. Check connection settings and permissions.');process.exitCode=1;}finally{client?.release();await pool.end();}
