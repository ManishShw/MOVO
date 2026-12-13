import {test,expect} from '@playwright/test'
test('real search and road route in Kolkata',async({page})=>{
 test.skip(process.env.MOVO_LIVE_OSM!=='1')
 page.on('requestfailed',r=>{if(r.url().includes('photon'))console.log(r.failure())})
 await page.goto('/#map')
 await page.getByText('Where to?').click()
 await page.locator('.simple-search .quick-edit').click()
 for(const [label,q] of [['Pickup','Howrah Station Kolkata'],['Drop-off','Victoria Memorial Kolkata']]){
  await page.getByLabel(label,{exact:true}).fill(q)
  await page.locator('.choices button').first().click({timeout:16000})
 }
 await expect(page.locator('.dropoff-recommendation')).toBeVisible({timeout:45000})
 await expect(page.locator('.trip-head')).toContainText('Road directions only')
})
