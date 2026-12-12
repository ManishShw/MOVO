import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/browser',timeout:45000,fullyParallel:false,use:{baseURL:process.env.MOVO_TEST_URL||'http://127.0.0.1:5174',channel:'chrome',headless:true,viewport:{width:1440,height:1000}},reporter:'list'});
