import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {indoorStations} from '../src/lib/stations.js';
import {planJourney,shortestPath,validateVenue,instruction} from '../src/lib/routing.js';
const node=(id,kind='waypoint',extra={})=>({id,name:id,kind,lat:42,lon:-71,level:0,wheelchair:true,...extra});
const edge=(id,source,target,mode=1,length=10,extra={})=>({id,source,target,mode,length,bidirectional:false,width:1.5,slope:0,status:'open',...extra});
const graph=(nodes,edges)=>({schemaVersion:1,id:'test',name:'Test',lat:42,lon:-71,nodes,edges,dropoffs:nodes.filter(n=>n.kind==='entrance').map(n=>({id:'bay-'+n.id,nodeId:n.id,name:n.name,lat:n.lat,lon:n.lon,designated:true,accessible:true}))});
test('wheelchairs take elevator while walking profile can select shorter stair gate',()=>{
  const v=graph([node('a','entrance'),node('b','entrance'),node('t','platform')],[edge('stairs','a','t',2,2),edge('lift','b','t',5,30)]);
  assert.equal(planJourney(v,'t','wheelchair',v).bay.nodeId,'b');
  assert.equal(planJourney(v,'t','standard',v).bay.nodeId,'a');
});
test('indoor destination changes selected drop-off',()=>{
  const v=graph([node('a','entrance'),node('b','entrance'),node('x','platform'),node('y','platform')],[edge('ax','a','x',1,5),edge('bx','b','x',1,100),edge('ay','a','y',1,100),edge('by','b','y',1,5)]);
  assert.equal(planJourney(v,'x','wheelchair',v).bay.nodeId,'a');
  assert.equal(planJourney(v,'y','wheelchair',v).bay.nodeId,'b');
});
test('closed elevators cannot be used in either direction',()=>{
  const v=graph([node('a'),node('b')],[edge('lift','a','b',5,2,{bidirectional:true,facilityId:'lift-1'})]);
  assert.equal(shortestPath(v,'a','b','wheelchair',{blocked:['lift-1']}),null);
  assert.equal(shortestPath(v,'b','a','wheelchair',{blocked:['lift-1']}),null);
});
test('one-way and bidirectional edges are respected',()=>{
  const v=graph([node('a'),node('b')],[edge('ab','a','b')]);
  assert.ok(shortestPath(v,'a','b'));assert.equal(shortestPath(v,'b','a'),null);
  v.edges[0].bidirectional=true;assert.ok(shortestPath(v,'b','a'));
});
test('narrow corridors, excessive slopes and explicit inaccessibility exclude routes',()=>{
  const v=graph([node('a'),node('b')],[edge('ab','a','b')]);
  v.edges[0].width=.7;assert.equal(shortestPath(v,'a','b'),null);
  v.edges[0].width=1.5;v.edges[0].slope=.2;assert.equal(shortestPath(v,'a','b'),null);
  v.edges[0].slope=0;v.nodes[1].wheelchair=false;assert.equal(shortestPath(v,'a','b'),null);
});
test('unknown accessibility never passes verified-only routing',()=>{
  const v=graph([node('a'),node('b')],[edge('ab','a','b',1,10,{width:null,status:'unknown'})]);
  assert.ok(shortestPath(v,'a','b'));assert.equal(shortestPath(v,'a','b','wheelchair',{strict:true}),null);
});
test('Pareto search finds a slower route that meets the walking limit',()=>{
  const v=graph([node('a'),node('b'),node('c'),node('t')],[edge('ab','a','b',1,80,{seconds:1}),edge('ac','a','c',1,10,{seconds:1000}),edge('cb','c','b',1,10,{seconds:1000}),edge('bt','b','t',1,50)]);
  const r=shortestPath(v,'a','t','senior',{maxDistance:75});assert.equal(r.distance,70);assert.equal(r.nodes[1].id,'c');
  assert.equal(shortestPath(v,'a','t','senior',{maxDistance:60}),null);
});
test('verified bay restriction and disconnected destinations return no route',()=>{
  const v=graph([node('a','entrance'),node('b','platform')],[]);
  assert.equal(planJourney(v,'b','wheelchair',v),null);
  v.edges.push(edge('ab','a','b'));v.dropoffs[0].designated=false;
  assert.equal(planJourney(v,'b','wheelchair',v,{designatedOnly:true}),null);
});
test('invalid graphs are rejected without silently dropping edges',()=>{
  const v=graph([node('a')],[edge('ab','a','missing')]);assert.throws(()=>validateVenue(v));
  v.edges=[];v.nodes.push(node('a'));assert.throws(()=>validateVenue(v));
});
test('localized instructions keep source sign names',()=>{
  assert.match(instruction({mode:5},{levelName:'Red Line'},'hi'),/लिफ्ट/);
  assert.match(instruction({mode:1,distance:20,sign:'Exit A'},{name:'Exit'},'bn'),/Exit A/);
});
const venues=JSON.parse(fs.readFileSync(new URL('../public/data/venues.json',import.meta.url),'utf8'));
test('MBTA snapshot covers every station and validates all platform paths',()=>{
  const stops=JSON.parse(fs.readFileSync(new URL('../public/data/mbta-stops.json',import.meta.url),'utf8'))
  assert.equal(venues.length,98)
  assert.equal(new Set([...venues.map(v=>v.id),...stops.filter(s=>s.station).map(s=>s.stopId)]).size,275)
  assert.equal(venues.reduce((n,v)=>n+v.edges.length+(v.transfers?.length||0),0),9431)
  let stepFree=0,total=0
  for(const v of venues){
    validateVenue(v)
    for(const n of v.nodes.filter(n=>n.kind==='platform')){
      total++
      assert.ok(planJourney(v,n.id,'standard',v),v.name+' '+n.name)
      const r=planJourney(v,n.id,'wheelchair',v)
      if(r){
        stepFree++
        assert.ok(r.indoor.edges.every(e=>![2,4].includes(e.mode)))
      }
    }
  }
  assert.deepEqual([total,stepFree],[387,366])
})
test('Park Street and Downtown Crossing preserve both transfer directions',()=>{
  const pair=indoorStations(venues).find(v=>v.name==='Downtown Crossing ↔ Park Street')
  for(const [a,b] of [['pktrm','dwnxg'],['dwnxg','pktrm']]){
    const path=shortestPath(pair,'node-'+a+'-concourse','node-'+b+'-concourse','standard')
    assert.equal(path.distance,142.3416)
  }
});
test('real South Station changes gates by profile and reroutes elevator outage',()=>{
  const v=venues.find(v=>v.id==='place-sstat'),pickup={lat:v.lat+.008,lon:v.lon-.025};
  const wheel=planJourney(v,'70079','wheelchair',pickup),walk=planJourney(v,'70079','standard',pickup);
  assert.notEqual(wheel.bay.id,walk.bay.id);
  const elevator=wheel.indoor.edges.find(e=>e.mode===5);assert.ok(elevator);
  const changed=planJourney(v,'70079','wheelchair',pickup,{blocked:[elevator.facilityId]});
  assert.ok(changed);assert.ok(changed.indoor.edges.every(e=>e.facilityId!==elevator.facilityId));
});
