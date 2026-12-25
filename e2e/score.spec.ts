import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { month, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** Le grand chiffre, au centre de sa jauge (J25) ; sa légende est sous lui. */
const card = (page: Page) => page.getByRole('button', { name: /^Score du jour : / });
const caption = (page: Page, text: string | RegExp) => expect(page.getByRole('group', { name: 'Fibres, sucres et sel' }).getByText(text)).toBeVisible();
const toNutrients = (page: Page) => page.getByRole('button', { name: 'Page suivante : Fibres, sucres et sel' }).click();

/** 1 800 kcal, 90 g de protéines, 11 g de fibres, 60 g de sucres, 7,5 g de sel ; `fiber` null : inconnues. */
const meal = (fiber: number | null, targets = true) => async (db: Db) => {
  if (targets) await saveTargets(db, { kcal: 2000, protein: 100, carbs: 265, fat: 60 }, '2026-12-01');
  const food = await createFood(db, { name: 'Plat témoin', basis: 'g', unit: null, kcal: 180, protein: 9, carbs: 20, fat: 6, fiber, sugars: 6, salt: 0.75 });
  await addFood(db, await createEntry(db, { day: TODAY, time: '12:30' }), food, { quantity: 1000, unit_label: 'g', unit_amount: 1 });
};

test('S10 Score : le nombre, la part la plus basse, puis les cinq parts et leurs règles', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: meal(1.1) });
  await toNutrients(page);
  // 40 + 25 + 6 + 10 + 5
  await expect(card(page)).toHaveAccessibleName('Score du jour : 86 sur 100, à cet instant');
  await caption(page, /^Fibres : 11\s*g sur 30$/);
  await card(page).click();
  const parts = page.getByRole('dialog', { name: 'Score du jour' }).getByRole('listitem');
  await expect(parts).toHaveCount(5);
  await expect(parts.nth(2)).toHaveText(/^Fibres 6 \/ 15 11\s*g sur 30$/);
  await expect(parts.nth(4)).toContainText(/7,5\s*g, repère 5 au plus/);
  await checkScreen(page, 'score-feuille');
  const rule = page.getByText(/^Tous les points à 30\s*g\.$/);
  await expect(rule).toBeHidden();
  await page.getByText('Comment il se calcule').click();
  await expect(rule).toBeVisible();
  await expect(page.getByText('Fibres, 15 points')).toBeVisible();
  await checkScreen(page, 'score-regles');
});

test('S10 Score : des fibres inconnues ne valent jamais zéro, la carte dit que leur part ne compte pas', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: meal(null) });
  await toNutrients(page);
  // 40 + 25 + 10 + 5, sur les 85 points connus
  await expect(card(page)).toHaveAccessibleName('Score du jour : 94 sur 100, à cet instant');
  await caption(page, 'Sans les fibres : des valeurs manquent.');
  await expect(page.getByRole('button', { name: 'Page suivante : Calories et macros' })).toBeVisible();
  await checkScreen(page, 'score-inconnu');
  await card(page).click();
  await expect(page.getByRole('dialog', { name: 'Score du jour' }).getByRole('listitem').nth(2)).toContainText('cette part ne compte pas');
});

test('S10 Score : sans cible, la feuille mène à Cibles', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: meal(1, false) });
  await toNutrients(page);
  await expect(card(page)).toHaveAccessibleName('Score du jour : ? sur 100');
  await caption(page, 'Il manque tes cibles.');
  await card(page).click();
  await page.getByRole('button', { name: 'Choisir mes cibles' }).click();
  await expect(page.getByRole('heading', { name: 'Cibles' })).toBeVisible();
});

test('S10 Score : un mois plein, la carte', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: month });
  await toNutrients(page);
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page suivante : Calories et macros' })).toBeVisible();
  await checkScreen(page, 'score-carte');
});
