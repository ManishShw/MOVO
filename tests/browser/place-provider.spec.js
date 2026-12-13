import {test,expect} from '@playwright/test'
test('real search and road route in Kolkata',async({page})=>{
 test.skip(process.env.MOVO_LIVE_OSM!=='1')
 page.on('requestfailed',r=>{if(r.url().includes('photon'))console.log(r.failure())})
 await page.goto('/#map')
 await page.getByText('Where to?').click()
 for(const [label,q] of [['Pickup','Howrah Station Kolkata'],['Drop-off','Victoria Memorial Kolkata']]){
  await page.getByLabel(label,{exact:true}).fill(q)
  await page.getByLabel('Search '+label,{exact:true}).click()
  await page.locator('.choices button').first().click({timeout:16000})
 }
 await page.getByLabel('Close planner').click()
 await expect(page.locator('.dropoff-recommendation')).toBeVisible({timeout:45000})
 await expect(page.locator('.trip-head')).toContainText('Road directions only')
})
