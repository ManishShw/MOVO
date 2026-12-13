import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'

test('GPS and pins display nearby streets while routing to exact coordinates',async({page,context})=>{
 await mockRoads(page)
 await context.grantPermissions(['geolocation'])
 await context.setGeolocation({latitude:22.570123,longitude:88.360123})
 await page.route('https://photon.komoot.io/reverse**',r=>{
  const params=new URL(r.request().url()).searchParams
  const lon=+params.get('lon'),lat=+params.get('lat')
  return r.fulfill({json:{features:[{geometry:{coordinates:[lon,lat]},properties:{street:lat===22.57?'Park Street':'Station Road',city:'Kolkata'}}]}})
 })
 const roads=[]
 page.on('request',r=>{if(r.url().includes('/route/v1/driving/'))roads.push(r.url())})
 await page.goto('/#map')
 await expect(page.locator('.browse-trip')).toContainText('Near Park Street, Kolkata')
 await page.getByText('Where to?').click()
 await page.locator('#search-Drop-off').fill('22.580456, 88.370456')
 await page.locator('#search-Drop-off').press('Enter')
 await expect(page.locator('#search-Drop-off')).toHaveAttribute('placeholder','Near Station Road, Kolkata')
 await page.getByLabel('Close planner').click()
 await expect(page.locator('.trip-head')).toContainText('Near Station Road, Kolkata')
 await expect.poll(()=>roads.join(' ')).toContain('88.360123,22.570123;88.370456,22.580456')
})
