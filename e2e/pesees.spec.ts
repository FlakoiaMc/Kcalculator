import { expect, test, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { openApp } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** L'écran Pesées (S1) : ajouter à une date, corriger, supprimer, viser un poids. */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const screen = (page: Page) => page.getByRole('region', { name: 'Pesées' });
const rows = (page: Page, name: string) => screen(page).getByRole('list', { name }).getByRole('listitem');
const open = async (page: Page, seed: (db: Db) => Promise<void> = async () => {}) => {
  await openApp(page, { now: '2026-12-24T18:30', seed });
  await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
  await button(page, /^(Visé|Choisir un poids visé)/).click();
  await expect(screen(page).getByRole('heading', { name: 'Pesées' })).toBeVisible();
};
const three = async (db: Db) => {
  await weigh(db, '2026-11-30', 81);
  await weigh(db, '2026-12-02', 81.4);
  await weigh(db, '2026-12-09', 80.2);
};

test('S1 ajouter à une date choisie : la pesée du jour touché est remplacée, « Annuler » la rend', async ({ page }) => {
  await open(page, three);
  await expect(rows(page, 'Décembre 2026')).toHaveText([/Mercredi 9 décembre 80,2\s*kg −1,2\s*kg/, /Mercredi 2 décembre 81,4\s*kg \+0,4\s*kg/]);
  await button(page, 'Ajouter une pesée').click();
  const field = page.getByRole('textbox', { name: 'Poids', exact: true });
  await expect(field).toHaveValue('80,2');
  await field.fill('79,9');
  await button(page, "Date, Aujourd'hui").click();
  await button(page, 'vendredi 25 décembre').click();
  await expect(page.getByText("Choisis aujourd'hui ou un jour passé.")).toBeVisible();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await button(page, 'Date, Demain').click();
  await button(page, 'mercredi 9 décembre').click();
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Décembre 2026').first()).toHaveText(/79,9\s*kg −1,5\s*kg/);
  await expect(rows(page, 'Décembre 2026'), 'une par jour').toHaveCount(2);
  await button(page, 'Annuler').click();
  await expect(rows(page, 'Décembre 2026').first()).toHaveText(/80,2\s*kg/);
});

test('S1 corriger une pesée, puis la supprimer et l’annuler', async ({ page }) => {
  await open(page, three);
  await button(page, /^Mercredi 2 décembre/).click();
  await checkScreen(page, 'pesees-corriger');
  await page.getByRole('textbox', { name: 'Poids', exact: true }).fill('81,8');
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Décembre 2026').last()).toHaveText(/81,8\s*kg \+0,8\s*kg/);
  await button(page, 'Plus : Mercredi 2 décembre').click();
  await button(page, 'Supprimer').click();
  await expect(rows(page, 'Décembre 2026')).toHaveCount(1);
  await button(page, 'Annuler').click();
  await expect(rows(page, 'Décembre 2026')).toHaveCount(2);
});

test('S2 le poids visé se choisit, se garde et s’efface', async ({ page }) => {
  await open(page);
  await checkScreen(page, 'pesees-vide');
  const goal = page.getByRole('textbox', { name: 'Poids visé' });
  await goal.fill('75,5');
  await goal.blur();
  await button(page, 'Retour').click();
  await button(page, /^Visé : 75,5\s*kg$/).click();
  await expect(goal).toHaveValue('75,5');
  await goal.fill('');
  await goal.blur();
  await button(page, 'Retour').click();
  await expect(button(page, 'Choisir un poids visé')).toBeVisible();
});

test('S1 trois mois de pesées : l’écran', async ({ page }) => {
  await open(page, month);
  await expect(screen(page).getByRole('list', { name: 'Octobre 2026' })).toBeAttached();
  await checkScreen(page, 'pesees-plein');
});
