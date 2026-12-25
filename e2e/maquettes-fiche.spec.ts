/** La fiche d'une recette et son contrôle, face à leurs maquettes : la disposition et les couleurs, les chiffres y sont des exemples (partie 6). */
import { expect, test, type Page } from '@playwright/test';
import { writeState } from '../src/db/state.ts';
import { notch, openDay, shoot, today } from './maquette.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** Le soir, comme sur les maquettes. */
async function openDish(page: Page, ref: string, adapted = false): Promise<void> {
  const layers = [{ id: 1, kind: 'screen', screen: { name: 'dish', ref, section: 'dinner', adapted } }];
  await openDay(page, undefined, { library: true, also: (db) => writeState(db, 'draft.essai', { value: true, layers, day: today, leftOn: today }) });
  await expect(page.getByRole('button', { name: 'Ajouter au soir' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await notch(page, 14);
}

test('R11 Recette : l’assiette, une part, ce qu’on cuisine et ce qu’il restera', async ({ page }) => {
  await openDish(page, 'mealdb:52959');
  await expect(page.getByText(/^Il te restera/)).toBeVisible();
  await shoot(page, 'Recette');
});

test('R17 Recette-adaptee : l’interrupteur, l’ancien nom barré, le nouveau', async ({ page }) => {
  await openDish(page, 'mealdb:53489', true);
  await expect(page.locator('s').first()).toBeVisible();
  await shoot(page, 'Recette-adaptee');
});

test('R16 LowFODMAP : tant sur tant, chaque ingrédient, puis les toujours écartés', async ({ page }) => {
  await openDish(page, 'mealdb:52773');
  await page.getByRole('button', { name: 'Low FODMAP', exact: true }).click();
  await expect(page.getByText('4 sur 4')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await shoot(page, 'LowFODMAP');
});
