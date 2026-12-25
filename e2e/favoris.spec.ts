import { expect, test, type Page } from '@playwright/test';
import { createFood } from '../src/db/foods.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** L'étoile d'un aliment (R6) : au menu d'un résultat et sur sa fiche. */
const NOTHING = { protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('R6 l’étoile du menu met un aliment en tête de « Récents » ; celle de la fiche l’en retire', async ({ page }) => {
  await openApp(page, {
    now: '2026-12-24T12:30',
    seed: async (db) => void (await createFood(db, { ...NOTHING, name: 'Granola maison', basis: 'g', kcal: 450, unit: null })),
  });
  await plus(page).click();
  const field = page.getByRole('searchbox', { name: 'Chercher un aliment' });
  await field.fill('granola');
  await button(page, 'Plus : Granola maison').click();
  await checkScreen(page, 'favoris-menu');
  await button(page, 'Mettre en favori').click();
  await field.fill('');
  const used = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Récents' }) });
  await expect(used.getByRole('listitem')).toHaveCount(1);
  await expect(used.getByRole('listitem')).toContainText('Granola maison');

  await button(page, 'Plus : Granola maison').click();
  await expect(button(page, 'Retirer des favoris')).toBeVisible();
  await button(page, 'Modifier la fiche').click();
  // Une saisie en cours survit à l'étoile.
  await page.getByLabel('Calories', { exact: true }).fill('460');
  await checkScreen(page, 'favoris-fiche');
  await button(page, 'Retirer des favoris').click();
  await expect(button(page, 'Mettre en favori')).toBeVisible();
  await expect(page.getByLabel('Calories', { exact: true })).toHaveValue('460');
  await button(page, 'Retour').click();
  await expect(used).toHaveCount(0);
});
