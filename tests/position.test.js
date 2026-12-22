import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchIndoor,countSteps} from '../src/lib/indoorPosition.js'
const a={lat:0,lon:0,level:1},b={lat:.0002,lon:0,level:1}
test('floor changes and ambiguous, distant or poor fixes never match',()=>{
 const fix={lat:.0001,lon:0,accuracy:3}
 assert.equal(matchIndoor(a,b,fix).fraction,.5)
 assert.equal(matchIndoor(a,{...b,level:2},fix),null)
 assert.equal(matchIndoor(a,b,{...fix,accuracy:10}),null)
 assert.equal(matchIndoor(a,b,{...fix,lon:.01}),null)
 assert.equal(matchIndoor(a,{...b,lat:.00002},fix),null)
})
test('step estimate requires a quiet interval and ignores rapid repeated peaks',()=>{
 const detect=countSteps(),move=(z,t)=>detect({x:0,y:0,z},t)
 assert.equal(move(3,0),true)
 assert.equal(move(3,500),false)
 move(0,550)
 assert.equal(move(3,600),true)
 move(0,650)
 assert.equal(move(3,700),false)
})
