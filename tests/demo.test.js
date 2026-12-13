import test from 'node:test'
import assert from 'node:assert/strict'
import {demoClock,driveTimeline,routeSampler} from '../src/lib/demo.js'
const road={distance:4000,steps:[{distance:3400},{distance:600,maneuver:{type:'turn'}},{distance:0,maneuver:{type:'arrive'}}]}
test('drive covers the whole path smoothly and leaves time for advance warnings',()=>{
 const timeline=driveTimeline(road)
 let last=0,early=0
 for(let t=0;t<=timeline.duration;t+=16){
  const f=timeline.at(t)
  assert.ok(f>=last&&f-last<.01)
  if(3400-f*4000<=300&&3400-f*4000>=100)early+=16
  last=f
 }
 assert.ok(early>1300)
 assert.equal(timeline.at(timeline.duration),1)
})
test('frame timing, manual seek and indoor movement',()=>{
 const a=demoClock(road),b=demoClock(road)
 for(let i=0;i<60;i++)a.tick(16)
 b.tick(960)
 assert.equal(a.fraction,b.fraction)
 a.seek(.8)
 assert.ok(Math.abs(a.fraction-.8)<.0001)
 const walk=demoClock()
 walk.tick(1500)
 assert.equal(walk.fraction,.5)
 assert.equal(walk.tick(1500),true)
})
test('sampling follows bends even with duplicate coordinates',()=>{
 const at=routeSampler([[0,0],[1,0],[1,0],[1,1]])
 assert.deepEqual(at(.25),{lon:.5,lat:0})
 assert.deepEqual(at(.75),{lon:1,lat:.5})
})
