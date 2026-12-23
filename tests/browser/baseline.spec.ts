import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('checks a valid project file', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Project file').setInputFiles('tests/fixtures/minimal-project.json');
  await expect(page.getByRole('status')).toContainText('Smoke test venue: valid. 4 nodes, 3 connections.');
});

test('refuses a file that is not a project', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Project file').setInputFiles('package.json');
  await expect(page.getByRole('status')).toContainText('This file cannot be opened.');
});

test('routes to both modes and says they are not implemented', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Studio' }).click();
  await expect(page.getByText('WAYMARK Studio is not implemented yet.')).toBeVisible();
  await page.goto('/#/go/smoke-test/at/cp-gate');
  await expect(page.getByText('event smoke-test, checkpoint cp-gate')).toBeVisible();
});

test('does not scroll sideways', async ({ page }) => {
  await page.goto('/');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
