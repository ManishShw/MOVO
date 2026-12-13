import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'

for(const mobile of [false,true])test.describe(mobile?'touch':'mouse',()=>{
 test.use({hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1280,height:800}})
 test('inspect and pin a 3D indoor junction',async({page})=>{
  await mockRoads(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/#map')
  await page.getByText('Try demo').click()
  const graph={schemaVersion:1,id:'test',name:'Central Hall',lat:22,lon:88,
   nodes:['entrance','junction','platform'].map((kind,i)=>({kind,id:String(i),name:['Main entrance','Ticket counter','Platform 4'][i],level:0,levelName:'Ground floor',lat:22,lon:88+(i-1)*.0005})),
   edges:[0,1].map(i=>({id:'path'+i,source:String(i),target:String(i+1),mode:1,length:42,bidirectional:true})),
   dropoffs:[{id:'bay',nodeId:'0',name:'Bay A',lat:22,lon:87.9995,accessible:true,designated:true}]}
  await page.locator('input[type=file]').setInputFiles({name:'labels.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(graph))})
  await expect(page.locator('.dropoff-recommendation strong')).toHaveText('Bay A')
  await page.getByRole('button',{name:'Indoor',exact:true}).click()
  await page.getByText('3D view',{exact:true}).click()
  const canvas=page.locator('.three-host canvas'),label=page.locator('.node-label')
  await expect(canvas).toBeVisible()
  if(mobile)await canvas.tap()
  else{
   await canvas.hover()
   await expect(label).toContainText('Ticket counter')
   await page.mouse.move(20,20)
   await expect(label).toBeHidden()
   await canvas.click()
   await page.mouse.move(20,20)
  }
  await expect(label).toBeVisible()
  await expect(label).toContainText('Ticket counter')
  await expect(label).toContainText('Ground floor')
  await page.getByLabel('Close node label').click()
  await expect(label).toBeHidden()
  await canvas.focus()
  await page.keyboard.press('ArrowRight')
  await expect(label).toContainText('Main entrance')
  await page.keyboard.press('Escape')
  await expect(label).toBeHidden()
  expect(errors).toEqual([])
 })
})
