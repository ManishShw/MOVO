import test from 'node:test'
import assert from 'node:assert/strict'
import {matchRoad,nextTurn,indoorPreview} from '../src/lib/live.js'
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
test('fast travel triggers earlier preparation and a second reminder',()=>{
 const long={steps:[{distance:1100},{name:'Market Road',maneuver:{type:'turn',modifier:'right'}}]}
 assert.equal(nextTurn(long,600,8).phase,'ahead')
 assert.equal(nextTurn(long,600,20).prepare,true)
 assert.equal(nextTurn(long,905,20).phase,'soon')
 assert.equal(nextTurn(long,1062,20).phase,'now')
})
test('preview the next indoor bend only on a continuous floor',()=>{
 const path=[{lat:0,lon:0,level:0},{lat:.001,lon:0,level:0},{lat:.001,lon:.001,level:0}]
 assert.equal(indoorPreview(path,0,'en'),'Then turn right.')
 path[2].level=1
 assert.equal(indoorPreview(path,0,'en'),'')
})

