import { openChecker } from '../fixtures/home';
import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('checks a valid project file', async ({ page }) => {
  await page.goto('/#/explore');
  await openChecker(page);
  await page.getByLabel('Project file', { exact: true }).setInputFiles('tests/fixtures/minimal-project.json');
  await expect(page.getByRole('status')).toContainText('Smoke test venue: valid. 4 nodes, 3 connections.');
});

test('refuses a file that is not a project', async ({ page }) => {
  await page.goto('/#/explore');
  await openChecker(page);
  await page.getByLabel('Project file', { exact: true }).setInputFiles('package.json');
  await expect(page.getByRole('status')).toContainText('This file cannot be opened.');
});

test('routes to Studio and loads the scanned checkpoint in Go', async ({ page }) => {
  await page.goto('/');
  await page.locator('a[href="#/host"]').click();
  await page.locator('a[href="#/studio"]').first().click();
  await expect(page.locator('.studio-shell')).toBeVisible();
  await page.goto('/#/go/kinetica-2027/at/cp-registration');
  await expect(page.locator('#go-cp')).toHaveValue('cp-registration');
});

test('does not scroll sideways', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
