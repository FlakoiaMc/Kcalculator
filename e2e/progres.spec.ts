import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import { setGoalWeight, weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { month as life } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** L'onglet Analyse (S1 à S4), sur un décor de plusieurs semaines : « Corps », puis les calories et les macros d'« Assiette ». */
const TODAY = '2026-12-24';
const NOW = `${TODAY}T18:30`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const main = (page: Page) => page.getByRole('main');
/** Ouvre l'onglet sur « Assiette ». */
const openPlate = async (page: Page, seed: (db: Db) => Promise<void> = async () => {}) => {
  await openApp(page, { now: NOW, seed });
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { name: 'Calories par jour' })).toBeVisible();
};
const see = (page: Page, view: 'Assiette' | 'Corps') => page.getByRole('radio', { name: view }).check({ force: true });
/** L'onglet, sur « Corps ». */
const open = async (page: Page, seed?: (db: Db) => Promise<void>) => {
  await openPlate(page, seed);
  await see(page, 'Corps');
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

const macros = (page: Page) => page.getByRole('region', { name: 'Macros par jour, en moyenne' });
/** Une seule période pour toute l'Assiette (S16). */
const choose = async (page: Page, days: 7 | 30 | 90) => {
  await button(page, /^Période : /).click();
  await button(page, `${days} derniers jours`).click();
};
const eaten = (page: Page) => page.getByRole('table', { name: /^Mangé et budget/ });
/** Amène un titre en haut de l'écran, pour le regarder. */
const scrollTo = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).evaluate((el) => el.scrollIntoView());

test('S1, S2 sans pesée : les cartes et leur action, « Peser », le champ vide, puis une pesée et son « Annuler »', async ({ page }) => {
  await open(page);
  await expect(main(page).getByText('La courbe se trace dès deux pesées.')).toBeVisible();
  await expect(button(page, 'Ajouter une pesée')).toBeVisible();
  await expect(main(page).getByText('Il manque : taille, poids.')).toBeVisible();
  await checkScreen(page, 'progres-vide');
  await see(page, 'Assiette');
  await expect(main(page).getByRole('heading', { name: 'Encore 4 jours complets pour voir ton style.' })).toBeVisible();
  await expect(button(page, 'Noter un repas')).toHaveCount(1);
  await checkScreen(page, 'progres-vide-assiette');
  await see(page, 'Corps');
  await button(page, 'Peser').click();
  const field = page.getByRole('textbox', { name: 'Poids du jour' });
  await expect(field).toBeFocused();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await field.fill('8');
  await expect(page.getByText(/^Entre 30 et 300\s*kg\.$/)).toBeVisible();
  await field.fill('80,46');
  await button(page, 'Enregistrer').click();
  await expect(main(page).getByText(/^80,5\s*kg$/)).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(main(page).getByText('Pas encore de pesée')).toBeVisible();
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
  await expect(main(page).getByText(/^79,8\s*kg$/)).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(main(page).getByText(/^80,4\s*kg$/)).toBeVisible();
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.')).toBeVisible();
});

test('S1 − et + ajustent la pesée de 0,1 kg, aussi après une frappe, et s’arrêtent aux bornes', async ({ page }) => {
  await open(page, (db) => weigh(db, TODAY, 80.4));
  await button(page, 'Peser').click();
  const form = page.getByRole('dialog', { name: 'Peser' });
  const field = form.getByRole('textbox', { name: 'Poids du jour' });
  const [less, more] = ['Moins', 'Plus'].map((name) => form.getByRole('button', { name, exact: true })) as [Locator, Locator];
  await more.click();
  await more.click();
  await expect(field).toHaveValue('80,6');
  await field.fill('79');
  await less.click();
  await expect(field).toHaveValue('78,9');
  await field.fill('300');
  await expect(more).toBeDisabled();
  await field.fill('');
  await expect(less, 'rien à ajuster').toBeDisabled();
  await field.fill('79');
  await more.click();
  await button(page, 'Enregistrer').click();
  await expect(main(page).getByText(/^79,1\s*kg$/)).toBeVisible();
});

test('S2 la courbe, son tableau, sa bulle, le chemin vers le poids visé, les variations, l’IMC seul', async ({ page }) => {
  await open(page, async (db) => {
    await body(db);
    await weigh(db, '2026-01-10', 84);
    await weigh(db, '2026-12-01', 82);
    await weigh(db, '2026-12-15', 81);
    await weigh(db, TODAY, 80);
    await setGoalWeight(db, 76);
  });
  const table = page.getByRole('table', { name: 'Poids' });
  await expect(table.getByRole('row'), '90 jours').toHaveCount(4);
  await expect(table.getByRole('row', { name: /^mardi 15 décembre 81\s*kg$/ })).toBeAttached();
  await expect(main(page).getByText(/^50\s*% du chemin$/)).toBeVisible();
  await expect(button(page, /^Visé : 76\s*kg$/)).toBeVisible();
  await expect(main(page).getByText(/^Poids visé : 76\s*kg$/)).toBeVisible();
  await expect(main(page).getByText('24,7', { exact: true })).toBeVisible();
  const moves = button(page, /^Variations/);
  await expect(moves).toHaveText(/7\s*jours −1\s*kg 30\s*jours \?\s*kg 90\s*jours \?\s*kg Depuis le début −4\s*kg/);

  await page.locator('[class*=plot]').first().click({ position: { x: 4, y: 60 } });
  await expect(page.locator('[class*=bubble]')).toHaveText(/^82\s*kgmardi 1er décembre$/);
  await page.getByRole('radio', { name: 'Tout' }).check({ force: true });
  await expect(table.getByRole('row')).toHaveCount(5);
  await expect(page.locator('[class*=bubble]'), 'touché ailleurs').toHaveCount(0);
  await moves.click();
  await expect(page.getByRole('heading', { name: 'Pesées' })).toBeVisible();
});

test('S3, S4 trois jours : moyenne, écart, jours de côté et diagramme', async ({ page }) => {
  await openPlate(page, async (db) => {
    const eat = await plate(db);
    await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2026-12-22');
    await eat('2026-12-23', 2000);
    await eat('2026-12-22', 2200);
    await eat('2026-12-21', 900, true);
    await eat('2026-12-14', 1800);
  });
  await expect(main(page).getByText(/^2.100\s*kcal sur 2\s*jours\s; 5\s*jours laissés de côté$/)).toBeVisible();
  await expect(main(page).getByText(/^\+300\s*kcal face aux 7\s*jours d'avant$/)).toBeVisible();
  await expect(eaten(page).getByRole('row')).toHaveCount(8);
  await expect(eaten(page).getByRole('row', { name: /^mardi 22 décembre 2.200\s*kcal 1.961\s*kcal 110\s*g 242\s*g 88\s*g$/ })).toBeAttached();
  await expect(eaten(page).getByRole('row', { name: /^lundi 21 décembre au moins 900\s*kcal 1.961\s*kcal au moins 45\s*g/ })).toBeAttached();
  await expect(eaten(page).getByRole('row', { name: /^dimanche 20 décembre rien noté 1.961\s*kcal \? \? \?$/ })).toBeAttached();
  await expect(macros(page)).toHaveText(/105\s*gProtéinescible 192\s*g231\s*gGlucidescible 136\s*g84\s*gLipidescible 72\s*g/);

  await expect(page.locator('[class*=marks]').last(), 'S4 la lettre de chaque jour').toHaveText('JVSDLMM');
  await choose(page, 30);
  await expect(main(page).getByText(/^2.000\s*kcal sur 3\s*jours\s; 27\s*jours laissés de côté$/)).toBeVisible();
  await expect(eaten(page).getByRole('row')).toHaveCount(31);
});

test('E4 ce qui dépasse le budget est hachuré, à partir de lui, et la légende dit « De trop » ; un jour incomplet est gris', async ({ page }) => {
  await openPlate(page, async (db) => {
    const eat = await plate(db);
    await saveTargets(db, { kcal: 2000, protein: 192, carbs: 146, fat: 72 }, '2026-12-17');
    await eat('2026-12-23', 2500); // 500 de trop : un cinquième de la barre
    await eat('2026-12-22', 1500);
    await eat('2026-12-21', 900, true);
  });
  const bars = page.locator('[class*=plot]').last().locator('[class*=bar]');
  await expect(bars).toHaveCount(3);
  const [partial, under, over] = [bars.nth(0), bars.nth(1), bars.nth(2)] as const;
  const colours = (bar: Locator) => bar.locator('span').evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor));
  await expect(over.locator('span'), 'S15 ses trois macros, et ce qui est de trop').toHaveCount(4);
  const hatched = over.locator('span').last();
  await expect(hatched).toHaveCSS('background-image', /repeating-linear-gradient/);
  const [whole, top] = [(await over.boundingBox())!, (await hatched.boundingBox())!];
  expect(top.y).toBeCloseTo(whole.y, 0);
  expect(top.height / whole.height).toBeCloseTo(0.2, 1);
  await expect(main(page).getByRole('listitem').filter({ hasText: 'De trop' })).toBeVisible();
  expect(new Set(await colours(under)).size, 'sous le budget : ses trois macros, sans hachures').toBe(3);
  await expect(page.locator('[class*=plot]').last().locator('[class*=over]')).toHaveCount(1);
  expect(new Set(await colours(partial)), 'incomplet').toEqual(new Set(['rgb(107, 98, 113)']));

  await choose(page, 90);
  await expect(main(page).getByText('De trop'), 'la moyenne de la semaine tient dans le budget').toHaveCount(0);
});

test('S4 toucher une barre dit son jour et ses macros', async ({ page }) => {
  await openPlate(page, month);
  await page.locator('[class*=plot]').last().click({ position: { x: 5, y: 120 } });
  await expect(page.locator('[class*=bubble]')).toHaveText(/kcaljeudi 17 décembrebudget 1.961\s*kcalP\s\d+\s*g · G\s\d+\s*g · L\s\d+\s*g$/);
});

test('S2, S3, S4 un mois plein : l’écran', async ({ page }) => {
  await open(page, async (db) => {
    await life(db);
    await weigh(db, '2026-10-01', 84.8); // le décor y pose 80 kg
    await setGoalWeight(db, 76);
  });
  await checkScreen(page, 'progres-plein');
  await page.locator('[class*=plot]').first().click({ position: { x: 150, y: 60 } });
  await scrollTo(page, 'Courbe de poids');
  await checkScreen(page, 'progres-courbe');
  await see(page, 'Assiette');
  await choose(page, 30);
  await expect(eaten(page).getByRole('row')).toHaveCount(31);
  await scrollTo(page, 'Calories par jour');
  await checkScreen(page, 'progres-calories');
  await choose(page, 90);
  await expect(eaten(page).getByRole('row'), 'S4 une barre par semaine').toHaveCount(14);
  await page.locator('[class*=plot]').last().click({ position: { x: 250, y: 120 } });
  await checkScreen(page, 'progres-trimestre');
});

test('S1, S2 poids et IMC côte à côte ; ni série, ni jalons, ni photos de progression', async ({ page }) => {
  await open(page, life);
  const box = async (name: string) => (await page.getByRole('heading', { name, exact: true }).boundingBox())!;
  const [weight, bmi] = [await box('Poids'), await box('IMC')];
  expect(bmi.y).toBeCloseTo(weight.y, 0);
  expect(bmi.x).toBeGreaterThan(weight.x + weight.width);
  await expect(main(page)).not.toContainText(/affilée|jalon|progression/i);
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText(['Poids', 'IMC', 'Courbe de poids']);
  await button(page, /^Taille : 180\s*cm, modifier$/).click();
  await expect(page.getByRole('textbox', { name: 'Taille' })).toHaveValue('180');
});

test('S2 sans poids visé, pas de barre ; Poids et IMC gardent la même hauteur dans les quatre cas', async ({ page }) => {
  const half = (name: string) => page.locator('[class*=half]').filter({ has: page.getByRole('heading', { name, exact: true }) });
  const height = (name: string) => half(name).evaluate((el) => el.getBoundingClientRect().height);
  for (const [name, goal, size] of [['rien', false, false], ['taille', false, true], ['vise', true, false], ['tout', true, true]] as const) {
    await page.goto('about:blank');
    await open(page, async (db) => {
      if (size) await body(db);
      await weigh(db, '2026-12-01', 82);
      await weigh(db, TODAY, 80);
      if (goal) await setGoalWeight(db, 76);
    });
    await expect(half('Poids').locator('[class*=line]'), name).toHaveCount(goal ? 1 : 0);
    expect(await height('Poids'), name).toBeCloseTo(await height('IMC'), 0);
    await checkScreen(page, `suivi-cartes-${name}`);
  }
});

test('D4 un poids tapé derrière « Peser », l’appli fermée, se retrouve ; fermé exprès, il ne revient pas', async ({ page }) => {
  const progress = () => page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  const field = page.getByRole('textbox', { name: 'Poids du jour' });
  await open(page, (db) => weigh(db, '2026-12-20', 80));
  await button(page, 'Peser').click();
  await field.fill('78,4');
  await page.waitForTimeout(400);
  await page.reload();
  await progress();
  await button(page, 'Peser').click();
  await expect(field).toHaveValue('78,4');
  await button(page, 'Fermer').click();
  await button(page, 'Peser').click();
  await expect(field).toHaveValue('80');
  await field.fill('78,4');
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await page.waitForTimeout(400);
  await page.reload();
  await progress();
  await button(page, 'Peser').click();
  await expect(field, 'quitté pour un autre onglet').toHaveValue('80');
});
