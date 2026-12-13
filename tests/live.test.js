import test from 'node:test'
import assert from 'node:assert/strict'
import {matchRoad} from '../src/lib/live.js'
const road={distance:222,geometry:{coordinates:[[0,0],[.001,0],[.001,.001]]},end:{location:[.001,.001]},steps:[{distance:111,maneuver:{type:'depart'}},{distance:111,name:'Station Street',maneuver:{type:'turn',modifier:'left'}},{distance:0,maneuver:{type:'arrive'}}]}
test('GPS projection advances the turn, remaining distance, and approach cue',()=>{
 const early=matchRoad(road,{lat:0,lon:.0005})
 assert.match(early.cue,/Turn left onto Station Street/)
 assert.equal(Math.round(early.distance),56)
 const later=matchRoad(road,{lat:.0004,lon:.001})
 assert.ok(later.remaining<early.remaining)
 assert.equal(later.near,false)
 assert.ok(matchRoad(road,{lat:.00095,lon:.001}).near)
 assert.ok(matchRoad(road,{lat:.001,lon:.002}).offset>100)
})
