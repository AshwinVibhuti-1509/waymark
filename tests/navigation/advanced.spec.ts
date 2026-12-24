import { test, expect, type Page } from '@playwright/test';
import { located, point, places, connections } from '../fixtures/bay';

// Use the public loader. The only simulated device API is geolocation.
const url = '/#/go/qa-bay/at/at-a';
const locationButton = (page: Page) => page.getByRole('button', { name: /use my location/i });
const start = (page: Page) => page.getByRole('button', { name: /start navigation/i });
const status = (page: Page) => page.getByRole('region',{name:'Active outdoor navigation'});
const remaining = (page: Page) => page.getByTestId('remaining-distance');
const manual = (page: Page) => page.getByRole('region',{name:'Active manual navigation'});
test.use({ actionTimeout: 8000 });

test.beforeEach(async ({page})=>{
  const {event,geography}=located();
  await page.route('**/events/qa-bay.json',r=>r.fulfill({json:{
    format:'waymark.event',schemaVersion:1,revision:1,event,publishedAt:event.startsAt,
  }}));
  await page.route('**/events/qa-bay.geo.json',r=>r.fulfill({json:geography}));
  await page.addInitScript(()=>{
    let seq=0;
    const listeners=new Map<number,PositionCallback>();
    const geo={
      watchPosition(success:PositionCallback, error?:PositionErrorCallback) {
        const id=++seq;
        if(location.search.includes('denied')) {
          queueMicrotask(()=>error?.({code:1,message:'Denied by QA',PERMISSION_DENIED:1,POSITION_UNAVAILABLE:2,TIMEOUT:3}));
        } else listeners.set(id,success);
        return id;
      },
      getCurrentPosition(){ throw Error('Unexpected one-shot location request'); },
      clearWatch(id:number){ listeners.delete(id); },
    };
    Object.defineProperty(navigator,'geolocation',{value:geo});
    window.addEventListener('qa-reading',e=>{
      if(e instanceof CustomEvent) for(const send of listeners.values()) send(e.detail);
    });
    window.addEventListener('qa-count',()=>{
      document.documentElement.dataset.qaCount=seq+'/'+listeners.size;
    });
  });
  page.on('pageerror',err=>{throw err;});
});

async function watchers(page:Page) {
  return page.evaluate(()=>{
    window.dispatchEvent(new Event('qa-count'));
    return document.documentElement.dataset.qaCount;
  });
}
async function send(page:Page,x:number,y:number,accuracy=6) {
  await page.evaluate(coords=>window.dispatchEvent(new CustomEvent('qa-reading',{
    detail:{coords,timestamp:Date.now()},
  })),{...point(x,y),accuracy,altitude:null,altitudeAccuracy:null,speed:null,heading:null});
}
async function selectHall(page:Page, denied=false) {
  await page.goto(denied?url.replace('/#','/?denied#'):url);
  await page.getByRole('tab',{name:'Explore',exact:true}).click();
  await page.getByLabel('Search destinations or activities').fill('Coral');
  const results=page.locator('button.go-dest-item');
  await expect(results).toHaveCount(1);
  await expect(results).toContainText('Coral Hall');
  await results.click();
  await expect(page.locator('.go-route-summary')).toContainText('Coral Hall');
  expect(await watchers(page)).toBe('0/0');
}
async function manualToPier(page:Page) {
  await manual(page).getByRole('button',{name:/next step/i}).click();
  await expect(manual(page)).toContainText(/Remaining: 100\s*m/);
  await expect(manual(page)).toContainText(/left/i);
}
async function confirmPier(page:Page) {
  await page.locator('#go-confirm-node').selectOption('b');
  await status(page).getByRole('button',{name:'I am here'}).click();
  await expect(remaining(page)).toContainText(/100\s*m/);
}
async function active(page:Page) {
  await selectHall(page);
  await start(page).click();
  await locationButton(page).click();
  await expect.poll(()=>watchers(page)).toBe('1/1');
}

test('public campus search, route overview, turn and manual fallback',async({page})=>{
  await selectHall(page);
  await expect(page.getByTestId('route-steps')).toContainText(/left/i);
  await start(page).click();
  await manualToPier(page);
  expect(await watchers(page)).toBe('0/0');
});
test('distinct alternative changes the first turn and length',async({page})=>{
  await selectHall(page);
  const routes=page.getByTestId('route-option');
  await expect(routes).toHaveCount(2);
  await expect(routes.first()).toContainText(/200\s*m/);
  await expect(routes.last()).toContainText(/220\s*m/);
  await routes.last().click();
  await page.screenshot({path:test.info().outputPath('alternative.png')});
  await expect(routes.last()).toHaveAttribute('aria-pressed','true');
  await expect(page.getByTestId('route-steps')).toContainText(/right/i);
  await expect(page.getByTestId('route-steps')).toContainText('Shell');
  await start(page).click();
  await expect(manual(page)).toContainText(/Remaining: 220\s*m/);
  await expect(manual(page)).toContainText('Shell');
  await manual(page).getByRole('button',{name:/next step/i}).click();
  await expect(manual(page)).toContainText(/right/i);
});
test('permission refusal leaves manual and QR origins available without prompting again',async({page})=>{
  await selectHall(page,true);
  await start(page).click();
  await locationButton(page).click();
  await expect(page.getByText(/denied|permission.*blocked/i).first()).toBeVisible();
  await manualToPier(page);
  await expect(page.locator('#go-cp')).toBeEnabled();
  expect(await watchers(page)).toBe('1/0');
  await page.goto('/?denied#/go/qa-bay/at/at-b');
  await expect(page.locator('#go-cp')).toHaveValue('at-b');
  expect(await watchers(page)).toBe('1/0');
});
test('uncertain fix cannot arrive, three fresh deviations needed',async({page})=>{
  await active(page);
  await send(page,100,100,80);
  await expect(status(page)).toContainText(/uncertain|accuracy|precise/i);
  for(let i=1;i<=3;i++){
    await send(page,50,-40-i);
    await expect(status(page)).toHaveAttribute('data-status',i===3?'off-route':'uncertain');
    await expect(status(page)).toContainText(i===3?/off.route/i:/uncertain|away/i);
  }
  await expect(page.getByRole('button',{name:/^new route$/i})).toBeVisible();
});
test('active progress, local-only fix, arrival and watcher teardown',async({page,context})=>{
  const traffic:string[]=[];
  page.on('request',r=>traffic.push(r.url(),r.postData()??''));
  page.on('console',m=>traffic.push(m.text()));
  page.on('websocket',ws=>ws.on('framesent',e=>traffic.push(e.payload.toString())));
  await active(page);
  const marker=point(40.123,2.314);
  const before=await context.storageState({indexedDB:true});
  const outgoing:string[]=[];
  page.on('request',r=>outgoing.push(r.url()));
  await send(page,40.123,2.314);
  // The measured route is 200 m and the screen rounds to tenths of a metre.
  await expect(remaining(page)).toHaveText(/Remaining: 159\.9\s*m/);
  await send(page,100,85,8);
  await expect(status(page)).toContainText(/arriving|look for/i);
  await send(page,100,93,6);
  await expect(status(page)).toHaveAttribute('data-status','arrived');
  await expect(status(page)).toContainText(/arrived/i);
  await expect.poll(()=>watchers(page)).toBe('1/0');
  expect(outgoing).toEqual([]);
  expect(await context.storageState({indexedDB:true})).toEqual(before);
  traffic.push(page.url(),await page.evaluate(()=>JSON.stringify(sessionStorage)),
    JSON.stringify(await context.storageState({indexedDB:true})));
  for(const v of [marker.latitude,marker.longitude]) expect(traffic.join(' ')).not.toContain(String(v).slice(0,11));
});
test('narrow active navigation has usable controls and stops on exit',async({page})=>{
  await page.setViewportSize({width:320,height:720});
  await active(page);
  await send(page,40,0);
  await expect(remaining(page)).toContainText(/160\s*m/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const stop=page.getByRole('button',{name:/stop navigation/i});
  await expect(stop).toBeVisible();
  const rect=await stop.boundingBox();
  expect(rect?.width).toBeGreaterThanOrEqual(44);
  expect(rect?.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({path:test.info().outputPath('active.png')});
  await stop.click();
  await expect.poll(()=>watchers(page)).toBe('1/0');
});

test('ambiguous paths need confirmation, matched path offers a reversible start',async({page})=>{
  await selectHall(page);
  await locationButton(page).click();
  const banner=page.getByTestId('position-match');
  await send(page,50,12,14);
  await expect(banner).toContainText(/several paths fit/i);
  await expect(banner.getByRole('button',{name:'Use as start'})).toHaveCount(0);
  await expect(page.locator('#go-cp')).toHaveValue('at-a');
  await send(page,50,0,5);
  await expect(banner).toContainText(/you seem to be at/i);
  await expect(banner.getByRole('button',{name:'Use as start'})).toBeEnabled();
  await banner.getByRole('button',{name:/not here/i}).click();
  await expect.poll(()=>watchers(page)).toBe('1/0');
  await expect(banner).toHaveCount(0);
});
test('leaving Go clears the watch',async({page})=>{
  await active(page);
  await send(page,40,0);
  await expect(remaining(page)).toContainText(/160\s*m/);
  await page.goto('/#/studio');
  await expect.poll(()=>watchers(page)).toBe('1/0');
});

async function matchStart(page:Page,x:number,y:number) {
  await selectHall(page);
  await locationButton(page).click();
  await send(page,x,y,5);
  const use=page.getByRole('button',{name:'Use as start'});
  await expect(use).toBeVisible();
  return use;
}

test('a matched point 55 m before the final door still needs guidance',async({page})=>{
  const use=await matchStart(page,100,45);
  await use.click();
  await expect(page.locator('#go-cp')).toHaveValue('');
  await expect(page.getByTestId('route-steps')).not.toContainText(/already at/i);
  await expect(page.getByTestId('route-steps')).toContainText(/follow.*coral hall/i);
});

test('remaining distance includes the unfinished approach to Pier',async({page})=>{
  const use=await matchStart(page,40,0);
  await use.click();
  await expect(page.locator('#go-cp')).toHaveValue('');
  await expect(page.getByTestId('route-steps')).toContainText(/follow.*pier/i);
  await start(page).click();
  await expect(manual(page)).toContainText(/Remaining: 160\s*m/);
  await expect(manual(page)).toContainText(/towards Pier/i);
  await expect.poll(()=>watchers(page)).toBe('1/0');
});

test('a fix older than 15 seconds cannot be applied as a fresh origin',async({page})=>{
  await page.clock.install();
  const use=await matchStart(page,40,0);
  await page.clock.fastForward(20000);
  if(await use.isVisible() && await use.isEnabled()) await use.click();
  await expect(page.locator('#go-cp')).toHaveValue('at-a');
  await expect(page.getByTestId('position-match')).not.toContainText(/you seem to be at/i);
});

test('CSV importer excludes a path without survey evidence',async({page})=>{
  await page.goto('/#/explore');
  await page.getByRole('button',{name:'Map layers and tools'}).click();
  await page.getByRole('button',{name:/Import survey CSVs/i}).click();
  for(const [name,text] of [['places.csv',places],['connections.csv',connections]] as const) {
    await page.getByLabel(name+' file').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(text)});
  }
  await page.getByRole('button',{name:'Load CSV graph'}).click();
  await expect(page.locator('#atlas-csv-from option')).toHaveCount(7);
  await expect(page.locator('[data-testid^=map-edge-]')).toHaveCount(6);
  await expect(page.getByTestId('map-edge-ag')).toHaveCount(0);
  await page.locator('#atlas-csv-to').selectOption('to-g');
  await expect(page.locator('.go-alt-pill')).toHaveCount(0);
  await expect(page.getByText(/Imported 7 places, 6 verified connections, 1 omitted/i)).toBeVisible();
  await expect(page.getByText(/ag: not-verified/)).toBeVisible();
});

test('manual confirmation overrides an uncertain outdoor position',async({page})=>{
  await active(page);
  await send(page,100,100,80);
  await expect(status(page)).toHaveAttribute('data-status','uncertain');
  await confirmPier(page);
  await expect(status(page)).toContainText(/left/i);
  await expect(status(page)).toHaveAttribute('data-status','on-route');
});

test('switching from active route to Team stops location',async({page})=>{
  await active(page);
  await send(page,40,0);
  await expect(remaining(page)).toContainText(/160\s*m/);
  await page.getByRole('tab',{name:'Team',exact:true}).click();
  await expect.poll(()=>watchers(page)).toBe('1/0');
});

test('delayed position cannot displace a more recent approach or trigger arrival',async({page})=>{
  await active(page);
  await send(page,40,0);
  await expect(remaining(page)).toContainText(/160\s*m/);
  await page.evaluate(coords=>window.dispatchEvent(new CustomEvent('qa-reading',{
    detail:{coords,timestamp:Date.now()-10000},
  })),{...point(100,100),accuracy:5,heading:null});
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await expect(remaining(page)).toContainText(/160\s*m/);
  await expect(status(page)).toHaveAttribute('data-status','on-route');
  expect(await watchers(page)).toBe('1/1');
});
