import { test, expect, type Page, type Response } from '@playwright/test';
import demo from '../../src/demo/waymark-demo-project.json' with { type: 'json' };
import quartz from '../fixtures/quartz.json' with { type: 'json' };

const deep = '/#/go/kinetica-2027/at/cp-registration';
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });
const data = (page: Page) => page.getByRole('tab', { name: 'Data' }).click();
const input = (page: Page) => page.locator('.inspector input[type=file]');
const documentFile = (value: unknown) => ({
  name: 'hall.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(value)),
});
test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('Go paints and works even when font requests stall', async ({ page }) => {
  let release!: () => void;
  const stalled = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/^https?:\/\/fonts\.(googleapis|gstatic)\.com\//, async (route) => {
    await stalled;
    await route.abort();
  });
  try {
    await page.goto(deep, { waitUntil: 'commit' });
    await expect(page.locator('#go-cp')).toHaveValue('cp-registration', { timeout: 12000 });
    await expect(page.locator('.go-step-card').last()).toContainText('Hack Arena');
    // A DOM node can exist before first paint.
    await expect
      .poll(() => page.evaluate(() => performance.getEntriesByName('first-contentful-paint').length))
      .toBeGreaterThan(0);
    await page.screenshot({ path: test.info().outputPath('without-fonts.png'), timeout: 5000 });
  } finally {
    release();
  }
});
test('fresh navigation downloads no team records, including scripts and lazy chunks', async ({ page }) => {
  const received: Response[] = [];
  page.on('response', (r) => {
    if (['document', 'script', 'fetch', 'xhr'].includes(r.request().resourceType())) received.push(r);
  });
  await page.goto(deep, { waitUntil: 'networkidle' });
  await expect(page.locator('.go-step-card').last()).toContainText('Hack Arena');
  expect(received.some((r) => r.request().resourceType() === 'script')).toBe(true);
  expect(received.some((r) => r.url().endsWith('events/kinetica-2027.json'))).toBe(true);
  const markers = demo.teams.flatMap((t) => [t.id, ...t.members.flatMap((m) => [m.displayName, m.id])]);
  for (const r of received) {
    const body = await r.text();
    const hits = markers.filter((s) => body.includes(s));
    expect.soft(hits, 'unexpected roster markers in ' + new URL(r.url()).pathname).toEqual([]);
  }
});
for (const suffix of ['absent', '', 'bad!'])
  test('unconfirmed origin blocks guidance until selected ' + (suffix || 'missing'), async ({ page }) => {
    await page.goto('/#/go/kinetica-2027/at/' + suffix);
    const select = page.locator('#go-cp');
    await expect(select).toBeVisible();
    await expect.soft(page.getByRole('alert')).toContainText(/checkpoint/i);
    expect.soft(await select.inputValue()).toBe('');
    expect.soft(await page.locator('.go-step-card').count()).toBe(0);
    await expect
      .soft(page.locator('.go-route-summary'))
      .not.toContainText(/standard route|confirmed step-free route/i);
    await select.selectOption('cp-registration');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator('.go-step-card').last()).toContainText('Hack Arena');
  });
test.describe('Organizer corrections', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 920 });
    await page.goto('/#/studio');
    await expect(page.locator('#rt-cp')).toHaveValue('cp-registration');
  });
  test('newest non-demo project survives closing Studio', async ({ page }) => {
    await data(page);
    await button(page, 'Save in browser').click();
    await input(page).setInputFiles(documentFile(quartz));
    await expect(page.locator('.studio-metric strong').first()).toHaveText('7');
    await button(page, 'Save in browser').click();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('waymark:project:qa-hall')))
      .toContain('Quartz Hall');
    await page.reload();
    await expect(page.locator('.studio-metric strong').first()).toHaveText('7');
    await expect(page.locator('#rt-cp')).toHaveValue('cp-s');
    await expect(page.locator('#rt-dest')).toHaveValue('to-s');
  });
  test('organizer-authored plates never claim independent verification', async ({ page }) => {
    await data(page);
    await input(page).setInputFiles(
      documentFile({ ...quartz, event: { ...quartz.event, origin: { kind: 'organizer' } } }),
    );
    await expect(page.locator('.studio-metric strong').first()).toHaveText('7');
    await button(page, 'Print').click();
    await expect(page.locator('.print-sheet')).toHaveCount(5);
    for (const plate of await page.locator('.print-sheet').all())
      expect.soft(await plate.textContent()).not.toMatch(/verified plate/i);
  });
  test('printout includes six explicit removals alongside eleven reprints', async ({ page }) => {
    await button(page, 'Close Link').click();
    await button(page, 'Print').click();
    await button(page, 'Changed Only').click();
    const sheets = page.locator('.print-sheet');
    expect(await sheets.count()).toBe(17);
    await expect(sheets.filter({ hasText: /remove from wall/i })).toHaveCount(6);
    await expect(sheets.filter({ hasText: /reprint/i })).toHaveCount(11);
  });
  test('printed QR symbols have four clear modules per side and 30 mm minimum size', async ({ page }) => {
    await button(page, 'Print').click();
    for (const posters of [false, true]) {
      if (posters) await button(page, /QR Checkpoints/).click();
      const codes = page.locator('.print-sheet svg[aria-label^="QR code"]');
      await expect(codes).toHaveCount(6);
      await page.emulateMedia({ media: 'print' });
      const boxes = await codes.evaluateAll((els) =>
        els.map((svg) => {
          if (!(svg instanceof SVGSVGElement)) throw Error('Missing SVG');
          const ink = svg.querySelector('path')!.getBBox();
          const view = svg.viewBox.baseVal;
          const box = svg.getBoundingClientRect();
          return {
            mm: (Math.min(box.width, box.height) * 25.4) / 96,
            margin: Math.min(ink.x, ink.y, view.width - ink.x - ink.width, view.height - ink.y - ink.height),
          };
        }),
      );
      expect.soft(Math.min(...boxes.map((b) => b.margin))).toBeGreaterThanOrEqual(4);
      expect.soft(Math.min(...boxes.map((b) => b.mm))).toBeGreaterThanOrEqual(30);
      await page.emulateMedia({ media: 'screen' });
    }
  });
});
