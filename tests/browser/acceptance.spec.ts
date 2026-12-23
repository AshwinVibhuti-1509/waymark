import { test, expect, type Page } from '@playwright/test';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import raw from '../fixtures/quartz.json' with { type: 'json' };
import { largeDocument } from '../fixtures/large';

const file = (data: unknown) => ({
  name: 'quartz.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(data)),
});
const privateText = /Canary|Secret|amber|blue/i;
const go = '/#/go/qa-hall/at/cp-s';
const fixture = {
  format: 'waymark.event',
  schemaVersion: 1,
  event: raw.event,
  publishedAt: raw.event.startsAt,
  revision: 1,
};
const pass = {
  format: 'waymark.team-pass',
  schemaVersion: 1,
  pass: { eventId: raw.event.id, team: raw.teams[0] },
};
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.route('**/events/qa-hall.json', (route) => route.fulfill({ json: fixture }));
});
test('shell mode entry and keyboard focus', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.screenshot({ path: test.info().outputPath('shell.png') });
  const link = page.getByRole('link', { name: 'Studio' });
  await expect(link).toBeFocused();
  expect(
    await link.evaluate(
      (el) => getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none',
    ),
  ).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'WAYMARK Studio' })).toBeVisible();
  await page.goto('/');
  await page.getByRole('link', { name: 'Go', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'WAYMARK Go' })).toBeVisible();
});
test('shell entry targets at narrow widths', async ({ page }) => {
  await page.goto('/');
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 740 });
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const name of ['Studio', 'Go']) {
      const box = await page.getByRole('link', { name, exact: true }).boundingBox();
      console.log(width, name, box);
      expect
        .soft(Math.min(box?.width ?? 0, box?.height ?? 0), name + ' at ' + width)
        .toBeGreaterThanOrEqual(44);
    }
  }
});
test('shell file check malformed then valid', async ({ page }) => {
  await page.goto('/');
  const input = page.getByLabel('Project file');
  await input.setInputFiles({ ...file(raw), buffer: Buffer.from('{') });
  await expect(page.getByRole('status')).toContainText('cannot be opened');
  await input.setInputFiles(file(raw));
  await expect(page.getByRole('status')).toContainText('Quartz Hall: valid. 7 nodes, 6 connections');
  await expect(page.getByRole('status')).not.toContainText(privateText);
});
test('shell byte limit rejects before parsing', async ({ page }) => {
  await page.goto('/');
  const buffer = Buffer.from(largeDocument());
  expect(buffer.length).toBeGreaterThan(2000000);
  await page.getByLabel('Project file').setInputFiles({ ...file(raw), buffer });
  await expect(page.getByRole('status')).toContainText(/larger than|too large|size limit/i);
});
test('shell checkpoint opens Go', async ({ page }) => {
  await page.goto(go);
  await expect(page.getByText(/qa-hall.*cp-s/)).toBeVisible();
  await expect(page.locator('main')).not.toContainText(privateText);
});
async function studio(page: Page) {
  await page.goto('/#/studio');
  await page.getByLabel('Project file').setInputFiles(file(raw));
  await expect(page.getByText('Quartz Hall', { exact: true }).first()).toBeVisible();
}
async function attendee(page: Page) {
  await page.goto(go);
  await expect(page.getByText('Entry s', { exact: true }).first()).toBeVisible();
  await expect(page.locator('main')).toContainText(/fictional|demonstration/i);
  await expect(page.locator('main')).not.toContainText(privateText);
}
async function pixels(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    if (!(el instanceof HTMLCanvasElement || el instanceof HTMLImageElement))
      throw Error('Expected printed QR image');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 512, 512);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(el, 16, 16, 480, 480);
    return Array.from(ctx.getImageData(0, 0, 512, 512).data);
  });
}
async function decode(page: Page, selector: string) {
  return jsQR(Uint8ClampedArray.from(await pixels(page, selector)), 512, 512)?.data;
}
test('decoder control using synthetic QR only', async ({ page }) => {
  const data = 'https://example.org' + go;
  const url = await QRCode.toDataURL(data, { scale: 8 });
  await page.setContent('<img alt="control" src="' + url + '">');
  expect(await decode(page, 'img')).toBe(data);
});

// Provisional locators. Keep these assertions live when adapting the UI bindings.
test.describe('product', () => {
  test.use({ actionTimeout: 3500 });
  test('venue map selection and unknown accessibility', async ({ page }) => {
    const p = structuredClone(raw);
    p.event.venue.edges[2]!.stepFree = { status: 'unknown' };
    await page.goto('/#/studio');
    await page.getByLabel('Project file').setInputFiles(file(p));
    await expect(page.locator('main')).toContainText(/fictional|demonstration/i);
    await page.getByTestId('map-edge-east').click();
    await expect(page.getByTestId('connection-details')).toContainText(/unverified|unknown/i);
  });
  test('edit save reload failed import and export round trip', async ({ page }) => {
    await studio(page);
    await page.getByLabel('Event name').fill('Quartz amended');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await expect(page.getByLabel('Event name')).toHaveValue('Quartz amended');
    await page.getByLabel('Project file').setInputFiles(file({}));
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByLabel('Event name')).toHaveValue('Quartz amended');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export project' }).click(),
    ]);
    const path = await download.path();
    await page.getByLabel('Event name').fill('Temporary');
    await page.getByLabel('Project file').setInputFiles(path);
    await expect(page.getByLabel('Event name')).toHaveValue('Quartz amended');
  });
  test('corrupt saved record gives recoverable error', async ({ page }) => {
    await studio(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const key = await page.evaluate(() =>
      Object.keys(localStorage).find((k) => localStorage.getItem(k)?.includes('Quartz Hall')),
    );
    if (!key) throw Error('No persisted project found');
    await page.evaluate((k) => localStorage.setItem(k, '{'), key);
    await page.reload();
    await expect(page.getByRole('alert')).toContainText(/unreadable|corrupt|cannot|recover/i);
    await expect(page.getByLabel('Project file')).toBeAttached();
  });
  test('destination and route using keyboard', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await attendee(page);
    const select = page.getByLabel('Destination', { exact: true });
    await select.focus();
    await select.press('Home');
    const count = await select.locator('option').count();
    for (let i = 0; i < count && (await select.inputValue()) !== 'to-e'; i++) await select.press('ArrowDown');
    await select.press('Enter');
    await expect(select).toHaveValue('to-e');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /route/i })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('route-steps')).toContainText(/right.*Room e/is);
    expect(
      await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
    ).toBe(0);
  });
  test('compile signs and visualize missing direction', async ({ page }) => {
    const overrides = [{ kind: 'suppress-face', nodeId: 'j', approach: { kind: 'edge', edgeId: 'in' } }];
    await page.goto('/#/studio');
    await page.getByLabel('Project file').setInputFiles(file({ ...raw, plan: { ...raw.plan, overrides } }));
    await page.getByRole('button', { name: /compile/i }).click();
    await expect(page.getByTestId('map-sign-j:edge:north')).toBeVisible();
    await page.getByRole('button', { name: /lost visitor|test signs/i }).click();
    await expect(page.getByTestId('map-failure-j')).toBeVisible();
    await expect(page.getByTestId('failure-detail')).toContainText(/missing.*Node j|Node j.*missing/is);
  });
  test('corridor disruption redraws route and reports affected signs', async ({ page }) => {
    await studio(page);
    await page.getByRole('button', { name: /compile/i }).click();
    await page.getByTestId('map-edge-east').click();
    await page.getByRole('button', { name: /close connection|close corridor/i }).click();
    await expect(page.getByTestId('map-edge-east')).toHaveAttribute('data-status', 'closed');
    await expect(page.getByTestId('sign-changes')).toContainText('Room e');
    await expect(page.getByTestId('map-sign-j:edge:in')).toHaveAttribute('data-revision', 'modified');
  });
  test('print faces and decode checkpoint QR', async ({ page }) => {
    await studio(page);
    await page.getByRole('button', { name: /compile/i }).click();
    await page.getByRole('button', { name: /export signs/i }).click();
    await page.emulateMedia({ media: 'print' });
    const signs = page.getByTestId('print-face');
    await expect(signs).toHaveCount(5);
    await expect(page.locator('body')).not.toContainText(privateText);
    for (const id of ['cp-n', 'cp-s']) {
      const selector = '[data-checkpoint="' + id + '"]';
      expect(await decode(page, selector)).toBe(new URL('/#/go/qa-hall/at/' + id, page.url()).href);
    }
    for (const sign of await signs.all()) {
      await expect(sign).toBeVisible();
      expect(
        await sign.evaluate(
          (el) =>
            ['page', 'always'].includes(getComputedStyle(el).breakAfter) && el.scrollWidth <= el.clientWidth,
        ),
      ).toBe(true);
    }
  });
  test('one team pass displays workspace without another team', async ({ page }) => {
    await attendee(page);
    await page.getByLabel('Team pass').setInputFiles(file(pass));
    await expect(page.getByTestId('team')).toContainText('Canary amber');
    await expect(page.getByTestId('team')).toContainText('Room e');
    await expect(page.locator('body')).not.toContainText(/blue|live location|synced/i);
    expect(page.url()).not.toMatch(privateText);
  });
  test('unknown checkpoint error', async ({ page }) => {
    await page.goto('/#/go/qa-hall/at/absent');
    await expect(page.getByRole('alert')).toContainText(/checkpoint/i);
    await expect(page.getByTestId('route-steps')).toHaveCount(0);
  });
  for (const width of [320, 375, 390])
    test('Go navigation at ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await attendee(page);
      await page.getByLabel('Destination', { exact: true }).selectOption('to-e');
      await page.getByRole('button', { name: /route/i }).click();
      await expect(page.getByTestId('route-steps')).toContainText(/right/i);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const control of await page
        .locator('button:visible,a:visible,select:visible,input:visible')
        .all()) {
        const box = await control.boundingBox();
        expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
      }
    });
});
