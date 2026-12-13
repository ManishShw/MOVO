import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
function grantMotion(){
 for(const api of [window.DeviceMotionEvent,window.DeviceOrientationEvent]){
  Object.defineProperty(api,'requestPermission',{value:async()=> 'granted',configurable:true})
 }
}
test('GPS opens a local map without selecting a trip and compass follows rotation',async({page,context})=>{
 await mockRoads(page)
 await page.addInitScript(grantMotion)
 await context.grantPermissions(['geolocation'])
 await context.setGeolocation({latitude:22.57,longitude:88.36})
 const routes=[]
 page.on('request',r=>{if(r.url().includes('/driving/'))routes.push(r.url())})
 await page.goto('/#map')
 await expect(page.locator('.browse-trip')).toContainText('Current location')
 await expect(page.locator('.leaflet-tile-pane img[src*="/16/"]').first()).toBeAttached()
 await page.getByLabel('Follow phone heading').click()
 await page.evaluate(()=>window.dispatchEvent(new DeviceOrientationEvent('deviceorientation',{absolute:true,alpha:270})))
 await expect.poll(()=>page.locator('.north-toggle b').evaluate(el=>el.style.transform)).toMatch(/rotate\((-90|270)deg/)
 await page.getByLabel('Switch to north up').click()
 await expect.poll(()=>page.locator('.north-toggle b').evaluate(el=>el.style.transform)).toMatch(/rotate\((0|360)deg/)
 expect(routes).toEqual([])
})
test('manual pickup wins over delayed GPS',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.getCurrentPosition=cb=>{window.fix=()=>cb({coords:{latitude:42,longitude:-71}})})
 await page.goto('/#map')
 await page.getByText('Where to?').click()
 await page.locator('.simple-search .quick-edit').click()
 await page.locator('#search-Pickup').fill('22.57, 88.36')
 await page.getByLabel('Pickup',{exact:true}).press('Enter')
 await page.evaluate(()=>window.fix())
 await expect(page.locator('.simple-search .quick-edit')).toContainText('Pinned pickup')
})
test('location denial leaves a blank planner and usable map',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.getCurrentPosition=(_,fail)=>fail({code:1}))
 await page.goto('/#map')
 await expect(page.locator('.browse-trip')).toContainText('permission was denied')
 await page.getByText('Where to?').click()
 await expect(page.locator('#search-Drop-off')).toHaveAttribute('placeholder','Search an address or place')
 await expect(page.locator('.mobility-grid')).toHaveCount(0)
})
test('gyro yaw follows gravity when compass is unavailable',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(grantMotion)
 await page.goto('/#map')
 await page.getByLabel('Follow phone heading').click()
 await page.evaluate(async()=>{
  for(let i=0;i<6;i++){
   window.dispatchEvent(new DeviceMotionEvent('devicemotion',{accelerationIncludingGravity:{x:0,y:0,z:9.81},rotationRate:{alpha:90,beta:0,gamma:0}}))
   await new Promise(resolve=>setTimeout(resolve,40))
  }
 })
 await expect.poll(()=>page.locator('.north-toggle b').evaluate(el=>parseFloat(el.style.transform.slice(7)))).toBeGreaterThan(2)
})

