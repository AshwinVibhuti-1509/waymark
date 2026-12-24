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
  page.on('request', (request) => {
    if (request.url().includes('/events/')) events.push(request.url());
  });
  await page.goto('/');
  await page.locator('a[href="#/explore"]').click();
  await expect(page.locator('main')).toContainText(/directory-only.*routes unverified/i);
  const cards = page.locator('.landmark-card');
  await expect(cards).toHaveCount(14);
  const details = page.getByRole('region', { name: 'Selected landmark details' });
  for (const card of await cards.all()) {
    const name = await card.locator('h3').innerText();
    const action = card.getByRole('button', { name: 'Details' });
    // Keep the actual hit point below the sticky search and mode navigation.
    await action.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await action.click({ timeout: 5000 });
    await expect(details).toContainText(name);
    await expect(details).toContainText(/unavailable.*survey required/i);
    await expect(
      page.locator('[data-testid="route-steps"],.go-step-card, a[href*="/at/"]:not([href*="kinetica-2027"])'),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: /navigate|directions|start route/i })).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const search = page.getByRole('searchbox');
  await search.fill('Pattanagere');
  await expect(cards.first()).toContainText('Pattanagere');
  await expect(page.locator('main')).toContainText('Confirmed step-free edges: 0');
  await expect(page.locator('main')).toContainText(/separate fictional/i);
  expect(events).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('directory.png') });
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
