import dotenv from 'dotenv';
import pg from 'pg';
dotenv.config({path:new URL('../.env',import.meta.url)});
dotenv.config({path:new URL('../../.env',import.meta.url)});
export const pool=process.env.DATABASE_URL ? new pg.Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:3000,max:4,...(process.env.DATABASE_SSL==='true'?{ssl:{rejectUnauthorized:true}}:{})}) : null;
pool?.on('error',()=>console.error('Database connection interrupted.'));
