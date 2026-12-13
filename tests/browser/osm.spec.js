import {test,expect} from '@playwright/test';
import {mockRoads} from './osm-fixture';
test('OSM attribution, map pickup, and GPS pickup work',async({page,context})=>{
  await mockRoads(page);await context.grantPermissions(['geolocation']);await context.setGeolocation({latitude:42.355,longitude:-71.062});
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await expect(page.getByRole('link',{name:'OpenStreetMap contributors'})).toBeVisible();
  await page.getByText('Edit trip').click();await page.getByRole('button',{name:'Choose pickup on map'}).click();await page.locator('.osm-map').click({position:{x:320,y:240}});
  await expect(page.locator('#search-Pickup')).toHaveAttribute('placeholder','Pinned pickup');
  await page.getByText('Edit trip').click();await page.getByRole('button',{name:'Use my location'}).click();await expect(page.locator('#search-Pickup')).toHaveAttribute('placeholder','Current location');await page.getByLabel('Close planner').click();
  await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.getByText('Details',{exact:true}).click();await page.getByText('Driving directions ·',{exact:false}).click();await expect(page.locator('.driving-directions')).toContainText('Test Street');
});
test('road outage clears previous route and never draws a fake replacement',async({page})=>{
  await mockRoads(page);await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.route('https://routing.openstreetmap.de/**',r=>r.abort());
  await page.getByText('Edit trip').click();await page.locator('#search-Pickup').fill('42.345, -71.091');await page.getByLabel('Pickup',{exact:true}).press('Enter');await page.getByLabel('Close planner').click();
  await expect(page.locator('.dropoff-recommendation')).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Road route unavailable'})).toBeVisible();
  await expect(page.getByText('No estimated road line is substituted.',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:'Start demo journey',exact:true})).toHaveCount(0);
});
test('GPS denial leaves the existing pickup intact',async({page})=>{
  await mockRoads(page);await page.addInitScript(()=>{navigator.geolocation.getCurrentPosition=(_ok,fail)=>fail({code:1});});
  await page.goto('/#map');await page.getByRole('button',{name:'Try demo'}).click();await expect(page.locator('.dropoff-recommendation')).toBeVisible();
  await page.getByText('Edit trip').click();await page.getByRole('button',{name:'Use my location'}).click();await expect(page.getByRole('status')).toContainText('permission was denied');
  await expect(page.locator('#search-Pickup')).toHaveAttribute('placeholder',/Example pickup/);
});
