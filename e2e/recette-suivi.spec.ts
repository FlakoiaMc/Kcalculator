import { expect, test, type Page } from '@playwright/test';
import { weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { saveTargets } from '../src/db/targets.ts';
import { addWorkout } from '../src/db/workouts.ts';
import { openApp } from './app.ts';

/** Recette, partie 13 : poids, sport, eau, progrès. Les nombres attendus sont refaits à la main depuis le PRD. */
const [START, YESTERDAY, TODAY] = ['2026-12-01', '2026-12-23', '2026-12-24'];
const now = `${TODAY}T12:30`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { fiber: null, sugars: null, salt: null, unit: null } as const;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const main = (page: Page) => page.getByRole('main');
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

async function profile(db: Db, sport_mode: 'included' | 'daily', weighed: string) {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  await weigh(db, weighed, 80);
  const trace = { day: START, kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  await applyProposal(db, { target: CUT, goal: 'cut', delta: -0.2, sport_mode, trace, setupId: null }, CUT, START);
  await db.run('DELETE FROM weighing WHERE day <> ?', [weighed]);
}
async function plate(db: Db) {
  const food = await createFood(db, { ...NOTHING, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...NOTHING, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  return async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:30' });
    if (kcal) await addFood(db, entry, food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
}

test('S6 corps connu : une séance d’hier se calcule, même si la première pesée est d’aujourd’hui', async ({ page }) => {
  await openApp(page, { now, seed: (db) => profile(db, 'daily', TODAY) });
  await main(page).getByRole('button', { name: /^mercredi 23 décembre/ }).click();
  await button(page, 'Ajouter').first().click();
  await button(page, 'Sport').click();
  await page.getByRole('searchbox').fill('footing');
  await button(page, /^Course à pied/).first().click();
  // 1 780 ÷ 24 × 1 × (10 − 1,4) = 638
  await expect(page.getByRole('dialog').getByText(/638/).first()).toBeVisible();
});

test('S6 une séance garde ses calories quand le poids change, puis quand on la rouvre et l’enregistre', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db, 'daily', START);
      await addWorkout(db, { day: TODAY, time: '07:15', activity_id: 'run', name: 'Course à pied', minutes: 60, met: 10, net_kcal: 637.8333 });
      await weigh(db, TODAY, 100);
    },
  });
  await expect(button(page, /^1.961 \+ 510 sport − 0$/)).toBeVisible();
  await button(page, /^Course à pied, 07:15/).click();
  await button(page, 'Enregistrer').click();
  await expect(button(page, /^1.961 \+ 510 sport − 0$/)).toBeVisible();
  await button(page, /^Course à pied, 07:15/).click();
  await page.getByRole('textbox', { name: 'Durée, en minutes' }).fill('30');
  await button(page, 'Enregistrer').click();
  await expect(button(page, /^1.961 \+ 255 sport − 0$/)).toBeVisible(); // 0,8 × 318,9
});

test('S2 « 7 jours » compare à une pesée d’il y a sept jours, pas treize', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await weigh(db, '2026-10-27', 84); // 58 jours
      await weigh(db, '2026-12-11', 81.5); // 13 jours
      await weigh(db, TODAY, 80);
    },
  });
  await tab(page, 'Progrès');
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
  await tab(page, 'Progrès');
  await expect(main(page).getByText(/^1.500\s*kcal sur 2\s*jours\s; 5\s*jours laissés de côté$/)).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Période des calories' }).getByRole('radio', { name: /^90/ }).check({ force: true });
  const rows = page.getByRole('table', { name: /^Mangé et budget/ }).getByRole('row');
  await expect(rows).toHaveCount(14);
  const last = clean((await rows.last().textContent())!);
  expect(last).toContain('1 500');
  expect(last, 'les deux jours moyennés avaient 1 961 kcal de budget').toContain('1 961');
});

test('S5 S3 aujourd’hui vide ne casse pas la série ; un jour incomplet ou en attente la continue, sans entrer dans la moyenne', async ({ page }) => {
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
      await addWorkout(db, { day: '2026-12-19', time: '07:15', activity_id: null, name: 'Padel', minutes: 60, met: null, net_kcal: 300 });
    },
  });
  await tab(page, 'Progrès');
  await expect(main(page).getByText(/^4 jours d'affilée$/)).toBeVisible();
  await expect(main(page).getByText(/^5\s*jours en tout$/)).toBeVisible();
  // (1 800 + 2 001 + 3 000) ÷ 3 = 2 267 ; macros 5, 11 et 4 g pour 100 kcal.
  await expect(main(page).getByText(/^2.267\s*kcal sur 3\s*jours\s; 4\s*jours laissés de côté$/)).toBeVisible();
  const macros = clean(await page.getByRole('region', { name: 'Macros par jour, en moyenne' }).innerText());
  for (const part of ['113 g', '249 g', '91 g', 'cible 192 g', 'cible 136 g', 'cible 72 g']) expect.soft(macros).toContain(part);
  const cells = page.getByRole('table', { name: /^Mangé et budget/ });
  await expect(cells.getByRole('row', { name: /^mardi 22 décembre \?\s*kcal/ })).toBeAttached();
  await expect(cells.getByRole('row', { name: /^lundi 21 décembre \?\s*kcal/ })).toBeAttached();
});

test('S9 l’eau du jour se corrige en litres, revient à zéro, et ne touche pas hier', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await db.run('INSERT INTO water (day, ml) VALUES (?, 500), (?, 750)', [YESTERDAY, TODAY])) });
  await button(page, 'Eau, 0,75 l, modifier').click();
  const field = page.getByRole('textbox', { name: 'Eau, en litres' });
  await field.fill('1,2');
  await field.blur();
  await expect(button(page, 'Eau, 1,2 l, modifier')).toBeVisible();
  await button(page, 'Eau, 1,2 l, modifier').click();
  await field.fill('');
  await field.blur();
  await expect(button(page, 'Eau, 1,2 l, modifier'), 'un champ vidé ne perd rien').toBeVisible();
  await button(page, 'Eau, 1,2 l, modifier').click();
  await field.fill('0');
  await field.blur();
  await expect(button(page, 'Eau, 0 l, modifier')).toBeVisible();
  await main(page).getByRole('button', { name: /^mercredi 23 décembre/ }).click();
  await expect(button(page, 'Eau, 0,5 l, modifier')).toBeVisible();
});
