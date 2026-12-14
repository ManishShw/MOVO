import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'

test.use({hasTouch:true,viewport:{width:390,height:844}})
const node=(id,lon,level,kind)=>({id,name:id,lat:42.355,lon,level,kind})
const venue={schemaVersion:1,id:'test',name:'Test Station',lat:42.355,lon:-71.062,
 nodes:[node('Gate',-71.062,0,'entrance'),node('Lift',-71.0617,0,'waypoint'),node('Platform',-71.0617,1,'platform')],
 edges:[{id:'hall',source:'Gate',target:'Lift',mode:1,length:25,bidirectional:true},
 {id:'lift',source:'Lift',target:'Platform',mode:5,bidirectional:true}],
 dropoffs:[{id:'bay',name:'Bay',lat:42.355,lon:-71.062,nodeId:'Gate',accessible:true}]}
test('indoor arrow uses absolute headings, floor changes and phone layouts only',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>{
  navigator.geolocation.watchPosition=cb=>{
   window.move=()=>cb({coords:{latitude:42.355,longitude:-71.062,accuracy:4}})
   return 2
  }
  for(const api of [window.DeviceMotionEvent,window.DeviceOrientationEvent])
   Object.defineProperty(api,'requestPermission',{value:async()=> 'granted',configurable:true})
 })
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.locator('input[type=file]').setInputFiles({name:'station.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(venue))})
 await expect(page.locator('.dropoff-recommendation strong')).toHaveText('Bay')
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await page.waitForFunction(()=>!!window.move)
 await page.evaluate(()=>window.move())
 const open=page.getByRole('button',{name:'Arrow',exact:true})
 await expect(open).toBeHidden()
 await page.getByText("I'm at the entrance").click()
 await open.tap()
 const finder=page.locator('.indoor-finder')
 await expect(finder).toContainText('25 m')
 await page.evaluate(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha:270})))
 await expect(finder).toContainText('North up')
 const heading=alpha=>page.evaluate(alpha=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha,absolute:true})),alpha)
 await heading(0)
 await expect(finder).toContainText('Turn right')
 await heading(270)
 await expect(finder).toContainText('Ahead')
 await expect.poll(()=>finder.locator('svg').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(1,3)
 await page.screenshot({path:'test-results/arrow.png'})
 await page.setViewportSize({width:844,height:390})
 await expect(finder).toBeVisible()
 await page.getByText('Next checkpoint',{exact:true}).click()
 await expect(finder).toContainText('Go up')
 await page.screenshot({path:'test-results/arrow-wide.png'})
 await page.getByRole('button',{name:'Back',exact:true}).click()
 await expect(page.locator('.three-host canvas')).toBeVisible()
 await page.setViewportSize({width:768,height:1024})
 await expect(open).toBeHidden()
 await page.setViewportSize({width:1366,height:820})
 await expect(open).toBeHidden()
})

test('phone demo counts down distance and returns to the indoor map',async({page})=>{
 await mockRoads(page)
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.locator('input[type=file]').setInputFiles({name:'station.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(venue))})
 await expect(page.locator('.dropoff-recommendation strong')).toHaveText('Bay')
 await page.getByText('Start demo journey',{exact:true}).click()
 const arrow=page.getByRole('button',{name:'Arrow',exact:true})
 await expect(arrow).toBeVisible({timeout:22000})
 await page.getByText('Pause',{exact:true}).click()
 await arrow.tap()
 const distance=page.locator('.finder-readout strong')
 await expect(page.locator('.finder-readout')).toContainText('Simulated distance')
 const initial=parseInt(await distance.innerText())
 await page.getByText('Resume',{exact:true}).click()
 await expect.poll(async()=>parseInt(await distance.innerText())).toBeLessThan(initial)
 await page.locator('.finder-map').tap()
 await expect(page.locator('.three-host canvas')).toBeVisible()
})
