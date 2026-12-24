import { test, expect, type Page } from '@playwright/test';
import points from '../../examples/campus/rvce-confirmed/points.json' with { type: 'json' };

/** The plain screens of version 1.2: roles, tasks, host, toolkit, the visitor's own position. */
const facts = (page: Page) => page.getByTestId('host-facts');

async function createEvent(page: Page, name: string) {
  await page.goto('/#/host');
  await page.getByRole('button', { name: /^Create event/ }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}
async function addTask(page: Page, name: string, place: string) {
  await page.goto('/#/host/activities');
  await page.getByRole('button', { name: 'Add task for any time' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('What should people do?').fill('Have a look.');
  await page.getByLabel('Place').selectOption({ label: place });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(name);
}

test('the start page offers two roles, and each leads to the other', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('RV College of Engineering');
  const roles = page.getByRole('navigation', { name: 'Choose how to continue' });
  await expect(roles.getByRole('link')).toHaveCount(2);
  await roles.getByRole('link', { name: /Participant/ }).click();
  await expect(page).toHaveURL(/#\/explore$/);
  await page.getByRole('link', { name: 'Host', exact: true }).click();
  await expect(page).toHaveURL(/#\/host$/);
  await page.getByRole('link', { name: 'Participant', exact: true }).click();
  await expect(page).toHaveURL(/#\/explore$/);
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page).toHaveURL(/#\/tasks$/);
  await page.goto('/');
  await expect(roles.getByRole('link', { name: /Participant/ })).toContainText('Last used');
});

test('example tasks are marked as made up, lead to their place and are ticked in this browser', async ({ page }) => {
  await page.goto('/#/tasks');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Campus welcome day');
  await expect(page.getByRole('note')).toContainText(/Made-up example.*No such day is planned/);
  await expect(page.getByRole('status')).toHaveText('0 of 4 completed');
  await page.getByRole('button', { name: /Visit the Physics Department/ }).click();
  await page.getByRole('button', { name: 'Directions' }).click();
  await expect(page).toHaveURL(/#\/explore\/chemical-engineering$/);
  await expect(page.getByRole('region', { name: 'Selected campus destination' })).toContainText('Physics Department: second floor');
  await page.goto('/#/tasks');
  await page.getByLabel('Event').selectOption({ label: 'KINETICA 2027' });
  await expect(page.getByRole('note')).toContainText(/Made-up example.*does not take place at RVCE/);
  await expect(page.getByRole('status')).toHaveText('0 of 6 completed');
  const item = page.getByRole('listitem').filter({ hasText: 'Workshop: Edge AI Prototyping' });
  await item.getByRole('button').first().click();
  await item.getByRole('button', { name: 'Directions' }).click();
  await expect(page).toHaveURL(/#\/go\/kinetica-2027\/at\/cp-registration$/);
  await expect(page.locator('.go-shell')).toContainText('Workshop Alpha');
  await page.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(item).toContainText('In progress');
  await item.getByRole('button').first().click();
  await item.getByRole('button', { name: 'Mark as completed' }).click();
  await page.reload();
  await expect(item).toContainText('Completed');
  await expect(page.getByRole('status')).toHaveText('1 of 6 completed');
  await expect(page.locator('body')).toContainText('The host does not receive them');
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByRole('status')).toHaveText('0 of 6 completed');
});

test('a poster scanned after a task opens as printed', async ({ page }) => {
  await page.goto('/#/tasks');
  await page.getByLabel('Event').selectOption({ label: 'KINETICA 2027' });
  const item = page.getByRole('listitem').filter({ hasText: 'Workshop: Edge AI Prototyping' });
  await item.getByRole('button').first().click();
  await item.getByRole('button', { name: 'Directions' }).click();
  await expect(page.locator('#go-cp')).toHaveValue('cp-registration');
  await page.goto('/#/explore');
  await page.goto('/#/go/kinetica-2027/at/cp-plaza-hub');
  await expect(page.locator('#go-cp')).toHaveValue('cp-plaza-hub');
  await expect(page.locator('.go-body')).toContainText(/Recommended shortest route.*Hack Arena/is);
});

test('a host plans an event; it is checked, stored, changed and removed', async ({ page }) => {
  await page.goto('/#/host');
  await page.getByRole('button', { name: /^Create event/ }).click();
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByRole('alert')).toContainText('Give the event a name.');
  await createEvent(page, 'Open day');
  await page.getByRole('button', { name: 'Add activity' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/Give it a name.*Choose a place/s);
  await expect(page.getByLabel('Place').locator('option')).toHaveCount(24);
  await expect(page.getByLabel('Place')).not.toContainText(/MCA|Kriya|Thoda|Hostel/);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await addTask(page, 'See the library', 'New Library');

  await page.reload();
  await page.goto('/#/host');
  await expect(facts(page)).toContainText(/1 task for any time.*0 of 1 completed in this browser/s);
  await page.goto('/#/tasks');
  await page.getByRole('button', { name: /See the library/ }).click();
  await page.getByRole('button', { name: 'Directions' }).click();
  await expect(page).toHaveURL(/#\/explore\/new-library$/);
  await expect(page.getByRole('region', { name: 'Selected campus destination' })).toContainText(/New Library.*Distance not measured/s);
  await expect(page.locator('path.route-trace-anim')).toHaveCount(1);

  await page.goto('/#/tasks');
  await page.getByRole('button', { name: /See the library/ }).click();
  await page.getByRole('button', { name: 'Mark as completed' }).click();
  await page.goto('/#/host/progress');
  await expect(page.getByRole('note')).toContainText(/Only this browser is counted/);
  await expect(page.getByRole('status')).toHaveText('1 of 1 completed');

  await page.goto('/#/host/activities');
  await page.getByRole('button', { name: 'Change See the library' }).click();
  await page.getByLabel('Name').fill('Visit the library');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Remove Visit the library' }).click();
  await page.getByRole('button', { name: 'Keep' }).click();
  await expect(page.locator('.hs-list')).toContainText('Visit the library');
  await page.getByRole('button', { name: 'Remove Visit the library' }).click();
  await page.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(page.getByText('No activities yet')).toBeVisible();
  await page.getByRole('button', { name: 'Delete event' }).click();
  await page.getByRole('button', { name: 'Yes, delete this event' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Campus welcome day');
});

test('an event travels as a file, and other files are refused', async ({ page }) => {
  await createEvent(page, 'Sports day');
  await addTask(page, 'Register', 'PE & Sports Dept');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as file' }).click()]);
  const file = await download.path();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/#/host');
  await page.goto('/#/host/activities');
  await page.reload();
  const input = page.getByLabel('Event file');
  await input.setInputFiles('package.json');
  await expect(page.getByRole('status')).toHaveText('This file is not a WAYMARK event.');
  await input.setInputFiles('src/demo/waymark-demo-project.json');
  await expect(page.getByRole('status')).toContainText('not on the RVCE campus');
  await input.setInputFiles({ name: 'event.json', mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(file) });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sports day');
  await expect(page.locator('.hs-list')).toContainText('Register');
});

test('says so when the browser does not store anything', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.goto('/#/host');
  await page.getByRole('button', { name: /^Create event/ }).click();
  await page.getByLabel('Name').fill('Lost');
  await page.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByRole('alert')).toContainText('no space left');
  await page.goto('/#/tasks');
  await page.getByRole('button', { name: /Welcome talk/ }).click();
  await page.getByRole('button', { name: 'Mark as completed' }).click();
  await expect(page.locator('body')).toContainText('your ticks are lost when you close the page');
});

test('the toolkit computes signs, journeys and changes, and leaves nothing behind', async ({ page }) => {
  await page.goto('/#/host/toolkit');
  await expect(page.getByRole('note')).toContainText('Made-up venue');
  await expect(page.getByText('44 signs')).toHaveCount(0);
  await page.getByRole('button', { name: 'Generate signs' }).click();
  await expect(page.getByText('44 signs')).toBeVisible();
  await page.getByRole('button', { name: 'Check visitor journeys' }).click();
  await expect(page.getByTestId('kit-journeys')).toContainText('114 of 120 journeys');
  await expect(page.locator('.kit-gap')).toContainText(/Quiet Loft without steps.*6 journeys/);
  await page.getByRole('button', { name: 'Close it' }).click();
  await expect(page.getByTestId('kit-changes')).toContainText(/11 to reprint.*6 to take down.*27 to keep/s);
  await expect(page.locator('.kit-changes')).toContainText('83.2 m becomes 95 m');
  await page.getByRole('button', { name: 'Print only the changes' }).click();
  await expect(page.getByTestId('print-face')).toHaveCount(17);
  await page.getByRole('button', { name: 'Close print preview' }).click();
  // Another corridor gives another result, so nothing is a fixed text.
  await page.getByLabel('Which one?').selectOption({ label: 'Level 1 Steel Skybridge' });
  await page.getByRole('button', { name: 'Close it' }).click();
  await expect(page.getByTestId('kit-changes')).toContainText(/11 to reprint.*5 to take down.*28 to keep/s);
  await page.getByRole('button', { name: 'Open it again' }).click();
  await expect(page.getByTestId('kit-changes')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.getByRole('link', { name: 'Open the advanced tools' }).click();
  await expect(page.locator('.studio-shell')).toBeVisible();
  await page.getByRole('link', { name: 'Host', exact: true }).click();
  await expect(page.getByText('What do you want to do?')).toBeVisible();
});

test.describe('own position', () => {
  const [latitude, longitude] = points['central-crossing'] as [number, number];
  const marker = (page: Page) => page.getByTestId('atlas-here');
  const button = (page: Page) => page.getByRole('button', { name: /my position/ });

  test('is asked for only on request, moves with the readings, and is neither sent nor stored', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude, longitude, accuracy: 12 });
    await page.addInitScript(() => {
      const watch = navigator.geolocation.watchPosition.bind(navigator.geolocation);
      const clear = navigator.geolocation.clearWatch.bind(navigator.geolocation);
      const log = { started: 0, cleared: 0 };
      Object.assign(window, { geoLog: log });
      navigator.geolocation.watchPosition = (...args) => { log.started++; return watch(...args); };
      navigator.geolocation.clearWatch = (id) => { log.cleared++; clear(id); };
    });
    const log = () => page.evaluate(() => (window as unknown as { geoLog: { started: number; cleared: number } }).geoLog);
    await page.goto('/#/explore');
    await expect(button(page)).toBeVisible();
    expect(await log()).toEqual({ started: 0, cleared: 0 });
    await expect(marker(page)).toHaveCount(0);
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    await button(page).click();
    const note = page.locator('.atlas-here-note');
    await expect(note).toContainText('about here, give or take 12 m');
    await expect(note).toContainText('Not precise enough to guide you');
    await expect(marker(page)).toBeVisible();
    const before = await marker(page).getAttribute('style');
    await context.setGeolocation({ latitude: latitude + 0.0004, longitude, accuracy: 20 });
    await expect(note).toContainText('give or take 20 m');
    expect(await marker(page).getAttribute('style')).not.toBe(before);

    // Moving the map stops following; one tap brings it back.
    await expect(page.getByRole('button', { name: 'Follow me' })).toHaveCount(0);
    await page.locator('svg.atlas-svg').evaluate((svg) => {
      const box = svg.getBoundingClientRect();
      const paper = svg.querySelector('[data-atlas-bg]')!;
      const at = { bubbles: true, pointerId: 1, clientX: box.x + 200, clientY: box.y + 300 };
      (svg as SVGSVGElement).setPointerCapture = () => {};
      paper.dispatchEvent(new PointerEvent('pointerdown', at));
      paper.dispatchEvent(new PointerEvent('pointerup', at));
    });
    await page.getByRole('button', { name: 'Follow me' }).click();
    await expect(page.getByRole('button', { name: 'Follow me' })).toHaveCount(0);

    await context.setGeolocation({ latitude: 12.9716, longitude: 77.5946, accuracy: 10 });
    await expect(note).toContainText('outside the campus');
    await expect(marker(page)).toHaveCount(0);
    await context.setGeolocation({ latitude, longitude, accuracy: 400 });
    await expect(note).toContainText('only known to about 400 m');
    await context.setGeolocation({ latitude, longitude, accuracy: 8 });
    await expect(marker(page)).toBeVisible();
    // It never becomes the start of a route.
    await expect(page.locator('path.route-trace-anim')).toHaveCount(0);

    expect(requests).toEqual([]);
    const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]));
    expect(kept).not.toMatch(/12\.92|77\.49|77\.5/);
    await page.goto('/#/tasks');
    await expect.poll(async () => (await log()).cleared).toBe(1);
    await page.goto('/#/explore');
    await expect(marker(page)).toHaveCount(0);
    expect((await log()).started).toBe(1);
  });

  test('a refusal is explained once and the map stays usable', async ({ page, context }) => {
    await context.clearPermissions();
    await page.addInitScript(() => {
      navigator.geolocation.watchPosition = (_success, error) => {
        queueMicrotask(() => error?.({ code: 1, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }));
        return 7;
      };
    });
    await page.goto('/#/explore');
    await button(page).click();
    await expect(page.locator('.atlas-here-note')).toContainText('does not share your position');
    await expect(marker(page)).toHaveCount(0);
    await page.goto('/#/explore/new-library');
    await expect(page.locator('path.route-trace-anim')).toHaveCount(1);
  });
});

test('corrected names on the campus map', async ({ page }) => {
  await page.goto('/#/explore');
  const search = page.getByLabel('Search RVCE buildings and landmarks');
  for (const [typed, name] of [['MCA', 'MCA Dept'], ['Innovation', 'Innovation Hub'], ['Biotechnology Dept', 'Biotechnology Dept'], ['RVU', 'RVU Building']] as const) {
    await search.fill(typed);
    await page.getByRole('listbox').getByRole('button', { name }).click();
    const panel = page.getByRole('region', { name: 'Selected campus building' });
    await expect(panel.getByRole('heading')).toHaveText(name);
    await expect(panel).toContainText('No directions yet');
    await panel.getByRole('button', { name: 'Campus' }).click();
  }
  await expect(page.locator('svg.atlas-svg')).not.toContainText(/THODA|KRIYA/i);
});

test('asking for a step-free way gets a plain answer and a way back', async ({ page }) => {
  await page.goto('/#/explore/new-library');
  const panel = page.getByRole('region', { name: 'Selected campus destination' });
  await panel.getByRole('button', { name: 'Step-Free', exact: true }).click();
  await expect(panel.getByRole('alert')).toContainText('Nobody has confirmed a way without steps');
  await expect(panel.getByRole('alert')).not.toContainText(/;|crossing/);
  await expect(page.locator('path.route-trace-anim')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Show the usual way' }).click();
  await expect(page.locator('path.route-trace-anim')).toHaveCount(1);
  await expect(panel).toContainText('not step-free');
});

test('participants see no tools for developers', async ({ page }) => {
  await page.goto('/#/go/kinetica-2027/at/cp-registration');
  await expect(page.locator('#go-cp')).toHaveValue('cp-registration');
  await expect(page.locator('body')).not.toContainText(/viewport|320px|390px/i);
  await page.goto('/#/explore');
  await page.getByRole('button', { name: 'Map layers' }).click();
  await expect(page.getByRole('button', { name: /CSV|project file/i })).toHaveCount(0);
  await page.goto('/#/host/toolkit');
  await page.getByRole('link', { name: 'Check files or import a campus survey' }).click();
  await expect(page.getByRole('button', { name: /Import survey CSVs/ })).toBeVisible();
});

test('the position is given up when the page is hidden', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: points['central-crossing'][0]!, longitude: points['central-crossing'][1]!, accuracy: 10 });
  await page.goto('/#/explore');
  await page.getByRole('button', { name: 'Show my position' }).click();
  await expect(page.getByTestId('atlas-here')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('atlas-here')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show my position' })).toBeVisible();
});
