import {test,expect} from '@playwright/test';
test('live OSM tiles and OSRM streets load from the configured public providers',async({page})=>{
  test.setTimeout(90000);test.skip(process.env.MOVO_LIVE_OSM!=='1','Opt-in live-provider smoke test; ordinary tests mock external traffic.');
  const errors=[],roads=[],tiles=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().includes('routing.openstreetmap.de')&&r.status()===200)roads.push(r.url());if(r.url().includes('tile.openstreetmap.org')&&r.status()===200)tiles.push(r.url());});
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible({timeout:60000});
  await expect(page.getByRole('link',{name:'OpenStreetMap contributors'})).toBeVisible();
  await expect.poll(()=>tiles.length).toBeGreaterThan(0);
  expect(roads.some(url=>url.includes('/table/'))).toBeTruthy();expect(roads.some(url=>url.includes('/route/'))).toBeTruthy();
  await page.getByText('Details',{exact:true}).click();await page.getByText('Driving directions ·',{exact:false}).click();await expect(page.locator('.driving-directions li').first()).toBeVisible();
  await page.screenshot({path:'test-results/osm-live-desktop.png',fullPage:true});
  await page.getByRole('button',{name:'Indoor',exact:true}).click();await expect(page.locator('.leaflet-overlay-pane path').first()).toBeVisible();
  await page.screenshot({path:'test-results/osm-live-indoor.png',fullPage:true});
  expect(errors).toEqual([]);
});
