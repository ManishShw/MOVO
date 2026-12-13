import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test('GPS ranks both fields, refreshes late and keeps distant matches',async({page})=>{
 await mockRoads(page)
 await page.addInitScript(()=>navigator.geolocation.getCurrentPosition=cb=>{window.fix=()=>cb({coords:{latitude:22.57012,longitude:88.36012,accuracy:5}})})
 const requests=[]
 await page.route('https://photon.komoot.io/**',async r=>{
  requests.push(new URL(r.request().url()).searchParams)
  await r.fulfill({json:{features:[{geometry:{coordinates:[77.2,28.6]},properties:{name:'Far station'}},{geometry:{coordinates:[88.36012,22.57112]},properties:{name:'Near station'}}]}})
 })
 await page.goto('/#map')
 await page.getByText('Where to?').click()
 await page.locator('.simple-search .quick-edit').click()
 await page.locator('#search-Pickup').fill('station ')
 const pickup=page.locator('#Pickup-results button')
 await expect(pickup.filter({hasText:'Far station'})).toBeAttached()
 await expect(pickup.first()).not.toContainText('Near station')
 await page.evaluate(()=>window.fix())
 await expect(pickup.first()).toContainText('Near station')
 await expect(pickup.first()).toContainText('111 m')
 await expect.poll(()=>requests.at(-1).get('lat')).toBe('22.57')
 expect(requests.at(-1).get('lon')).toBe('88.36')
 await pickup.filter({hasText:'Far station'}).click()
 await page.locator('#search-Drop-off').fill('station')
 await expect(page.locator('#Drop-off-results button').first()).toContainText('Near station')
})
