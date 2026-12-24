import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { weigh, writeBody } from '../src/db/body.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { openApp } from './app.ts';

/**
 * Recette de l'étape 8 (PRD, parties 11, 13 et 17), par l'écran seul. Le profil est celui du PRD, en Sèche : 1 961 kcal.
 * Les nombres attendus sont ceux des exemples C20, C21 et S3.
 */
const TODAY = '2026-12-24';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name });
const main = (page: Page) => page.getByRole('main');
const NOTHING = { fiber: null, sugars: null, salt: null, unit: null } as const;

/** Le profil et la cible du PRD, valables depuis le 1er décembre. */
async function profile(db: Db) {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  await weigh(db, '2026-12-01', 80);
  const target = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
  const trace = { day: '2026-12-01', kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  await applyProposal(db, { target, goal: 'cut', delta: -0.2, sport_mode: 'included', trace, setupId: null }, target, '2026-12-01');
}

/** Un plat à 1 kcal le gramme : 1 590 g font 1 590 kcal. `unknown` : une ligne sans calories, « au moins ». */
async function plate(db: Db) {
  const food = await createFood(db, { ...NOTHING, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...NOTHING, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  return async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:30' });
    await addFood(db, entry, food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
}

test('étape 8 une course d’une heure à 6:00 ajoute 510 kcal si le sport n’est pas compris, rien s’il l’est', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T18:30`, seed: profile });
  await button(page, 'Ajouter').click();
  await button(page, 'Sport').click();
  await page.getByRole('searchbox').fill('course');
  await button(page, /^Course à pied/).first().click();
  await page.getByRole('textbox', { name: /allure/i }).fill('6:00');
  await page.getByRole('textbox', { name: /allure/i }).blur();
  await expect(page.getByRole('dialog').getByText(/638\s*kcal/).first(), 'annoncé avant « Noter » (S6)').toBeVisible();
  await button(page, 'Noter').click();
  await expect(main(page).getByText(/déjà comptée/).first()).toBeVisible();
  await expect(button(page, /^1.961 − 0$/), 'sport compris : la course ne change rien').toBeVisible();

  await button(page, /^1.961 − 0$/).click();
  await button(page, /^Setup/).click();
  await page.getByRole('switch', { name: /contient déjà mon sport/ }).first().click();
  await button(page, 'Retour').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^1.961 \+ 510 sport − 0$/)).toBeVisible();
  await expect(main(page).getByText(/^264\s*g$/), 'les glucides prennent la différence (C5)').toBeVisible();
});

test('étape 8 le report : hier il restait 371 kcal, plafond de 200', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T08:30`,
    seed: async (db) => {
      await profile(db);
      await (await plate(db))('2026-12-23', 1590);
    },
  });
  await expect(button(page, /^1.961 − 0$/), 'éteint par défaut (C21)').toBeVisible();
  await tab(page, 'Réglages').click();
  await page.getByRole('switch', { name: /report/i }).click();
  await tab(page, 'Accueil').click();
  await expect(button(page, /^1.961 \+ 200 report − 0$/)).toBeVisible();
  await expect(main(page).getByText(/^186\s*g$/)).toBeVisible();
  await button(page, /^mercredi 23 décembre/).click();
  await expect(button(page, /^1.961 − 1.590$/), 'hier n’a pas bougé').toBeVisible();
});

test('étape 8 moyennes : 2 000, 2 200 et « au moins 900 » donnent 2 100 sur deux jours', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T08:30`,
    seed: async (db) => {
      await profile(db);
      const eat = await plate(db);
      await eat('2026-12-23', 2000);
      await eat('2026-12-22', 2200);
      await eat('2026-12-21', 900, true);
    },
  });
  await tab(page, 'Progrès').click();
  await expect(main(page).getByText(/2.100\s*kcal sur 2\s*jours/).first()).toBeVisible();
  await expect(main(page).getByText(/5\s*jours laissés de côté/).first()).toBeVisible();
});

test('étape 8 une pesée par jour : la seconde remplace la première, « Annuler » la rend ; deux jours font une courbe', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T08:30`, seed: () => Promise.resolve() });
  await tab(page, 'Progrès').click();
  const weighIn = async (kg: string) => {
    await button(page, 'Peser').first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('textbox').fill(kg);
    await sheet.getByRole('textbox').blur();
    await sheet.getByRole('button', { name: /^(Enregistrer|Peser|Noter)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  await weighIn('80,4');
  await expect(main(page).getByText(/80,4/).first()).toBeVisible();
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.')).toBeVisible();
  await weighIn('79,8');
  await expect(main(page).getByText(/79,8/).first()).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(main(page).getByText(/80,4/).first()).toBeVisible();
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.'), 'toujours une seule pesée ce jour').toBeVisible();
});

test('étape 8 25 puis 50 cl d’eau font 0,75 l, et le jour n’est pas « noté » pour autant', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T08:30`, seed: profile });
  for (const amount of [/^25\s*cl/, /^50\s*cl/]) {
    await button(page, 'Ajouter').click();
    await button(page, amount).click();
    if (await page.getByRole('dialog').count()) await button(page, 'Terminé').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(main(page).getByText(/0,75\s*l/).first()).toBeVisible();
  await expect(button(page, /^aujourd'hui, jeudi 24 décembre, rien noté|24 décembre.*rien/i).first()).toBeVisible();
});
