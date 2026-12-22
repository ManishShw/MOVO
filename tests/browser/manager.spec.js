import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test.use({hasTouch:true,viewport:{width:390,height:844}})
test('create, persist, navigate, edit and remove a hospital',async({page})=>{
 await mockRoads(page)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  navigator.geolocation.watchPosition=cb=>{
   window.fix=(latitude,accuracy=2,age=0)=>cb({coords:{latitude,longitude:88.36,accuracy},timestamp:Date.now()-age})
   return 77
  }
  navigator.geolocation.clearWatch=id=>window.cleared=id
 })
 const btn=name=>page.getByRole('button',{name,exact:true})
 const field=name=>page.getByRole(['Venue type','Point type','From','To','Indoor positioning'].includes(name)?'combobox':['Latitude','Longitude','Length (m)'].includes(name)?'spinbutton':'textbox',{name,exact:true})
 page.setDefaultTimeout(6500)
 async function manage(){
  await btn('Venue data').click()
  await btn('Manage venues').click()
 }
 await page.goto('/#map')
 await manage()
 await btn('+ New venue').click()
 await field('Venue name').fill('Garden Hospital')
 await field('Venue type').selectOption('Hospital')
 await page.screenshot({path:'test-results/manager.png'})
 for(const [name,kind,lat] of [['Gate','entrance','22.57'],['Desk','waypoint','22.5702'],['Ward','platform','22.5704']]){
  await field('Point name').fill(name)
  await field('Point type').selectOption(kind)
  await field('Latitude').fill(lat)
  await field('Longitude').fill('88.36')
  await btn('Add point').click()
 }
 await btn('Save venue').click()
 await expect(page.getByRole('alert')).toContainText('Connect an entrance')
 await btn('Paths (0)').click()
 await field('From').selectOption({index:1})
 for(const index of [2,3]){
  await field('To').selectOption({index})
  await field('Length (m)').fill('22')
  await btn('Add path').click()
 }
 await btn('Save venue').click()
 await expect(btn('Open')).toBeVisible()
 await page.reload()
 await manage()
 await btn('Open').click()
 await field('From').selectOption({label:'Gate · Level 0'})
 await field('To').selectOption({label:'Ward · Level 0'})
 await expect(page.locator('.inside-plan')).toContainText('44 m')
 await btn('Start').click()
 await field('Indoor positioning').selectOption('device')
 await page.waitForFunction(()=>!!window.fix)
 await page.evaluate(()=>window.fix(22.5701,50))
 await expect(page.locator('.turn')).toContainText('No reliable fix')
 await page.evaluate(()=>window.fix(22.5701))
 await expect(page.locator('.turn')).toContainText('11 m')
 await page.evaluate(()=>window.fix(22.5702))
 await page.waitForTimeout(1100)
 await page.evaluate(()=>window.fix(22.5702))
 await expect(page.locator('.turn')).toContainText('toward Ward')
 await btn('End guidance').click()
 await expect.poll(()=>page.evaluate(()=>window.cleared)).toBe(77)
 await manage()
 await btn('Edit').click()
 await field('Venue name').fill('New Hospital')
 await btn('Save venue').click()
 await expect(page.locator('.manager')).toContainText('New Hospital')
 page.once('dialog',dialog=>dialog.accept())
 await btn('Delete').click()
 await expect(page.locator('.manager')).not.toContainText('New Hospital')
 expect(errors).toEqual([])
})
