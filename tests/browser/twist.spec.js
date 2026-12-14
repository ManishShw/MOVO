import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test.use({hasTouch:true,viewport:{width:390,height:844}})

async function gesture(page,degrees,scale=1){
 const client=await page.context().newCDPSession(page)
 const send=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints})
 for(let i=0;i<=10;i++){
  const angle=i/10*degrees*Math.PI/180,r=50*(1+(scale-1)*i/10)
  await send(i?'touchMove':'touchStart',[-1,1].map((sign,id)=>({
   x:175+sign*r*Math.cos(angle),y:310+sign*r*Math.sin(angle),id:id+1
  })))
 }
 await send('touchEnd',[])
 await client.detach()
}
test('twist, pinch and restore heading on outdoor and indoor maps',async({page})=>{
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.watchPosition=cb=>{
  window.move=heading=>cb({coords:{latitude:42.355,longitude:-71.062,accuracy:4,heading,speed:5}})
  return 2
 })
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await expect(page.locator('.dropoff-recommendation')).toBeVisible()
 const bearing=()=>page.locator('.north-toggle b').evaluate(el=>parseFloat(el.style.transform.slice(7)))
 await gesture(page,60)
 await expect.poll(bearing).toBeCloseTo(60,0)
 await page.getByLabel('Reset to north up').click()
 await expect.poll(bearing).toBeCloseTo(0,0)
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await page.waitForFunction(()=>!!window.move)
 await page.evaluate(()=>window.move(0))
 await expect(page.locator('.turn')).toContainText('Test Street')
 await expect(page.locator('.road-3d')).toBeVisible()
 await gesture(page,45,2)
 await expect.poll(bearing).toBeCloseTo(45,0)
 await expect(page.locator('.leaflet-tile-pane img[src*="/18/"]').first()).toBeAttached()
 await page.evaluate(()=>window.move(90))
 await page.waitForTimeout(600)
 await expect.poll(bearing).toBeCloseTo(45,0)
 await gesture(page,0,.5)
 await expect(page.locator('.leaflet-tile-pane img[src*="/17/"]').first()).toBeAttached()
 await page.getByText('2D map',{exact:true}).click()
 await page.getByLabel('Resume automatic rotation').click()
 await expect.poll(async()=>((await bearing())+360)%360).toBeCloseTo(270,0)
 await page.getByText("I'm at the entrance").click()
 await page.waitForTimeout(600)
 const before=await bearing()
 await expect(page.locator('.leaflet-control-zoom-in')).toHaveAttribute('aria-disabled','false')
 await gesture(page,-50)
 await expect.poll(async()=>((await bearing())-before+720)%360).toBeCloseTo(310,0)
 await page.getByText('3D view',{exact:true}).click()
 const canvas=page.locator('.three-host canvas')
 await expect(canvas).toBeVisible()
 const image=await canvas.screenshot()
 await gesture(page,65)
 await expect(page.getByText('Recenter')).toBeVisible()
 expect((await canvas.screenshot()).equals(image)).toBe(false)
 await page.getByRole('button',{name:'Zoom in',exact:true}).click()
 await page.getByText('Next checkpoint',{exact:true}).click()
 await expect(page.getByText('Recenter')).toBeVisible()
 await page.getByRole('button',{name:'Zoom out',exact:true}).click()
 await page.getByText('Recenter').click()
 await expect(page.getByText('Recenter')).toBeHidden()
 expect(errors).toEqual([])
})
