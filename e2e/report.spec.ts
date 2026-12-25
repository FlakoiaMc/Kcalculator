import { expect, test, type Page } from '@playwright/test';
import { weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { addWorkout } from '../src/db/workouts.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Ce qui change le budget du jour sur l'accueil : sport, report, poids. Le profil est celui du PRD, en Sèche. */
const [START, YESTERDAY, TODAY] = ['2026-12-01', '2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:40`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');

async function profile(db: Db, sport_mode: 'included' | 'daily' = 'included') {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  const target = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
  const trace = { day: START, kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  await applyProposal(db, { target, goal: 'cut', delta: -0.2, sport_mode, trace, setupId: null }, target, START);
}
const run = (db: Db) =>
  addWorkout(db, {
    ...{ day: TODAY, time: '07:15', activity_id: null, name: 'Course à pied' },
    ...{ minutes: 60, met: 10, net_kcal: 637.8 },
  });
/** Un plat à 1 kcal le gramme. */
async function eat(db: Db, day: string, kcal: number) {
  const values = { kcal: 100, protein: 5, carbs: 11, fat: 4, fiber: 1, sugars: 2, salt: 0.3 };
  const food = await createFood(db, { ...values, name: 'Plat témoin', basis: 'g', unit: null });
  await addFood(db, await createEntry(db, { day, time: '12:30' }), food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
}

test('S7, C20, C21 l’addition porte le sport et le report ; une séance se supprime, « Annuler » la remet', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db, 'daily');
      await db.run('UPDATE target_period SET rollover_cap = 200');
      await eat(db, YESTERDAY, 1590);
      await eat(db, TODAY, 633);
      await run(db);
    },
  });
  await expect(button(page, /^1.961 \+ 510 sport \+ 200 report − 633$/)).toBeVisible();
  await expect(button(page, /^2.038 kcal restantes$/)).toBeVisible();
  const workout = button(page, /^Course à pied, 07:15, 60 minutes, 638\skilocalories, \+510\sau budget$/);
  await expect(workout).toBeVisible();
  await checkScreen(page, 'report-sport');
  await button(page, 'Plus : Course à pied').click();
  await button(page, 'Supprimer').click();
  await expect(button(page, /^1.961 \+ 200 report − 633$/)).toBeVisible();
  await expect(workout).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(button(page, /^1.961 \+ 510 sport \+ 200 report − 633$/)).toBeVisible();
  await workout.click();
  await expect(page.getByRole('dialog', { name: 'Modifier la séance' })).toBeVisible();
});

test('S7 sport compris : « déjà comptée », et une séance seule ne rend pas le jour « noté »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db), await run(db)) });
  await expect(button(page, /^Course à pied, 07:15, 60 minutes, 638\skilocalories, déjà comptée$/)).toBeVisible();
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await expect(button(page, 'jeudi 24 décembre, rien noté')).toBeVisible();
  await checkScreen(page, 'report-comprise');
});

test('C22 un poids qui déplace la cible propose de la recalculer ; « Plus tard » la fait taire', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db, 'daily'), await run(db), await weigh(db, TODAY, 74)) });
  const text = main(page).getByText('Ton poids a changé : recalculer ta cible ?');
  await expect(text).toBeVisible();
  await expect(button(page, /^1.961 \+ 510 sport − 0$/), 'rien ne change seul').toBeVisible();
  await checkScreen(page, 'report-poids');
  await button(page, 'Voir').click();
  await expect(page.getByRole('region', { name: 'Estimation' })).toBeVisible();
  await button(page, 'Fermer').click();
  await button(page, 'Plus tard').click();
  await expect(text).toHaveCount(0);
  await page.reload();
  await expect(button(page, /^1.961 \+ 510 sport − 0$/)).toBeVisible();
  await expect(text).toHaveCount(0);
});
