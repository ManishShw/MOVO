import {test,expect} from '@playwright/test';
import {mockRoads} from './osm-fixture';
test.beforeEach(async({page})=>{await mockRoads(page);});
test('planner, driver-to-indoor transition, checkpoint arrival, and 3D map',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await expect(page.locator('.dropoff-recommendation strong')).toContainText('Elevator');
  await page.screenshot({path:'test-results/desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Start demo journey',exact:true}).click();
  await expect(page.locator('.live-instruction')).toContainText('Start on Test Street.');
  await expect(page.locator('.live-instruction')).not.toContainText('Driver view');
  await expect(page.locator('.trip-head,.trip-body,.route-summary')).toHaveCount(0);
  await expect(page.locator('.three-host canvas')).toBeVisible({timeout:20000});
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await expect(page.getByRole('button',{name:'2D map',exact:true})).toBeVisible();
  await expect(page.locator('.three-host canvas')).toBeVisible();
  const canvas=page.locator('.three-host canvas')
  const box=await canvas.boundingBox()
  await canvas.click({position:{x:box.width/2+170,y:box.height*.60}})
  await expect(page.locator('.node-label')).toBeVisible()
  await expect(page.locator('.node-label strong')).not.toBeEmpty()
  await expect(page.getByRole('button',{name:'Recenter'})).toHaveCount(0)
  await page.screenshot({path:'test-results/indoor-3d.png',fullPage:true});
  await page.getByText('End demo',{exact:true}).click();
  await page.getByRole('button',{name:'Details',exact:true}).click();await page.getByRole('button',{name:'Checkpoints',exact:true}).click();
  await page.getByText('Show route checkpoint codes').click();
  const last=await page.locator('.checkpoint-code').last().textContent();
  await page.getByLabel('Checkpoint code',{exact:true}).fill(last);
  await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.locator('.turn')).toContainText('You have arrived');
  expect(errors).toEqual([]);
});
test('outage recalculates route and strict mode rejects unknown attributes',async({page})=>{
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.getByRole('button',{name:'Route and elevator settings',exact:true}).click();
  await page.getByLabel('Verified accessibility only',{exact:false}).check();
  await page.getByRole('button',{name:'Close dialog'}).click();
  await expect(page.getByRole('heading',{name:'No matching route'})).toBeVisible();
  await page.getByRole('button',{name:'Review route settings'}).click();
  await page.getByRole('button',{name:'Restore demo defaults'}).click();
  await page.getByRole('button',{name:'Close dialog'}).click();
  await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.getByText('Edit trip').click();await page.locator('#search-Drop-off').fill('Harvard');await page.locator('.choices button').first().click();await page.getByLabel('Close planner').click();
  await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.getByText('Edit trip').click();await page.getByLabel('Interface language').selectOption('bn');
  await expect(page.locator('#planner')).toContainText('আপনার যাত্রা');
});
test('mobile view, accessibility controls, and invalid checkpoint',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();
  await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:'Accessibility',exact:true}).click();
  await page.getByLabel('High contrast',{exact:false}).check();await page.getByLabel('Large text',{exact:false}).check();
  await page.getByRole('button',{name:'Close dialog'}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await page.getByRole('button',{name:'Details',exact:true}).click();await page.getByRole('button',{name:'Checkpoints',exact:true}).click();
  await page.getByLabel('Checkpoint code',{exact:true}).fill('wrong-checkpoint');await page.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('not on your current route');
  await page.screenshot({path:'test-results/mobile.png',fullPage:true});
});
test('valid custom venue import can be routed and exported',async({page})=>{
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  const graph={schemaVersion:1,id:'hospital',name:'Test Hospital',lat:22.57,lon:88.36,nodes:[{id:'a',name:'Entrance',kind:'entrance',lat:22.57,lon:88.36,level:0},{id:'b',name:'Ward B',kind:'platform',lat:22.5701,lon:88.36,level:0}],edges:[{id:'ab',source:'a',target:'b',mode:1,length:12,bidirectional:true}],dropoffs:[{id:'bay',nodeId:'a',name:'Bay A',lat:22.57,lon:88.36,designated:true,accessible:true}]};
  await page.locator('input[type=file]').setInputFiles({name:'venue.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(graph))});
  await expect(page.locator('.dropoff-recommendation strong')).toHaveText('Bay A');
  await expect(page.locator('#target')).toHaveValue('b');
  await page.getByRole('button',{name:'Venue data',exact:true}).click();
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export current venue'}).click();
  expect((await download).suggestedFilename()).toBe('hospital.json');
});
