import { expect, test } from '@playwright/test';
import { addWater } from '../src/db/water.ts';
import { addFood, openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const now = '2026-12-24T12:30';

test('S9 deux gestes : +, 33 cl ; « Annuler » ne retire que ce verre', async ({ page }) => {
  await openApp(page, { now, seed: (db) => addWater(db, '2026-12-24', 500) });
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Eau' }).getByRole('button')).toHaveText([/^25\scl$/, /^33\scl$/, /^50\scl$/]);
  await checkScreen(page, 'eau-ajouter');
  await page.getByRole('button', { name: /^33\scl/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('main').getByText(/0,83\sl/)).toBeVisible();
  await expect(page.getByText(/^33\scl d'eau notés$/)).toBeVisible();
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('main').getByText(/0,5\sl/)).toBeVisible();
});

test('S9 pendant un repas, un verre laisse la feuille ouverte', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await addFood(page, 'tomate', 'Tomate sans précision, crue (aliment moyen)');
  await page.getByRole('button', { name: /^25\scl/ }).dblclick();
  await expect(page.getByText(/^25\scl d'eau notés$/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^1 aliment ·/ })).toBeVisible();
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(page.getByRole('main').getByText(/0,25\sl/), 'un double toucher ne compte qu’une fois').toBeVisible();
});
