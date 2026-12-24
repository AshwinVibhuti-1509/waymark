import { test, expect, type Page } from '@playwright/test';

/** Regressions from Codex's acceptance of 5255fea. */
const panel = (page: Page) => page.getByRole('region', { name: 'Selected campus destination' });

async function clickMiddle(page: Page, index: number) {
  const box = await page.locator('[data-testid=atlas-ground] polygon').nth(index).boundingBox();
  if (!box) throw new Error('The ground is not drawn');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Nothing floating above the map may be what is really clicked.
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('svg.atlas-svg') !== null, point)).toBe(true);
  await page.mouse.click(point.x, point.y);
}

test('the parking strip beside the ground selects nothing', async ({ page }) => {
  await page.goto('/#/explore');
  const strip = page.locator('[data-testid=atlas-ground] polygon').nth(1);
  await expect(strip).toBeVisible();
  await expect(strip).toHaveAttribute('stroke-dasharray', /\d/);
  await clickMiddle(page, 1);
  await expect(panel(page)).toHaveCount(0);
  await clickMiddle(page, 0);
  await expect(panel(page).getByRole('heading')).toHaveText('Football & Cricket Ground');
});

for (const typed of ['Mingos Cafe', 'Mingos Café']) {
  test(`searching for ${typed} finds the same place`, async ({ page }) => {
    await page.goto('/#/explore');
    await page.getByLabel('Search RVCE buildings and landmarks').fill(typed);
    const results = page.getByRole('listbox').getByRole('button');
    await expect(results).toHaveCount(1);
    await results.first().click();
    await expect(panel(page).getByRole('heading')).toHaveText('Mingos Café');
  });
}
