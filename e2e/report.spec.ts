import { expect, test, type Page } from '@playwright/test';
import { weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Ce qui change le budget du jour sur l'accueil : report, poids. Le profil est celui du PRD, en Sèche. */
const [START, YESTERDAY, TODAY] = ['2026-12-01', '2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:40`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');

const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };

async function profile(db: Db) {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  const trace = { day: START, kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  await applyProposal(db, { target: CUT, goal: 'cut', delta: -0.2, sport_mode: 'included', trace, setupId: null }, CUT, START);
}
/** Un plat à 1 kcal le gramme. */
async function eat(db: Db, day: string, kcal: number) {
  const values = { kcal: 100, protein: 5, carbs: 11, fat: 4, fiber: 1, sugars: 2, salt: 0.3 };
  const food = await createFood(db, { ...values, name: 'Plat témoin', basis: 'g', unit: null });
  await addFood(db, await createEntry(db, { day, time: '12:30' }), food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
}

test('C21 l’addition porte le report', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db);
      await db.run('UPDATE target_period SET rollover_cap = 200');
      await eat(db, YESTERDAY, 1590);
      await eat(db, TODAY, 633);
    },
  });
  await expect(button(page, /^1.961 \+ 200 report − 633$/)).toBeVisible();
  await expect(button(page, /^1.528 kcal restantes$/)).toBeVisible();
  await checkScreen(page, 'report-accueil');
});

test('C21 le report est éteint ; allumé, son plafond part de 200 et va de 50 à 500', async ({ page }) => {
  await openApp(page, { now, seed: (db) => saveTargets(db, CUT, YESTERDAY) });
  await button(page, 'Réglages').click();
  const report = page.getByRole('switch', { name: /^Report/ });
  await expect(report).not.toBeChecked();
  await report.click();
  const cap = page.getByRole('textbox', { name: 'Plafond', exact: true });
  await expect(cap).toHaveValue('200');
  await checkScreen(page, 'report-reglage');
  await cap.fill('900');
  await cap.blur();
  await expect(cap).toHaveValue('500');
  await report.click();
  await expect(cap).toHaveCount(0);
});

test('C21 sans cible, le report attend', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await button(page, 'Réglages').click();
  await expect(page.getByText("Choisis d'abord tes cibles.")).toBeVisible();
  await expect(page.getByRole('switch', { name: /^Report/ })).toBeDisabled();
});

test('C22 un poids qui déplace la cible propose de la recalculer ; « Plus tard » la fait taire', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db), await weigh(db, TODAY, 74)) });
  const text = main(page).getByText('Ta dernière pesée change ta cible : la recalculer ?');
  await expect(text).toBeVisible();
  await expect(button(page, /^1.961 − 0$/), 'rien ne change seul').toBeVisible();
  await checkScreen(page, 'report-poids');
  await button(page, 'Voir').click();
  await expect(page.getByRole('region', { name: 'Estimation' })).toBeVisible();
  await button(page, 'Fermer').click();
  await button(page, 'Plus tard').click();
  await expect(text).toHaveCount(0);
  await page.reload();
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  await expect(text).toHaveCount(0);
});
