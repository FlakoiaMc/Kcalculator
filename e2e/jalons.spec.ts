import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { month, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

const card = (page: Page) => page.getByRole('button', { name: /^Jalons/ });
const toProgress = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();

test('Jalons : la carte de Progrès, puis la grille, atteints datés et à venir avec leur avancement', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: month });
  await toProgress(page);
  await expect(card(page)).toHaveAccessibleName(/^Jalons \d+ \/ 24 Prochain : .+, encore /);
  await card(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'jalons-carte');
  await card(page).click();
  const reached = page.getByRole('list', { name: 'Atteints' }).getByRole('listitem');
  await expect(reached.filter({ hasText: /^10 10\s*pesées 3 décembre$/ })).toBeVisible();
  const ahead = page.getByRole('list', { name: 'À venir' }).getByRole('listitem');
  await expect(ahead.filter({ hasText: /^52 52\s*pesées 13 sur 52$/ })).toBeVisible();
  await checkScreen(page, 'jalons-ecran');
  await page.getByRole('list', { name: 'À venir' }).evaluate((el) => el.scrollIntoView());
  await checkScreen(page, 'jalons-a-venir');
});

test('Jalons : rien d’atteint, la carte dit le premier et ce qu’il reste', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: async () => {} });
  await toProgress(page);
  await expect(card(page)).toHaveAccessibleName(/^Jalons 0 \/ 24 Prochain : 1\s*repas noté, encore 1\s*repas$/);
  await card(page).click();
  await expect(page.getByRole('list', { name: 'À venir' }).getByRole('listitem')).toHaveCount(24);
  await expect(page.getByRole('list', { name: 'Atteints' })).toHaveCount(0);
  await checkScreen(page, 'jalons-vide');
});
