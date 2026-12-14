import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test('GPS and speech advance through consecutive road turns',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 await mockRoads(page)
 const steps=[{distance:333,name:'First',maneuver:{type:'depart'}},{distance:331,name:'Second',maneuver:{type:'turn',modifier:'right'}},{distance:333,name:'Third',maneuver:{type:'turn',modifier:'left'}},{distance:0,name:'',maneuver:{type:'arrive'}}]
 const coordinates=[[-71,42],[-71,42.003],[-70.996,42.003],[-70.996,42.006]]
 await page.route('**/route/v1/driving/**',r=>r.fulfill({json:{code:'Ok',routes:[{distance:997,duration:160,geometry:{type:'LineString',coordinates},legs:[{steps}]}],waypoints:[{distance:0,location:coordinates[0]},{distance:0,location:coordinates[3]}]}}))
 await page.addInitScript(()=>{
  navigator.geolocation.watchPosition=cb=>{window.move=(latitude,longitude)=>cb({coords:{latitude,longitude,accuracy:4}});return 12}
  window.spoken=[]
  window.speechSynthesis.speak=u=>window.spoken.push(u.text)
 })
 await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click()
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await page.waitForFunction(()=>!!window.move)
 async function check(lat,lon,expected){
  await page.evaluate(([lat,lon])=>window.move(lat,lon),[lat,lon])
  await expect(page.locator('strong[aria-live]')).toContainText(expected.split(', ').pop())
  await expect.poll(()=>page.evaluate(()=>window.spoken.at(-1))).toContain(expected)
 }
 await check(42,-71,'Turn right onto Second')
 await expect(page.locator('.turn')).not.toContainText('Third')
 await expect(page.locator('.road-3d .road-plane')).toBeVisible()
 await expect(page.locator('.navigation-arrow svg')).toBeVisible()
 await check(42.0005,-71,'Get ready. In ')
 await expect(page.locator('.prepare-turn')).toBeVisible()
 await check(42.0029,-71,'Now, Turn right onto Second')
 await check(42.003,-70.9995,'Turn left onto Third')
 await page.getByText("I'm at the entrance").click()
 const canvas=page.locator('.three-host canvas')
 await expect(canvas).toBeVisible()
 await expect(canvas).toHaveAttribute('data-checkpoint',/.+/)
 const first=await canvas.getAttribute('data-checkpoint')
 await page.locator('.turn').getByText('Next checkpoint',{exact:true}).click()
 await expect(canvas).not.toHaveAttribute('data-checkpoint',first)
 await page.getByText('2D map',{exact:true}).click()
 await expect(page.locator('.osm-map')).toBeVisible()
 await expect(page.locator('.navigation-arrow svg')).toBeVisible()
})
