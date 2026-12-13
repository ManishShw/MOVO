export async function mockRoads(page){
  await page.route('https://photon.komoot.io/reverse**',r=>r.fulfill({json:{features:[]}}));
  await page.route('https://tile.openstreetmap.org/**',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64')}));
  await page.route('https://routing.openstreetmap.de/**',async r=>{
    const url=new URL(r.request().url()),points=url.pathname.split('/driving/')[1].split(';').map(p=>p.split(',').map(Number));
    const json=url.pathname.includes('/table/')?{code:'Ok',durations:[points.slice(1).map(()=>400)],distances:[points.slice(1).map(()=>2400)],sources:[{distance:0,location:points[0]}],destinations:points.slice(1).map(location=>({distance:0,location}))}:{code:'Ok',routes:[{distance:2400,duration:400,geometry:{type:'LineString',coordinates:[points[0],[points[0][0],points[1][1]],points[1]]},legs:[{steps:[{name:'Test Street',distance:2400,duration:400,maneuver:{type:'depart',modifier:'east'}}]}]}],waypoints:points.map(location=>({distance:0,location}))};
    await r.fulfill({json});
  });
}
