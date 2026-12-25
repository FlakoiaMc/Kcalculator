import { expect, test, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';

/** Recette, partie 13 : poids, progrès. Les nombres attendus sont refaits à la main depuis le PRD. */
const [START, YESTERDAY, TODAY] = ['2026-12-01', '2026-12-23', '2026-12-24'];
const now = `${TODAY}T12:30`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { fiber: null, sugars: null, salt: null, unit: null } as const;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const main = (page: Page) => page.getByRole('main');
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

async function plate(db: Db) {
  const food = await createFood(db, { ...NOTHING, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...NOTHING, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  return async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:30' });
    if (kcal) await addFood(db, entry, food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
}

test('S2 « 7 jours » compare à une pesée d’il y a sept jours, pas treize', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await weigh(db, '2026-10-27', 84); // 58 jours
      await weigh(db, '2026-12-11', 81.5); // 13 jours
      await weigh(db, TODAY, 80);
    },
  });
  await tab(page, 'Analyse');
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  const said = clean(await button(page, /^Variations/).innerText());
  expect(said).toContain('Depuis le début −4 kg');
  expect.soft(said, 'écart sur 13 jours').not.toContain('7 jours −1,5 kg');
  expect.soft(said, 'écart sur 58 jours').not.toContain('30 jours −4 kg');
});

test('S3 S4 une semaine : la moyenne mangée et le budget portent sur les mêmes jours', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, START);
      await saveTargets(db, { kcal: 2500, protein: 150, carbs: 306, fat: 75 }, '2026-12-19');
      const eat = await plate(db);
      await eat('2026-12-17', 2000);
      await eat('2026-12-18', 1000);
      await eat('2026-12-19', 700, true);
    },
  });
  await tab(page, 'Analyse');
  await expect(main(page).getByText(/^1.500\s*kcal sur 2\s*jours\s; 5\s*jours laissés de côté$/)).toBeVisible();
  await button(page, /^Période : /).click();
  await button(page, '90 derniers jours').click();
  const rows = page.getByRole('table', { name: /^Mangé et budget/ }).getByRole('row');
  await expect(rows).toHaveCount(14);
  const last = clean((await rows.last().textContent())!);
  expect(last).toContain('1 500');
  expect(last, 'les deux jours moyennés avaient 1 961 kcal de budget').toContain('1 961');
});

test('S3 un jour vide, incomplet ou en attente n’entre pas dans la moyenne', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, START);
      const eat = await plate(db);
      await eat(YESTERDAY, 1800);
      await createEntry(db, { day: '2026-12-22', time: '12:30' }); // en attente
      await eat('2026-12-21', 0, true);
      await eat('2026-12-20', 2001);
      await eat('2026-12-18', 3000);
    },
  });
  await tab(page, 'Analyse');
  // (1 800 + 2 001 + 3 000) ÷ 3 = 2 267 ; macros 5, 11 et 4 g pour 100 kcal.
  await expect(main(page).getByText(/^2.267\s*kcal sur 3\s*jours\s; 4\s*jours laissés de côté$/)).toBeVisible();
  const macros = clean(await page.getByRole('region', { name: 'Macros par jour, en moyenne' }).innerText());
  for (const part of ['113 g', '249 g', '91 g', 'cible 192 g', 'cible 136 g', 'cible 72 g']) expect.soft(macros).toContain(part);
  const cells = page.getByRole('table', { name: /^Mangé et budget/ });
  await expect(cells.getByRole('row', { name: /^mardi 22 décembre \?\s*kcal/ })).toBeAttached();
  await expect(cells.getByRole('row', { name: /^lundi 21 décembre \?\s*kcal/ })).toBeAttached();
});
