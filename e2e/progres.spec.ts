import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import { weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Progrès (S1 à S5), sur un décor de plusieurs semaines. */
const TODAY = '2026-12-24';
const NOW = `${TODAY}T18:30`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');
const open = async (page: Page, seed: (db: Db) => Promise<void> = async () => {}) => {
  await openApp(page, { now: NOW, seed });
  await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
  await expect(page.getByRole('heading', { name: 'Poids', exact: true })).toBeVisible();
};

const body = (db: Db) => writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });

/** Un plat à 1 kcal le gramme ; `unknown` : avec une ligne sans calories. */
async function plate(db: Db) {
  const none = { fiber: null, sugars: null, salt: null, unit: null } as const;
  const food = await createFood(db, { ...none, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...none, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  return async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:30' });
    await addFood(db, entry, food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
}

/** Cinq semaines notées, un jour sur neuf incomplet, deux jours vides il y a trois semaines ; une pesée tous les trois jours. */
async function month(db: Db) {
  await body(db);
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, addDays(TODAY, -40));
  const eat = await plate(db);
  for (let ago = 35; ago >= 0; ago--) {
    if (ago === 20 || ago === 21) continue;
    await eat(addDays(TODAY, -ago), 1500 + ((ago * 373) % 900), ago % 9 === 4);
  }
  for (let ago = 60; ago >= 0; ago -= 3) await weigh(db, addDays(TODAY, -ago), 79 + ago / 20 + ((ago * 7) % 5) / 10);
}

test('S1, S2 sans pesée : la phrase, « Peser », le champ vide, puis une pesée et son « Annuler »', async ({ page }) => {
  await open(page);
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.')).toBeVisible();
  await expect(main(page).getByText('Il manque : taille, poids.')).toBeVisible();
  await checkScreen(page, 'progres-vide');
  await button(page, 'Peser').click();
  const field = page.getByRole('textbox', { name: 'Poids du jour' });
  await expect(field).toBeFocused();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await field.fill('8');
  await expect(page.getByText(/^Entre 30 et 300\s*kg\.$/)).toBeVisible();
  await field.fill('80,46');
  await button(page, 'Enregistrer').click();
  await expect(main(page).getByText(/^\s*80,5\s*kg$/)).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(main(page).getByText('Dernière pesée')).toHaveCount(0);
});

test('S1 préremplie par la dernière ; la seconde du jour la remplace, « Annuler » la rend', async ({ page }) => {
  await open(page, async (db) => {
    await body(db);
    await weigh(db, TODAY, 80.4);
  });
  await button(page, 'Peser').click();
  const field = page.getByRole('textbox', { name: 'Poids du jour' });
  await expect(field).toHaveValue('80,4');
  await checkScreen(page, 'progres-une');
  await field.fill('79,8');
  await button(page, 'Enregistrer').click();
  await expect(main(page).getByText(/^\s*79,8\s*kg$/)).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(main(page).getByText(/^\s*80,4\s*kg$/)).toBeVisible();
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.')).toBeVisible();
});

test('S2 la courbe, son tableau, le poids visé qui se garde, l’IMC seul', async ({ page }) => {
  await open(page, async (db) => {
    await body(db);
    await weigh(db, '2026-12-01', 82);
    await weigh(db, '2026-12-11', 81);
    await weigh(db, TODAY, 80);
  });
  const table = page.getByRole('table', { name: 'Poids' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table.getByRole('row', { name: /^vendredi 11 décembre 81\s*kg$/ })).toBeAttached();
  await expect(main(page).getByRole('listitem').filter({ hasText: /^IMC\s*24,7$/ })).toBeVisible();

  const goal = page.getByRole('textbox', { name: 'Poids visé' });
  await goal.fill('75,5');
  await goal.blur();
  await expect(main(page).getByText(/^Poids visé : 75,5\s*kg$/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
  await expect(goal).toHaveValue('75,5');
  await goal.fill('');
  await goal.blur();
  await expect(main(page).getByText(/^Poids visé : /)).toHaveCount(0);
});

test('S3, S4, S5 trois jours : moyenne, jours de côté, diagramme et série', async ({ page }) => {
  await open(page, async (db) => {
    const eat = await plate(db);
    await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2026-12-22');
    await eat('2026-12-23', 2000);
    await eat('2026-12-22', 2200);
    await eat('2026-12-21', 900, true);
    await eat('2026-12-02', 1800);
  });
  await expect(main(page).getByText(/^2.100\s*kcal sur 2\s*jours\s; 5\s*jours laissés de côté$/)).toBeVisible();
  const table = page.getByRole('table', { name: 'Mangé et budget, jour par jour' });
  await expect(table.getByRole('row')).toHaveCount(8);
  await expect(table.getByRole('row', { name: /^mardi 22 décembre 2.200\s*kcal 1.961\s*kcal$/ })).toBeAttached();
  await expect(table.getByRole('row', { name: /^lundi 21 décembre au moins 900\s*kcal 1.961\s*kcal$/ })).toBeAttached();
  await expect(table.getByRole('row', { name: /^dimanche 20 décembre rien noté 1.961\s*kcal$/ })).toBeAttached();
  await expect(main(page).getByRole('listitem').filter({ hasText: /^D'affilée\s*3\s*jours$/ })).toBeVisible();
  await expect(main(page).getByRole('listitem').filter({ hasText: /^En tout\s*4\s*jours$/ })).toBeVisible();

  await page.getByRole('radio', { name: /^30/ }).check({ force: true });
  await expect(main(page).getByText(/^2.000\s*kcal sur 3\s*jours\s; 27\s*jours laissés de côté$/)).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(31);
});

test('S4 toucher une barre dit son jour', async ({ page }) => {
  await open(page, month);
  const plot = page.locator('[class*=plot]').last();
  await plot.click({ position: { x: 5, y: 80 } });
  await expect(main(page).getByText(/^jeudi 17 décembre : /)).toBeVisible();
});

test('S2, S3, S4 un mois plein : l’écran', async ({ page }) => {
  await open(page, async (db) => {
    await month(db);
    await db.run("INSERT INTO app_state (key, value) VALUES ('weight.goal', '76')");
  });
  await page.getByRole('radio', { name: /^30/ }).check({ force: true });
  await expect(main(page).getByText(/kcal sur 2\d\s*jours/)).toBeVisible();
  await checkScreen(page, 'progres-plein');
  await page.getByRole('heading', { name: 'Mangé contre budget' }).evaluate((el) => el.scrollIntoView());
  await checkScreen(page, 'progres-plein-bas');
  await page.getByRole('radio', { name: /^90/ }).check({ force: true });
  await expect(page.getByRole('table', { name: 'Mangé et budget, jour par jour' }).getByRole('row')).toHaveCount(91);
  await checkScreen(page, 'progres-trimestre');
});
