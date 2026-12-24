import { test, expect, type Page } from '@playwright/test';
import geometry from '../../examples/campus/rvce-confirmed/geometry.json' with {type:'json'};

async function library(page:Page) {
  await page.goto('/#/explore');
  await page.getByLabel('Search RVCE buildings and landmarks').fill('library');
  const results=page.getByRole('listbox');
  await expect(results.getByRole('button')).toHaveCount(1);
  await results.getByRole('button',{name:/New Library/i}).click();
  const panel=page.getByRole('region',{name:'Selected campus destination'});
  await expect(panel.getByRole('heading')).toHaveText('New Library');
  await expect(page.locator('#atlas-origin')).toHaveValue('main-entrance');
  await panel.getByRole('button',{name:'Directions'}).click();
  return panel;
}

test('map first, expandable panel, layers, attribution and limitations', async({page})=>{
  await page.goto('/#/explore');
  await expect(page.getByLabel('Interactive OpenStreetMap-based',{exact:false})).toBeVisible();
  const credit=page.getByRole('link',{name:/OpenStreetMap contributors/});
  await expect(credit).toHaveAttribute('href','https://www.openstreetmap.org/copyright');
  await expect(credit).toBeInViewport({ratio:0.95});
  await expect(page.locator('[data-testid^=atlas-bldg-]')).toHaveCount(23);
  await page.screenshot({path:test.info().outputPath('atlas.png')});
  const panel=page.getByLabel('Campus explorer panel');
  const grip=page.getByRole('button',{name:/Expand or collapse campus panel/});
  if ((page.viewportSize()?.width ?? 0) >= 900) {
    await expect(panel).toBeVisible();
    await expect(grip).toHaveCount(0);
    await page.getByRole('button',{name:'All 23 places'}).click();
    await expect(panel.locator('.atlas-list-row')).toHaveCount(23);
    await page.getByRole('button',{name:'Show fewer'}).click();
  } else for(const snap of ['half','full','peek']){
    await grip.click();
    await expect(panel).toHaveAttribute('data-snap',snap);
  }
  const layers=page.getByRole('button',{name:'Map layers'});
  await layers.click();
  const roads=page.getByRole('checkbox',{name:'Paths & roads'});
  await roads.uncheck();
  await expect(roads).not.toBeChecked();
  await roads.check();
  await layers.click();
  const inline=page.getByRole('button',{name:'About',exact:true});
  if(await inline.isVisible()) await inline.click();
  else await page.getByRole('button',{name:'About & licence'}).click();
  const about=page.locator('.atlas-modal');
  await expect(about).toContainText(/20 paths.*45 places and 48 connections/i);
  await expect(about).toContainText(/live GPS is not enabled/i);
  await expect(about).toContainText(/QR codes are planned, not yet installed/i);
  await expect(about).toContainText(/ODbL|Open Database License/i);
  await expect(page.getByRole('button',{name:/Use my location/})).toHaveCount(0);
});

test('path 20 rendered to the new approach, manual guide, step-free limitation', async({page})=>{
  const panel=await library(page);
  const line=page.locator('path.route-trace-anim');
  const tail=[...geometry.courses['path-20-1'],{x:327.1,y:555.1}].map(p=>'L '+p.x+' '+p.y).join(' ');
  await expect.poll(async()=> (await line.getAttribute('d'))?.endsWith(tail)).toBe(true);
  await expect(panel).toContainText(/distance not measured/i);
  await expect(panel).not.toContainText(/\d+\s*(?:m|min|minutes|metres)\b/i);
  await expect(panel.locator('.atlas-step-row').last()).toContainText('Arrive beside New Library');
  const steps=await panel.locator('.atlas-step-row').count();
  expect(steps).toBeGreaterThan(2);
  await page.screenshot({path:test.info().outputPath('library.png')});
  await panel.getByRole('button',{name:'Step-Free',exact:true}).click();
  await expect(panel.getByRole('alert')).toContainText(/step-free access not checked/i);
  await expect(line).toHaveCount(0);
  await panel.getByRole('button',{name:'Step-Free on',exact:true}).click();
  await panel.getByRole('button',{name:'Start',exact:true}).click();
  const guide=page.getByRole('region',{name:'Active step guide'});
  for(let n=1;n<=steps;n++){
    await expect(guide).toContainText('Step '+n+' of '+steps);
    if(n<steps) await guide.getByRole('button',{name:'Next',exact:true}).click();
  }
  await expect(guide).toContainText('Arrived beside New Library');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:test.info().outputPath('guide.png')});
});
