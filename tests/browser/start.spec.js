import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'

test('Start takes over pending location request and retries after denial',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>{
  navigator.geolocation.getCurrentPosition=cb=>{window.late=cb}
  let attempts=0
  navigator.geolocation.watchPosition=(cb,fail)=>{
   if(++attempts===1)fail({code:1})
   else cb({coords:{latitude:42.355,longitude:-71.062,accuracy:5}})
   return attempts
  }
 })
 await page.goto('/#map')
 await page.getByText('Where to?').click()
 await page.locator('#search-Drop-off').fill('42.35, -71.06')
 await page.getByLabel('Search Drop-off',{exact:true}).click()
 await page.getByLabel('Close planner').click()
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await expect(page.locator('.turn')).toContainText('Allow location')
 await page.getByText('Retry GPS').click()
 await page.evaluate(()=>window.late({coords:{latitude:40,longitude:-70,accuracy:10}}))
 await expect(page.locator('.turn')).toContainText('Start on Test Street.')
 await expect(page.locator('.turn')).not.toContainText('Driver view')
})
test('timeout recovers from network-assisted location',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>{
  navigator.geolocation.getCurrentPosition=(cb,fail,opts)=>{if(!opts.enableHighAccuracy)cb({coords:{latitude:42.355,longitude:-71.062,accuracy:15}})}
  navigator.geolocation.watchPosition=(cb,fail)=>{fail({code:3});return 22}
 })
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await expect(page.locator('.turn')).toContainText('Test Street')
})
test('planned directions are available without precise GPS',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.watchPosition=cb=>{cb({coords:{latitude:42,longitude:-71,accuracy:700}});return 3})
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await expect(page.locator('.turn')).toContainText('Low GPS accuracy')
 await page.getByText('View directions').click()
 await expect(page.getByRole('dialog')).toContainText('Test Street')
})
