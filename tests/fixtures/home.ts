import type { Page } from '@playwright/test';

export async function openChecker(page: Page) {
  await page.getByRole('button', { name: 'Map layers and tools' }).click();
  await page.getByRole('button', { name: /Check a project file/i }).click();
}
