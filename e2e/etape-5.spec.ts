import { expect, test, type Page } from '@playwright/test';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';

/**
 * Recette de l'étape 5 (PRD, parties 11 et 17), par l'écran seul : le profil fictif du PRD, homme, 80 kg, 180 cm, 30 ans,
 * sans sport, objectif Sèche. « Utiliser » change la cible d'aujourd'hui, pas celle d'hier.
 */
const TODAY = '2026-12-24';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const field = (page: Page, name: string | RegExp) => page.getByRole('textbox', { name });
const number = (text: string) => new RegExp(`(^|\\D)${text.replace(' ', '\\s?')}(\\D|$)`);
const before = { kcal: 2200, protein: 120, carbs: 295, fat: 60 };

async function start(page: Page) {
  await openApp(page, { now: `${TODAY}T12:30`, seed: (db) => saveTargets(db, before, '2026-12-20') });
  await button(page, /^2.200 − 0$/).click();
}

/** Le corps du PRD, puis l'objectif. L'écran s'ouvre depuis Cibles. */
async function fillBody(page: Page) {
  await button(page, 'Estimer mes calories').click();
  await expect(page.getByText(/^Il manque : /)).toBeVisible();
  await page.getByRole('radio', { name: 'Homme' }).click();
  await field(page, 'Taille').fill('180');
  await field(page, 'Taille').blur();
  await field(page, 'Poids').fill('80');
  await field(page, 'Poids').blur();
  await page.getByLabel(/naissance/i).fill('1996-06-15');
  await page.getByLabel(/naissance/i).blur();
}

test('étape 5 le profil du PRD en Sèche : 1 961 kcal, P 192, G 136, L 72 ; « Utiliser » change aujourd’hui, pas hier', async ({ page }) => {
  await start(page);
  await fillBody(page);
  await page.getByRole('radio', { name: 'Sèche', exact: true }).click();
  const result = page.getByRole('region', { name: 'Estimation' });
  for (const text of ['1 961', '192', '136', '72']) await expect(result.getByText(number(text)).first()).toBeVisible();
  await button(page, 'Utiliser').click();
  await expect(field(page, 'Calories')).toHaveValue(/^1.961$/); // Cibles, d'où l'on vient
  await button(page, 'Retour').click();
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  await button(page, /^mercredi 23 décembre/).click();
  await expect(button(page, /^2.200 − 0$/)).toBeVisible();
});

test('étape 5 fermer l’estimation ne change rien, et la rouvrir retrouve la saisie', async ({ page }) => {
  await start(page);
  await fillBody(page);
  await button(page, 'Fermer').click();
  await button(page, 'Estimer mes calories').click();
  await expect(field(page, 'Taille')).toHaveValue('180');
  await expect(field(page, 'Poids')).toHaveValue('80');
  await button(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^2.200 − 0$/)).toBeVisible();
});

test('étape 5 un objectif crée son setup ; « seche » le retrouve ; revenir au précédent vaut dès aujourd’hui', async ({ page }) => {
  await start(page);
  await fillBody(page);
  await button(page, 'Fermer').click();
  await button(page, /^Setup/).click();
  await button(page, /^Sèche(?! agressive)/).click();
  await button(page, 'Utiliser').click();
  const search = page.getByRole('searchbox', { name: 'Chercher un setup' }); // l'estimation, qui s'en va, en a un pour les sports
  await search.fill('seche');
  await expect(page.getByRole('button', { name: /^Sèche/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mes cibles/ })).toHaveCount(0);
  await search.fill('');
  await page.getByRole('button', { name: /^Mes cibles/ }).click();
  await button(page, 'Retour').click();
  await expect(field(page, 'Calories')).toHaveValue(/^2.200$/);
});
