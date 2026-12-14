import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test.use({hasTouch:true,viewport:{width:390,height:844}})

async function pan(page){
 const client=await page.context().newCDPSession(page)
 const touch=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:320}]:[]})
 await touch('touchStart',125)
 for(let x=135;x<=225;x+=10)await touch('touchMove',x)
 await page.waitForTimeout(150)
 await touch('touchEnd')
 await client.detach()
 await expect(page.getByText('Recenter',{exact:true})).toBeVisible()
}
test('GPS moves the arrow without undoing a pan until recentered',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.watchPosition=cb=>{
  window.move=latitude=>cb({coords:{latitude,longitude:-71.062,accuracy:5,heading:0,speed:5}})
  return 1
 })
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await page.waitForFunction(()=>!!window.move)
 await page.evaluate(()=>window.move(42.355))
 await expect(page.locator('.turn')).toContainText('Test Street')
 const x=async()=>(await page.locator('.navigation-arrow').boundingBox()).x
 const initial=await x()
 await pan(page)
 await page.evaluate(()=>window.move(42.3551))
 await page.waitForTimeout(400)
 expect(await x()).toBeGreaterThan(initial+50)
 await page.getByText('Recenter').click()
 await expect.poll(x).toBeCloseTo(initial,-1)
 await page.getByText("I'm at the entrance").click()
 await expect(page.locator('.three-host canvas')).toBeVisible()
 await pan(page)
 await page.getByText('Recenter').click()
 await expect(page.getByText('Recenter')).toBeHidden()
})
test('demo continues while exploring the map',async({page})=>{
 await mockRoads(page)
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.getByText('Start demo journey',{exact:true}).click()
 await expect(page.locator('.road-3d .navigation-arrow')).toBeVisible()
 await pan(page)
 const position=()=>page.locator('.navigation-arrow').evaluate(el=>el.style.transform)
 const first=await position()
 await expect.poll(position).not.toBe(first)
 await page.getByText('Recenter').click()
 await expect(page.getByText('Recenter')).toBeHidden()
 await expect(page.getByText('Pause',{exact:true})).toBeVisible()
})
