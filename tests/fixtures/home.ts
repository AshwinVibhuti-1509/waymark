import type { Page } from '@playwright/test';

export async function openChecker(page: Page) {
  await page.goto('/#/explore/tools');
  await page.getByRole('button', { name: /Check a project file/i }).click();
}
