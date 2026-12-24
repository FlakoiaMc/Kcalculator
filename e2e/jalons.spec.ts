import { expect, test, type Page } from '@playwright/test';
import { addFood, openApp } from './app.ts';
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

test('Jalons : le jour où un jalon est atteint, l’accueil le dit, sans rien à fermer ; il mène aux jalons', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T12:30`, seed: async () => {} });
  const reached = page.getByRole('button', { name: /Jalon atteint/ });
  await expect(page.getByText('Rien noté.', { exact: true })).toBeVisible();
  await expect(reached).toHaveCount(0);
  await addFood(page, 'oeuf', 'Oeuf cru');
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(reached).toHaveAccessibleName(/^1\s*repas noté Jalon atteint aujourd'hui$/);
  await checkScreen(page, 'jalons-atteint');
  await page.getByRole('button', { name: /^mercredi 23 décembre/ }).click();
  await expect(reached).toHaveCount(0);
  await page.getByRole('button', { name: /^jeudi 24 décembre/ }).click();
  await reached.click();
  await expect(page.getByRole('heading', { name: 'Jalons' })).toBeVisible();
});
