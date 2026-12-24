import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { parseProject, parsePublishedEvent } from '../../src/core';

test('RVCE directory isolates every unverified connection from event navigation', async ({ page }) => {
  const raw = readFileSync('src/attendee/rvce/rvce-campus-dataset.json', 'utf8');
  const campus: unknown = JSON.parse(raw);
  expect(campus).toMatchObject({
    waymarkContractCompat: { routingReady: false },
    verifiedPublicConnections: [],
    accessibilityMetadata: { confirmedStepFreeEdgeCount: 0 },
  });
  if (
    !campus ||
    typeof campus !== 'object' ||
    !('unverifiedCandidateConnections' in campus) ||
    !Array.isArray(campus.unverifiedCandidateConnections)
  )
    throw Error('Missing campus candidates');
  expect(campus.unverifiedCandidateConnections).toHaveLength(10);
  for (const candidate of campus.unverifiedCandidateConnections) {
    expect(candidate).toMatchObject({
      navigable: false,
      verificationStatus: 'unverified',
      distance: null,
      duration: null,
      stepFree: { status: 'unknown' },
    });
  }
  expect(parseProject(raw).ok).toBe(false);
  expect(parsePublishedEvent(raw).ok).toBe(false);
  const events: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/events/')) events.push(request.url());
  });
  await page.goto('/');
  await page.getByRole('navigation',{name:'Choose how to continue'}).locator('a[href="#/explore"]').click();
  // The archived directory is not a routing source. Walk every current public selection.
  await page.getByRole('button',{name:'All 23 places'}).click();
  const names = await page.locator('.atlas-list-name').allTextContents();
  expect(new Set(names).size).toBe(23);
  expect(names.join('|')).not.toMatch(/hostel|bank|security cabin|central library|rv university/i);
  const details = page.getByRole('region',{name:'Selected campus destination'});
  for (const name of names) {
    await page.locator('.atlas-list-row').filter({has:page.getByText(name,{exact:true})}).first().click();
    await expect(details.getByRole('heading')).toHaveText(name);
    await expect(page.locator('#atlas-origin option')).toHaveCount(23);
    await expect(page.locator('[data-testid="route-steps"],.go-step-card,.route-trace-anim')).toHaveCount(0);
    await expect(page.getByRole('button',{name:/use my location/i})).toHaveCount(0);
    await details.getByRole('button',{name:'Campus',exact:true}).click();
  }
  const search = page.getByLabel('Search RVCE buildings and landmarks');
  for (const term of ['Pattanagere','Kotak','Central Library','RV University','Hostel','Green House','Kriyakalpa','Kriya kalpa','Thoda']) {
    await search.fill(term);
    await expect(page.getByRole('listbox')).toContainText('No matches');
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(events).toEqual([]);
});

test('manual steps progress only by user action and reset on invalid scan', async ({ page }) => {
  await page.goto('/#/go/kinetica-2027/at/cp-registration');
  await page.getByRole('button', { name: 'Start Navigation' }).click();
  const manual = page.getByRole('region', { name: 'Active manual navigation' });
  await expect(manual).toContainText(/no live GPS/i);
  const next = manual.getByRole('button', { name: /Next Step/ });
  const previous = manual.getByRole('button', { name: /Previous/ });
  await expect(previous).toBeDisabled();
  for (let step = 1; step <= 6; step++) {
    await expect(manual).toContainText(step + ' / 6');
    if (step < 6) await next.click();
  }
  await expect(next).toBeDisabled();
  await expect(manual).toContainText('Arrived at destination');
  await previous.click();
  await expect(manual).toContainText('5 / 6');
  await page.goto('/#/go/kinetica-2027/at/no-such-checkpoint');
  await expect(page.getByTestId('failure-detail')).toContainText(/checkpoint/i);
  await expect(manual).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start Navigation' })).toHaveCount(0);
  await expect(page.locator('#go-cp')).toHaveValue('');
});
