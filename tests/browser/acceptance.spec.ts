import { openChecker } from '../fixtures/home';
import { test, expect, type Page } from '@playwright/test';
import { writeFileSync, readFileSync } from 'node:fs';
import demo from '../../src/demo/waymark-demo-project.json' with { type: 'json' };
import { parsePublishedEvent, parseProject } from '../../src/core';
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
test.use({ actionTimeout: 6000 });
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.route('**/events/qa-hall.json', (route) => route.fulfill({ json: fixture }));
});
test('shell mode entry and keyboard focus', async ({ page }) => {
  // The two roles, then the advanced tools behind the host pages, by keyboard alone.
  for (const [start, href, shell] of [
    ['/', '#/host', '.hs-actions'],
    ['/#/host', '#/studio', '.studio-shell'],
  ] as const) {
    await page.goto(start);
    const link = page.locator(`a[href="${href}"]`);
    await expect(link).toBeVisible();
    for (let i = 0; i < 120 && !(await page.locator(`a[href="${href}"]:focus`).count()); i++) await page.keyboard.press('Tab');
    await page.screenshot({ path: test.info().outputPath('shell.png') });
    await expect(link).toBeFocused();
    expect(
      await link.evaluate(
        (el) => getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none',
      ),
    ).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator(shell)).toBeVisible();
  }
  await page.goto('/#/go');
  await expect(page.locator('#go-cp')).toBeVisible();
});
test('shell entry targets at narrow widths', async ({ page }) => {
  for (const [start, hrefs] of [
    ['/', ['#/explore', '#/host']],
    ['/#/explore', ['#/explore', '#/tasks', '#/host']],
    ['/#/tasks', ['#/explore', '#/tasks', '#/host']],
    ['/#/host', ['#/host', '#/host/activities', '#/host/progress', '#/host/toolkit', '#/studio', '#/explore']],
  ] as const) {
    await page.goto(start);
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 740 });
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const href of hrefs) {
        const link = page.locator(`a[href="${href}"]`).first();
        await expect(link).toBeVisible();
        const box = await link.boundingBox();
        expect
          .soft(Math.min(box?.width ?? 0, box?.height ?? 0), href + ' at ' + width)
          .toBeGreaterThanOrEqual(44);
        expect.soft((box?.x ?? 0) + (box?.width ?? 0), href + ' at ' + width).toBeLessThanOrEqual(width);
      }
    }
  }
});
test('shell file check malformed then valid', async ({ page }) => {
  await page.goto('/#/explore');
  await openChecker(page);
  const input = page.getByLabel('Project file', { exact: true });
  await input.setInputFiles({ ...file(raw), buffer: Buffer.from('{') });
  await expect(page.getByRole('status')).toContainText('cannot be opened');
  await input.setInputFiles(file(raw));
  await expect(page.getByRole('status')).toContainText('Quartz Hall: valid. 7 nodes, 6 connections');
  await expect(page.getByRole('status')).not.toContainText(privateText);
});
test('shell byte limit rejects before parsing', async ({ page }) => {
  await page.goto('/#/explore');
  await openChecker(page);
  const buffer = Buffer.from(largeDocument());
  expect(buffer.length).toBeGreaterThan(2000000);
  await page.getByLabel('Project file', { exact: true }).setInputFiles({ ...file(raw), buffer });
  await expect(page.getByRole('status')).toContainText(/larger than|too large|size limit/i);
});
test('shell checkpoint opens Go', async ({ page }) => {
  await page.goto(go);
  await expect(page.locator('#go-cp')).toHaveValue('cp-s');
  await expect(page.locator('body')).not.toContainText(privateText);
});
async function pixels(page: Page, selector: string) {
  return page.locator(selector).evaluate(async (el) => {
    let source: Element = el;
    if (el instanceof SVGSVGElement) {
      const image = new Image();
      image.src =
        'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el));
      await image.decode();
      source = image;
    }
    if (!(source instanceof HTMLCanvasElement || source instanceof HTMLImageElement))
      throw Error('Expected printed QR image');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 512, 512);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 16, 16, 480, 480);
    // Transfer actual raster pixels compactly, without regenerating the QR from its label.
    const pixels = ctx.getImageData(0, 0, 512, 512).data;
    let binary = '';
    for (let offset = 0; offset < pixels.length; offset += 8192)
      binary += String.fromCharCode(...pixels.subarray(offset, offset + 8192));
    return btoa(binary);
  });
}
async function decode(page: Page, selector: string) {
  return jsQR(new Uint8ClampedArray(Buffer.from(await pixels(page, selector), 'base64')), 512, 512)?.data;
}
test('decoder control using synthetic QR only', async ({ page }) => {
  const data = 'https://example.org' + go;
  const url = await QRCode.toDataURL(data, { scale: 8 });
  await page.setContent('<img alt="control" src="' + url + '">');
  expect(await decode(page, 'img')).toBe(data);
});

const deep = '/#/go/kinetica-2027/at/cp-registration';
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (p: Page, name: string) => p.getByRole('tab', { name, exact: true }).click();
const metrics = (p: Page) => p.locator('.studio-metric strong');
const fileInput = (p: Page) => p.getByLabel('Project file', { exact: true });
async function studio(p: Page) {
  await p.goto('/#/studio');
  await expect(p.locator('.studio-demo-banner')).toContainText(/fictional/i);
  await expect(metrics(p)).toHaveText(['46', '56', '44', '—', '6', '0']);
}
async function targetCheck(p: Page) {
  const tooSmall = await p
    .locator('a:visible,button:visible,select:visible,input:not([type=file]):visible')
    .evaluateAll((els) =>
      els.flatMap((el) => {
        const { width, height } = el.getBoundingClientRect();
        return Math.min(width, height) < 44
          ? [[el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 25), width, height]]
          : [];
      }),
    );
  expect.soft(tooSmall).toEqual([]);
}
async function download(p: Page, label: RegExp) {
  const [d] = await Promise.all([p.waitForEvent('download'), button(p, label).click()]);
  return readFileSync(await d.path(), 'utf8');
}
async function choose(p: Page, name: string) {
  await tab(p, 'Explore');
  const search = p.getByLabel('Search destinations or activities');
  await search.fill(name);
  await p.locator('button.go-dest-item').filter({ hasText: name }).click();
  await expect(p.locator('.go-route-summary')).toContainText(name);
}

test('fresh public event, deep link and no roster in projection', async ({ page }) => {
  const response = page.waitForResponse((r) => r.url().endsWith('/events/kinetica-2027.json'));
  await page.goto(deep);
  await expect(page.locator('#go-cp')).toHaveValue('cp-registration');
  await expect(page.locator('[data-checkpoint="cp-registration"]')).toHaveAttribute(
    'data-revision',
    /^[1-9][0-9]*$/,
  );
  await expect(page.getByTestId('route-steps')).toContainText('Hack Arena');
  const res = await response;
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('json');
  const text = await res.text();
  expect(parsePublishedEvent(text)).toMatchObject({ ok: true, document: { event: demo.event }, issues: [] });
  for (const t of demo.teams)
    for (const s of [t.name, t.id, ...t.members.flatMap((m) => [m.id, m.displayName])])
      expect(text).not.toContain(s);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('waymark:project:'))),
  ).toEqual([]);
  await expect(page.locator('.go-step-card').last()).toContainText('Hack Arena');
  await expect(page.locator('body')).toContainText(/fictional/i);
});
test('invalid checkpoint requires origin confirmation', async ({ page }) => {
  await page.goto('/#/go/kinetica-2027/at/absent');
  await expect(page.getByRole('alert')).toContainText(/checkpoint.*does not exist/i);
  await expect(page.locator('.go-step-card')).toHaveCount(0);
});
test('destination by keyboard with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(deep);
  await tab(page, 'Explore');
  const search = page.getByLabel('Search destinations or activities');
  await search.focus();
  await page.keyboard.type('Hack Arena');
  for (let i = 0; i < 24 && !(await page.locator('button.go-dest-item:focus').count()); i++)
    await page.keyboard.press('Tab');
  await expect(page.locator('button.go-dest-item:focus')).toContainText('Hack Arena');
  await page.keyboard.press('Enter');
  await expect(page.locator('.go-step-card')).toHaveCount(6);
  await expect(page.locator('.go-step-card').nth(3)).toContainText(/right/i);
  expect(
    await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
  ).toBe(0);
});
for (const width of [320, 375, 390])
  test('Go route and targets ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(deep);
    await expect(page.locator('#go-cp')).toHaveValue('cp-registration');
    await tab(page, 'Explore');
    await targetCheck(page);
    await page.locator('.go-dest-item').filter({ hasText: 'Hack Arena' }).click();
    await expect(page.locator('.go-step-card').last()).toContainText('Hack Arena');
    await expect(page.locator('.go-step-card').nth(3)).toContainText(/right/i);
    await targetCheck(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: test.info().outputPath('route.png') });
  });
test('Quiet Loft explains exclusion without promising a confirmed route', async ({ page }) => {
  await page.goto(deep);
  await choose(page, 'Quiet Loft');
  await expect(page.locator('.go-step-card').last()).toContainText('Quiet Loft');
  await button(page, /Step-Free/).click();
  await expect(page.getByTestId('failure-detail')).toContainText('No confirmed step-free route');
  await expect(page.locator('.go-step-card')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('loft.png') });
  await expect(page.locator('.go-route-summary')).not.toContainText(/confirmed step-free route/i);
});
test('local fictional pass, replacement and truthful capabilities', async ({ page }) => {
  await page.goto(deep);
  await tab(page, 'Team');
  await button(page, /Demo: Solaris/).click();
  const card = page.getByTestId('team').locator('.go-team-card');
  await expect(card).toContainText('Team Pod Alpha');
  await expect(page.locator('body')).toContainText('Nadia Varma');
  await expect(page.locator('body')).not.toContainText(/Kestrel Labs|Devika Nair/);
  await expect(page.locator('body')).toContainText(/12:15/);
  await button(page, 'Remove').click();
  await button(page, /Demo: Kestrel/).click();
  await expect(card).toContainText('Team Pod Beta');
  await expect(page.locator('body')).not.toContainText(/Solaris Grid|Nadia Varma/);
  await tab(page, 'Notices');
  await expect(page.locator('body')).toContainText(/Server authorization:\s*No/i);
  expect(page.url()).not.toMatch(/Nadia|Solaris|Kestrel|Devika/i);
});
test('custom team pass from file limits display to held team', async ({ page }) => {
  await page.goto(go);
  await tab(page, 'Team');
  await expect(page.getByLabel('Team pass', { exact: true })).toBeAttached();
  const pending = page.waitForEvent('filechooser');
  await button(page, /Import team pass/).click();
  await (await pending).setFiles(file(pass));
  await expect(page.locator('body')).toContainText('Canary amber');
  await expect(page.locator('.go-team-card')).toContainText('Room e');
  await expect(page.locator('body')).not.toContainText(/blue/i);
  expect(page.url()).not.toMatch(privateText);
});

// The organizer is a desktop workspace. Run its entire workflow in both browser profiles at desk width.
test.describe('Studio', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 920 });
    await studio(page);
  });
  test('map, route, accessibility and compile', async ({ page }) => {
    await expect(page.locator('#rt-cp')).toHaveValue('cp-registration');
    await expect(page.locator('#rt-dest')).toHaveValue('dest-hack-arena');
    await expect(page.locator('.inspector')).toContainText('Covered Glass Link Corridor');
    await expect(page.locator('.inspector')).toContainText('83.2 m');
    await page.screenshot({ path: test.info().outputPath('studio.png') });
    const svg = page.locator('svg[aria-label^="Architectural map"]');
    const before = await svg.getAttribute('viewBox');
    await button(page, 'Zoom in').click();
    await expect(svg).not.toHaveAttribute('viewBox', before!);
    await button(page, 'Fit map to view').click();
    // Edge gives horizontal SVG paths zero box height. Click the visible stroke in viewport coordinates.
    const midpoint = await page
      .getByTestId('map-edge-e-link-corridor')
      .locator('path[stroke="transparent"]')
      .evaluate((el) => {
        if (!(el instanceof SVGPathElement)) throw Error('Missing corridor');
        const m = el.getScreenCTM();
        if (!m) throw Error('Map detached');
        const point = el.getPointAtLength(el.getTotalLength() / 2).matrixTransform(m);
        return { x: point.x, y: point.y };
      });
    await page.mouse.click(midpoint.x, midpoint.y);
    await page.locator('#edge-sf').selectOption('unknown');
    await expect(page.getByTestId('connection-details')).toContainText('Unverified step-free status');
    await page.getByTitle(/Undo/).click();
    await button(page, 'Compile').click();
    await expect(page.locator('.inspector')).toContainText('All Sign Faces (44)');
  });
  test('suppress, locate and restore missing North-East sign', async ({ page }) => {
    await button(page, 'Compile').click();
    await page
      .locator('.inspector')
      .getByRole('button', { name: 'North-East Link Junction', exact: true })
      .first()
      .click();
    await tab(page, 'Inspect');
    await button(page, 'Suppress Face').click();
    await expect(page.locator('.inspector')).toContainText('n-north-east-jct:edge:e-atrium-ne-jct');
    await expect(metrics(page)).toHaveText(['46', '56', '43', '—', '9', '0']);
    await expect(page.locator('svg circle.beacon-pulse').first()).toBeVisible();
    await tab(page, 'Test(9)');
    await page
      .locator('.inspector button')
      .filter({ hasText: /Hack Arena/ })
      .filter({ hasText: /cp-registration.*standard/ })
      .first()
      .click();
    await expect(page.getByTestId('map-failure-n-north-east-jct')).toBeVisible();
    await tab(page, 'Inspect');
    await button(page, 'Restore Sign Face').click();
    await expect(metrics(page)).toHaveText(['46', '56', '44', '—', '6', '0']);
  });
  test('close, compare physical revisions, reopen', async ({ page }) => {
    await button(page, 'Close Link').click();
    await expect(metrics(page)).toHaveText(['46', '56', '38', '17', '6', '1']);
    await expect(page.locator('.inspector')).toContainText('95 m');
    await expect(page.getByTestId('map-edge-e-link-corridor')).toHaveAttribute('data-status', 'closed');
    await expect(page.getByTestId('map-sign-n-reg-desk:checkpoint:cp-registration')).toHaveAttribute(
      'data-status',
      'modified',
    );
    await button(page, 'Diff').click();
    await expect(page.getByTestId('sign-changes').locator('.kpi-val')).toHaveText([
      '11',
      '0',
      '6',
      '27',
      '13',
    ]);
    await expect(page.locator('.diff-sheet-body')).toContainText('n-reg-desk:checkpoint:cp-registration');
    await button(page, 'Close diff overlay').click();
    await button(page, 'Reopen Link').click();
    await expect(metrics(page)).toHaveText(['46', '56', '44', '0', '6', '0']);
  });
  test('save edit, reload, rejected import, project round trip and public export', async ({ page }) => {
    await button(page, 'Close Link').click();
    await tab(page, 'Data');
    await button(page, 'Save in browser').click();
    await page.reload();
    await expect(metrics(page).last()).toHaveText('1');
    await tab(page, 'Data');
    await fileInput(page).setInputFiles(file({}));
    await expect(page.locator('.inspector')).toContainText('Import rejected');
    await expect(metrics(page).last()).toHaveText('1');
    const exported = await download(page, /Export Project JSON/);
    const parsed = parseProject(exported);
    expect(parsed.ok).toBe(true);
    const publicText = await download(page, /Export Public Event JSON/);
    const pub = parsePublishedEvent(publicText);
    if (!parsed.ok || !pub.ok) throw Error('Unreadable export');
    expect(pub.document.event).toEqual(parsed.document.event);
    for (const t of demo.teams)
      for (const token of [t.name, t.id, ...t.members.map((m) => m.displayName)])
        expect(publicText).not.toContain(token);
    await button(page, 'Reopen Link').click();
    await fileInput(page).setInputFiles({ ...file(raw), buffer: Buffer.from(exported) });
    await expect(metrics(page).last()).toHaveText('1');
    await fileInput(page).setInputFiles(file(raw));
    await expect(metrics(page).first()).toHaveText('7');
    await expect(page.locator('.inspector')).toContainText('Quartz Hall');
  });
  test('damaged local record reports fallback and can be saved again', async ({ page }) => {
    await tab(page, 'Data');
    await button(page, 'Save in browser').click();
    const key = 'waymark:project:kinetica-2027';
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toContain('KINETICA');
    await page.evaluate((k) => {
      const saved = localStorage.getItem(k)!;
      const newline = saved.indexOf('\n');
      if (newline < 1) throw Error('Project summary missing');
      localStorage.setItem(k, saved.slice(0, newline + 1) + '{');
    }, key);
    await page.reload();
    await expect(page.getByRole('alert')).toContainText(/corrupted/i);
    await tab(page, 'Data');
    await button(page, 'Save in browser').click();
    await page.reload();
    await expect(page.locator('.studio-status-strip')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
  test('full batch unique IDs, no team data and every QR decodes', async ({ page }) => {
    test.setTimeout(90000);
    await button(page, 'Print').click();
    const sheets = page.getByTestId('print-face');
    await expect(sheets).toHaveCount(44);
    const text = await sheets.allTextContents();
    const ids = text.map((t) => t.match(/ID: ([a-z0-9:-]+)/)?.[1]);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(44);
    for (const team of demo.teams)
      for (const token of [team.name, team.id, ...team.members.map((m) => m.displayName)])
        expect(text.join(' ')).not.toContain(token);
    for (const posters of [false, true]) {
      if (posters) await button(page, /QR Checkpoints/).click();
      await expect(page.locator('.print-sheet svg[aria-label^="QR code"]')).toHaveCount(6);
      for (const cp of demo.event.checkpoints) {
        const selector = '.print-sheet svg[aria-label="QR code for ' + (posters ? cp.name : cp.id) + '"]';
        expect(await decode(page, selector)).toBe(
          new URL('/#/go/kinetica-2027/at/' + cp.id, page.url()).href,
        );
      }
    }
  });
  for (const [mode, count] of [
    ['full', 44],
    ['delta', 17],
    ['posters', 6],
  ] as const)
    test('A4 PDF ' + mode, async ({ page }) => {
      if (mode === 'delta') await button(page, 'Close Link').click();
      await button(page, 'Print').click();
      if (mode === 'delta') await button(page, 'Changed Only').click();
      if (mode === 'posters') await button(page, /QR Checkpoints/).click();
      const sheets = page.getByTestId('print-face');
      await expect(sheets).toHaveCount(count);
      await page.emulateMedia({ media: 'print' });
      await expect(sheets.first()).toBeVisible();
      const manifest = await sheets.evaluateAll((els) =>
        els.map((el) => ({
          id: el.getAttribute('data-face-id'),
          status: el.getAttribute('data-status'),
          labels: Array.from(el.querySelectorAll('.print-dest-name'), (e) => e.textContent),
        })),
      );
      expect(new Set(manifest.map((m) => m.id)).size).toBe(count);
      expect(manifest.every((m) => m.id)).toBe(true);
      if (mode === 'delta') {
        expect(manifest.filter((m) => m.status === 'active')).toHaveLength(11);
        expect(manifest.filter((m) => m.status === 'obsolete')).toHaveLength(6);
        for (const removal of await sheets.filter({ hasText: /remove from wall/i }).all()) {
          await expect(removal).toContainText(/take it down/i);
          await expect(removal.locator('[aria-label^="QR code"]')).toHaveCount(0);
        }
      }
      writeFileSync(
        test.info().outputPath(mode + '.json'),
        JSON.stringify({ origin: new URL(page.url()).origin, manifest }),
      );
      const pdf = await page.pdf({
        path: test.info().outputPath(mode + '.pdf'),
        format: 'A4',
        printBackground: true,
      });
      // Edge emits a separate /Page dictionary per physical page, plus a /Pages tree.
      const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
      console.log(mode, count, 'DOM sheets', pages, 'PDF pages');
      expect(pages).toBe(count);
      const overflow = await sheets.evaluateAll(
        (els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length,
      );
      expect(overflow).toBe(0);
    });
});
