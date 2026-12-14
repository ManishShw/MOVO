import {test,expect} from '@playwright/test'
import {mockRoads} from './osm-fixture'
test('demo moves between ticks and pauses without jumping',async({page})=>{
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await mockRoads(page)
 await page.setViewportSize({width:390,height:844})
 await page.goto('/#map')
 await page.getByText('Try demo').click()
 await page.getByRole('button',{name:'Start demo journey',exact:true}).click()
 await expect(page.locator('.road-3d')).toBeVisible()
 await page.getByText('2D map',{exact:true}).click()
 const arrow=page.locator('.navigation-arrow')
 await expect(arrow).toBeVisible()
 await page.waitForTimeout(1700)
 const samples=await arrow.evaluate(async el=>{
  const moves=new Set()
  for(let i=0;i<12;i++){
   await new Promise(resolve=>setTimeout(resolve,55))
   moves.add(el.style.transform)
  }
  return moves.size
 })
 expect(samples).toBeGreaterThan(3)
 await page.getByText('Pause',{exact:true}).click()
 const position=()=>arrow.evaluate(el=>el.style.transform)
 const paused=await position()
 await page.waitForTimeout(500)
 expect(await position()).toBe(paused)
 await page.getByText('Resume',{exact:true}).click()
 await expect.poll(position).not.toBe(paused)
 await page.getByText('3D view',{exact:true}).click()
 await expect(page.locator('.road-3d .navigation-arrow')).toBeVisible()
 await expect(page.locator('.three-host canvas')).toBeVisible({timeout:20000})
 expect(errors).toEqual([])
})
