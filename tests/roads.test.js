import test from 'node:test';
import assert from 'node:assert/strict';
import {readRoadCosts,planRoadJourney,pointAlongRoute,createRoadClient} from '../src/lib/roads.js';
import {planJourney} from '../src/lib/routing.js';
const nodes=['a','b','t'].map((id,i)=>({id,name:id,lat:42,lon:-71+i*.001,level:0,kind:i<2?'entrance':'platform',wheelchair:true}));
const v={id:'test',name:'Test',lat:42,lon:-71,nodes,edges:['a','b'].map(id=>({id,source:id,target:'t',mode:1,length:10,bidirectional:false})),dropoffs:nodes.slice(0,2).map(n=>({...n,nodeId:n.id,accessible:true}))};
const table={code:'Ok',durations:[[900,100]],distances:[[9000,1000]],sources:[{distance:0,location:[-71,42]}],destinations:[{distance:0,location:[-71,42]},{distance:0,location:[-70.999,42]}]};
test('actual road costs change entrance ranking and unreachable costs never fall back',()=>{
  const costs=readRoadCosts(table,v.dropoffs);assert.equal(planJourney(v,'t','wheelchair',v,{roadCosts:costs}).bay.id,'b');
  assert.equal(planJourney(v,'t','wheelchair',v,{roadCosts:{}}),null);
});
test('unreachable roads and distant road snaps are rejected',()=>{
  const copy=structuredClone(table);copy.durations[0][0]=null;copy.destinations[1].distance=81;
  assert.deepEqual(readRoadCosts(copy,v.dropoffs),{});
  copy.sources[0].distance=251;assert.throws(()=>readRoadCosts(copy,v.dropoffs),/pickup/);
});
test('real planner returns geometry, road steps, and transfer warnings',async()=>{
  const calls=[];
  const result=await planRoadJourney(v,'t','wheelchair',v,{},async path=>{calls.push(path);return path.startsWith('table')?table:{code:'Ok',routes:[{distance:1000,duration:100,geometry:{type:'LineString',coordinates:[[-71,42],[-70.999,42]]},legs:[{steps:[{name:'Test Street',maneuver:{type:'depart'}}]}]}],waypoints:[{distance:0,location:[-71,42]},{distance:4,location:[-70.999,42]}]};});
  assert.equal(result.bay.id,'b');assert.equal(result.roadDistance,1000);assert.equal(result.road.distance,1000);assert.equal(result.road.steps[0].name,'Test Street');assert.equal(calls.length,2);assert.match(result.warnings.join(' '),/4 m/);
});
test('no-road and malformed responses do not produce fallback geometry',async()=>{
  await assert.rejects(planRoadJourney(v,'t','wheelchair',v,{},async p=>p.startsWith('table')?table:{routes:[]}),/incomplete/);
  const unreachable=structuredClone(table);unreachable.durations=[[null,null]];
  await assert.rejects(planRoadJourney(v,'t','wheelchair',v,{},async()=>unreachable),/No drivable/);
});
test('client deduplicates calls and removes failed requests from cache',async()=>{
  let count=0;const request=createRoadClient(async()=>{count++;return {ok:true,json:async()=>({code:'Ok'})};},0);
  await Promise.all([request('a'),request('a')]);await request('a');assert.equal(count,1);
  let errors=0;const failing=createRoadClient(async()=>{errors++;throw new Error('offline');},0);
  await assert.rejects(failing('a'),/unavailable/);await assert.rejects(failing('a'),/unavailable/);assert.equal(errors,2);
});
test('simulated vehicle follows road geometry rather than a corner shortcut',()=>{
  const points=[[0,0],[1,0],[1,1]];
  assert.deepEqual(pointAlongRoute(points,0),points[0]);assert.deepEqual(pointAlongRoute(points,1),points[2]);
  const mid=pointAlongRoute(points,.25);assert.equal(mid[1],0);assert.ok(mid[0]>0&&mid[0]<1);
});
