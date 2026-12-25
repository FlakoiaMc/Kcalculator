import { expect, test, type Page } from '@playwright/test';
import { addFood, createEntry } from '../src/db/journal.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Réglages, « Stockage » : ce que pèsent les images déjà vues, et de quoi les vider (D15). La promesse du navigateur est dans reglages.spec.ts (D9). */
const DAY = '2026-12-25';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();

/** L'accueil, avec une pomme. */
async function openStorage(page: Page) {
  await page.addInitScript(() => Object.defineProperty(StorageManager.prototype, 'persisted', { value: () => Promise.resolve(true) }));
  await openApp(page, {
    now: `${DAY}T13:00`,
    seed: async (db) => {
      const { id } = (await db.get<{ id: number }>("SELECT id FROM food WHERE source_code = '13039'"))!; // pomme
      await addFood(db, await createEntry(db, { day: DAY, time: '12:30' }), id, { quantity: 150, unit_label: 'g', unit_amount: 1 });
    },
  });
  await expect(button(page, /^Pomme/)).toBeVisible();
}

test('D15 Réglages, « Stockage » : ce que pèsent les images vues ; « Vider les images » n’efface qu’elles', async ({ page }) => {
  await page.route('https://www.themealdb.com/images/ingredients/*', (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, path: 'public/icons/icon-192.png' }),
  );
  await openStorage(page);
  const picture = button(page, /^Pomme/).locator('span').first();
  await expect(picture.locator('img')).toBeVisible();
  await tab(page, 'Réglages');
  await button(page, /^Stockage/).click();
  await expect(page.getByText(/^Images vues\s: \d+\sKo, gardées pour les revoir sans réseau\.$/)).toBeVisible();
  await button(page, 'Vider les images').evaluate((one) => one.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'stockage-images');
  await button(page, 'Vider les images').click();
  await expect(page.getByText('Aucune image gardée.')).toBeVisible();
  await expect(button(page, 'Vider les images')).toHaveCount(0);
  await tab(page, 'Accueil');
  await expect(button(page, /^Pomme/), 'le repas reste').toBeVisible();
  await expect(picture.locator('img'), 'et son image revient du réseau').toBeVisible();
});

test('D15 aucune image vue : rien à vider', async ({ page }) => {
  await openStorage(page);
  await tab(page, 'Réglages');
  await button(page, /^Stockage/).click();
  await expect(page.getByText('Aucune image gardée.')).toBeVisible();
  await expect(button(page, 'Vider les images')).toHaveCount(0);
  await checkScreen(page, 'stockage-vide');
});
