import { expect, test } from '@playwright/test';

test('l’appli s’ouvre sous /kcalculator/', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('KCalculator');
  await expect(page.getByRole('heading', { name: 'KCalculator' })).toBeVisible();
});
