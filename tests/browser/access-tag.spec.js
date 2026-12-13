import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test('wheelchair status follows the selected feature and clears on untagged pins',async({page})=>{
 await mockRoads(page)
 await page.setViewportSize({width:390,height:844})
 await page.route('https://photon.komoot.io/**',r=>r.fulfill({json:{features:['no','limited','yes',null].map((wheelchair,i)=>({geometry:{coordinates:[88.36+i*.01,22.57]},properties:{name:'Test '+i,wheelchair,osm_id:100+i,osm_type:'N'}}))}}))
 await page.route('https://overpass-api.de/**',r=>r.fulfill({json:{elements:[{tags:{wheelchair:'no'}}]}}))
 await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click()
 const tag=page.locator('.sheet > .wheel-tag')
 await expect(tag).toContainText('Wheelchair accessible')
 await page.getByText('Edit trip').click()
 for(const [i,label] of ['Not wheelchair accessible','Limited wheelchair access','Wheelchair accessible','Not wheelchair accessible'].entries()){
  await page.getByLabel('Drop-off',{exact:true}).fill('test')
  await page.getByLabel('Search Drop-off',{exact:true}).click()
  await page.getByText('Test '+i,{exact:true}).click()
  await expect(page.locator('.place-search').last().locator('.wheel-tag')).toContainText(label)
 }
 await page.getByText('Choose drop-off on map').click()
 await page.locator('.osm-map').click({position:{x:180,y:245}})
 await expect(tag).toContainText('Wheelchair access unverified')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
})
