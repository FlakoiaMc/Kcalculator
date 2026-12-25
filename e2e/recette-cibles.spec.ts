import { expect, test, type Page } from '@playwright/test';
import type { Week } from '../src/core/estimate.ts';
import { weigh, writeBody, writeWeek } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { applyProposal } from '../src/db/setups.ts';
import { saveTargets, setRollover } from '../src/db/targets.ts';
import { addWorkout } from '../src/db/workouts.ts';
import { napOf } from '../src/ui/setups/sport.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Recette, partie 11 : cibles, setups, estimation, report. Les nombres attendus sont refaits à la main depuis le PRD. */
const [START, D21, D22, YESTERDAY, TODAY] = ['2026-12-01', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
const now = `${TODAY}T12:30`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { fiber: null, sugars: null, salt: null, unit: null } as const;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const main = (page: Page) => page.getByRole('main');
const result = (page: Page) => page.getByRole('group', { name: 'Résultat' });
const day = (page: Page, name: RegExp) => main(page).getByRole('button', { name }).first().click();
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

async function profile(db: Db, sport_mode: 'included' | 'daily' = 'included', weighed = START) {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  await weigh(db, weighed, 80);
  const trace = { day: START, kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  return applyProposal(db, { target: CUT, goal: 'cut', delta: -0.2, sport_mode, trace, setupId: null }, CUT, START);
}
const run = (db: Db, day: string) =>
  addWorkout(db, { day, time: '07:15', activity_id: 'run', name: 'Course à pied', minutes: 60, met: 10, net_kcal: 637.8333 });
async function plate(db: Db) {
  const food = await createFood(db, { ...NOTHING, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...NOTHING, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  return async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:30' });
    await addFood(db, entry, food, { quantity: kcal, unit_label: 'g', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
}

test('C18 C8 recette : l’estimation donne 1 961, « Fermer » ne touche à rien, « Utiliser » change aujourd’hui et pas hier', async ({ page }) => {
  await openApp(page, { now, seed: (db) => saveTargets(db, { kcal: 2100, protein: 150, carbs: 236, fat: 62 }, D22) });
  await button(page, /^2.100 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Homme', exact: true }).check();
  await page.getByLabel('Date de naissance').fill('1996-12-24'); // 30 ans aujourd'hui même
  await field(page, 'Taille').fill('180');
  await field(page, 'Poids').fill('80');
  await page.getByRole('radio', { name: 'Sèche', exact: true }).check();
  await expect.poll(async () => clean(await result(page).innerText())).toMatch(/1 961 kcal.*Protéines.*192 g.*39 %.*Glucides.*136 g.*28 %.*Lipides.*72 g.*33 %/);
  await button(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^2.100 − 0$/)).toBeVisible();
  await tab(page, 'Progrès');
  await expect(main(page).getByText('Pas encore de pesée'), '« Fermer » ne change rien : pas de pesée').toBeVisible();
  await tab(page, 'Accueil');
  await button(page, /^2.100 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await button(page, 'Utiliser').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  for (const grams of [/^192\s*g$/, /^136\s*g$/, /^72\s*g$/]) await expect(main(page).getByText(grams).first()).toBeVisible();
  await day(page, /^mercredi 23 décembre/);
  await expect(button(page, /^2.100 − 0$/)).toBeVisible();
  for (const grams of [/^150\s*g$/, /^236\s*g$/, /^62\s*g$/]) await expect(main(page).getByText(grams).first()).toBeVisible();
  await tab(page, 'Progrès');
  await expect(main(page).getByText(/^80\s*kg$/).first(), 'C10 : le poids devient la pesée du jour').toBeVisible();
});

test('C8 C20 C21 sport, report puis setup changés aujourd’hui : hier garde son addition', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db);
      await db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Entretien', 2450, 140, 324, 66)");
      const eat = await plate(db);
      await eat(D22, 1500);
      await eat(YESTERDAY, 1590);
      await run(db, YESTERDAY);
      await run(db, TODAY);
    },
  });
  const yesterday = async () => {
    await day(page, /^mercredi 23 décembre/);
    await expect(button(page, /^1.961 − 1.590$/)).toBeVisible();
    await expect(main(page).getByText(/déjà comptée/).first()).toBeVisible();
    await day(page, /^jeudi 24 décembre/);
  };
  await tab(page, 'Réglages');
  await page.getByRole('switch', { name: /report/i }).click();
  await tab(page, 'Accueil');
  await expect(button(page, /^1.961 \+ 200 report − 0$/)).toBeVisible();
  await yesterday();
  await button(page, /^1.961 \+ 200 report − 0$/).click();
  await button(page, /^Setup/).click();
  await page.getByRole('switch', { name: /contient déjà mon sport/ }).first().click();
  await button(page, 'Retour').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^1.961 \+ 510 sport \+ 200 report − 0$/)).toBeVisible();
  await yesterday();
  await button(page, /^1.961 \+ 510 sport \+ 200 report − 0$/).click();
  await button(page, /^Setup/).click();
  await button(page, /^Entretien, 2/).click();
  await button(page, 'Retour').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^2.450 \+ 200 report − 0$/), 'le report ne dépend pas du setup').toBeVisible();
  await yesterday();
  await button(page, /^2.450 \+ 200 report − 0$/).click();
  await button(page, /^Setup/).click();
  await button(page, 'Plus : Sèche').click();
  await button(page, 'Supprimer').click();
  await button(page, 'Supprimer').click();
  await button(page, 'Retour').click();
  await button(page, 'Retour').click();
  await yesterday();
});

test('C21 le report se compte jour après jour, et s’arrête à un jour vide, dépassé ou incomplet', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, START);
      await setRollover(db, 200, START);
      const eat = await plate(db);
      // 18 : reste 361, plafonné. 19 : 2 161 − 2 100 = 61. 20 : 2 022 − 2 100, dépassé. 21 : 1 961 − 1 861 = 100. 22 : incomplet. 23 : vide.
      await eat('2026-12-18', 1600);
      await eat('2026-12-19', 2100);
      await eat('2026-12-20', 2100);
      await eat(D21, 1861);
      await eat(D22, 1000, true);
    },
  });
  const sums: [RegExp, RegExp][] = [
    [/^mercredi 23 décembre/, /^1.961 − 0$/],
    [/^mardi 22 décembre/, /^1.961 \+ 100 report − (au moins )?1.000$/],
    [/^lundi 21 décembre/, /^1.961 − 1.861$/],
  ];
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  for (const [name, sum] of sums) {
    await day(page, name);
    await expect(button(page, sum), `${name}`).toBeVisible();
  }
});

test('C10 C14 C16 l’estimation ne calcule rien hors des bornes, et dit laquelle', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  const birth = page.getByLabel('Date de naissance');
  // Aujourd'hui, 24 décembre 2026 : 14 ans, 15 ans, 100 ans, 101 ans, pas encore né.
  // 15 ans : 1 855 × 1,3771 × 0,8 = 2 044 ; 100 ans : 1 430 × 1,3771 × 0,8 = 1 575.
  for (const [date, kcal] of [['2011-12-25', '?'], ['2011-12-24', '2 044'], ['1926-12-24', '1 575'], ['1925-12-24', '?'], ['2027-01-01', '?']] as const) {
    await birth.fill(date);
    await expect.poll(async () => clean(await result(page).innerText()), date).toContain(`${kcal} kcal`);
    await expect(page.getByText(/^Entre 15 et 100\sans\.$/), date).toHaveCount(kcal === '?' ? 1 : 0);
  }
  await birth.fill('1996-06-15');
  for (const [name, value, back] of [['Poids', '29,9', '80'], ['Poids', '', '80'], ['Taille', '231', '180'], ['Taille', '', '180']] as const) {
    await field(page, name).fill(value);
    await expect(result(page), `${name} ${value}`).toContainText('Il manque');
    await expect(button(page, 'Utiliser')).toBeDisabled();
    await field(page, name).fill(back);
    await expect(button(page, 'Utiliser')).toBeEnabled();
  }
});

test('C3 une cible tapée hors des bornes ne s’enregistre pas sous un autre nombre', async ({ page }) => {
  await openApp(page, { now, seed: (db) => saveTargets(db, { kcal: 2000, protein: 50, carbs: 405, fat: 20 }, D22) });
  await button(page, /^2.000 − 0$/).click();
  await field(page, 'Calories').fill('500');
  await expect(page.getByText(/^500\skcal : il en faut entre 800 et 10\s000\.$/)).toBeVisible();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await field(page, 'Calories').blur();
  await expect(field(page, 'Calories'), 'ce qui est tapé reste').toHaveValue('500');
  await field(page, 'Calories').fill('1800');
  await field(page, 'Protéines').fill('1200');
  await expect(page.getByText(/^1\s200\sg de protéines : 1\s000\sg au plus\.$/)).toBeVisible();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
});

test('C16 une journée de plus de 24 h ne devient pas une cible par « Ajuster »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await field(page, 'Sommeil').fill('20');
  await field(page, 'Sommeil').blur();
  await expect(result(page)).toContainText('Ta journée dépasse de');
  await expect(button(page, 'Utiliser')).toBeDisabled();
  if (await button(page, 'Ajuster').isDisabled()) return;
  await button(page, 'Ajuster').click();
  await expect(button(page, 'Enregistrer'), 'la même journée impossible, un écran plus loin').toBeDisabled();
});

test('C10 S1 un poids que personne n’a tapé ne devient pas une pesée', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) }); // 80 kg le 1er décembre, rien depuis
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Maintien', exact: true }).check();
  await button(page, 'Utiliser').click();
  await button(page, 'Retour').click();
  await tab(page, 'Progrès');
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.'), 'une seule pesée a été faite').toBeVisible();
});

test('C10 S1 « Ajuster » non plus ne pèse pas ; un poids tapé, si', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  const adjust = async () => {
    await button(page, 'Ajuster').click();
    await button(page, 'Enregistrer').click();
    await expect(page.getByRole('heading', { name: 'Estimation' })).toHaveCount(0);
    await button(page, 'Retour').click();
    await tab(page, 'Progrès');
  };
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await adjust();
  await expect(main(page).getByText('Encore une pesée pour tracer la courbe.')).toBeVisible();
  await tab(page, 'Accueil');
  await button(page, /^1.964 − 0$|^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await field(page, 'Poids').fill('79');
  await adjust();
  await expect(main(page).getByText(/^79\s*kg$/).first()).toBeVisible();
});

test('C20 C22 « Refaire l’estimation » part du setup actif, pas de la saisie laissée', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db, 'daily');
      const week: Week = { hours: {}, mets: {}, sports: [{ id: 'run', hours: 3.5, pace: 6 }] };
      await writeWeek(db, week);
      await db.run("UPDATE setup SET estimate = json_set(estimate, '$.nap', ?)", [napOf(week, 'daily')]);
    },
  });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Prise de muscle', exact: true }).check();
  await field(page, 'Protéines').fill('3');
  await button(page, 'Fermer').click();
  await button(page, /^Setup/).click();
  await page.getByRole('switch', { name: /contient déjà mon sport/ }).first().click();
  await button(page, 'Refaire l\'estimation').click();
  await expect(page.getByRole('radio', { name: 'Sèche', exact: true })).toBeChecked();
  await expect(field(page, 'Protéines')).toHaveValue('2,4');
});

test('C11 les compteurs de l’estimation ont tous la même place et la même largeur', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await expect(field(page, 'Sommeil')).toBeVisible();
  const places = await page.getByRole('group').filter({ has: page.getByRole('button', { name: 'Moins' }) }).evaluateAll((all) =>
    all.map((one) => one.getBoundingClientRect()).map(({ left, width }) => `${Math.round(left)} ${Math.round(width)}`));
  expect(places.length).toBeGreaterThan(8);
  expect(new Set(places).size, places.join(' | ')).toBe(1);
});

test('C22 C18 la pesée du jour n’est pas remplacée par un poids essayé avant elle', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await field(page, 'Poids').fill('82');
  await button(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await tab(page, 'Progrès');
  await button(page, 'Peser').first().click();
  await page.getByRole('textbox', { name: 'Poids du jour' }).fill('75');
  await button(page, 'Enregistrer').click();
  await tab(page, 'Accueil');
  await button(page, 'Voir').click();
  await expect.soft(field(page, 'Poids'), '« Ton poids a changé », pour 75 kg').toHaveValue('75');
  await button(page, 'Utiliser').click();
  await tab(page, 'Progrès');
  await expect(main(page).getByText(/^75\s*kg$/).first(), 'la pesée du jour').toBeVisible();
});

test('C22 « Voir » recalcule la cible du setup, pas un autre objectif essayé puis fermé', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db), await weigh(db, TODAY, 74)) });
  await expect(page.getByText('Ton poids a changé : recalculer ta cible ?')).toBeVisible();
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Prise de muscle', exact: true }).check(); // pour voir
  await button(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await button(page, 'Voir').click();
  await expect.soft(page.getByRole('radio', { name: 'Sèche', exact: true })).toBeChecked();
  await button(page, 'Utiliser').click();
  // 74 kg : 1 720 × 1,3771 × 0,8 = 1 895.
  await expect(button(page, /^1.895 − 0$/), 'Sèche reste une sèche').toBeVisible();
});

test('C22 un poids changé : « Voir » mène au bon calcul, « Utiliser » fait taire la proposition et ne change pas hier', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db), await weigh(db, TODAY, 76)) });
  // 76 kg : bmr 1 740, × 1,377 = 2 395,8, −20 % : 1 917. 44 kcal d'écart : rien.
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  await expect(page.getByText('Ton poids a changé')).toHaveCount(0);
  await tab(page, 'Progrès');
  await button(page, 'Peser').first().click();
  await page.getByRole('textbox', { name: 'Poids du jour' }).fill('75'); // 1 730 × 1,3771 × 0,8 = 1 906 : 55 d'écart
  await button(page, 'Enregistrer').click();
  await tab(page, 'Accueil');
  await expect(page.getByText('Ton poids a changé : recalculer ta cible ?')).toBeVisible();
  await button(page, 'Voir').click();
  await expect(field(page, 'Poids')).toHaveValue('75');
  await expect(result(page)).toContainText(/1\s906/);
  await button(page, 'Utiliser').click();
  await expect(button(page, /^1.906 − 0$/)).toBeVisible();
  await expect(page.getByText('Ton poids a changé')).toHaveCount(0);
  await day(page, /^mercredi 23 décembre/);
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
});

test('C9 deux touchers rapides sur « Utiliser » ne créent qu’un setup', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, /^Setup/).click();
  await page.getByRole('list', { name: 'Objectifs' }).getByRole('button', { name: /^Maintien/ }).click();
  await button(page, 'Utiliser').dblclick();
  const rows = page.getByRole('list', { name: 'Setups' }).getByRole('listitem');
  await expect(rows.first()).toContainText(/Maintien\s*Actif/);
  await expect(rows).toHaveCount(2);
});

test('C4 C8 minuit passe pendant l’estimation : « Utiliser » ne réécrit pas la cible d’hier', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T23:58`, seed: (db) => profile(db).then(() => {}) });
  await button(page, /^1.961 − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Maintien', exact: true }).check();
  await page.clock.fastForward('05:00');
  await button(page, 'Utiliser').click();
  await button(page, 'Retour').click();
  await page.reload();
  await expect(button(page, /^2.451 − 0$/)).toBeVisible();
  await day(page, /^jeudi 24 décembre/);
  await expect(button(page, /^1.961 − 0$/), 'le 24 est un jour passé').toBeVisible();
});

test('C4 C21 minuit passe dans Réglages : le report allumé ne change pas hier', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T23:58`,
    seed: async (db) => {
      await profile(db);
      await (await plate(db))(YESTERDAY, 1590);
    },
  });
  await tab(page, 'Réglages');
  await expect(page.getByRole('switch', { name: /report/i })).toBeVisible();
  await page.clock.fastForward('05:00');
  await page.getByRole('switch', { name: /report/i }).click();
  await expect(field(page, 'Plafond')).toBeVisible();
  await page.reload();
  await day(page, /^jeudi 24 décembre/);
  await expect(button(page, /^1.961 − 0$/), 'le 24 est un jour passé').toBeVisible();
});

test('C4 Cibles ouverte depuis un jour passé dit qu’elle vaut dès aujourd’hui', async ({ page }) => {
  await openApp(page, { now, seed: (db) => saveTargets(db, CUT, D22) });
  await day(page, /^mercredi 23 décembre/);
  await button(page, /^1.961 − 0$/).click();
  await field(page, 'Calories').fill('2200');
  await expect.soft(page.getByRole('region', { name: 'Cibles' })).toContainText(/aujourd'hui/i, { timeout: 1500 });
  await checkScreen(page, 'cibles-jour-passe');
  await button(page, 'Enregistrer').click();
  await expect(button(page, /^1.961 − 0$/)).toBeVisible(); // hier, inchangé
});

test('C20 setup fait à la main : la séance entre en entier ; estimé, selon l’écart du nouvel objectif, sans les sports de la semaine', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db, 'included', START);
      const { lastId } = await db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Vacances', 2450, 140, 324, 66)");
      await db.run("UPDATE setup SET sport_mode = 'daily' WHERE id = ?", [lastId]);
      await writeWeek(db, { hours: {}, mets: {}, sports: [{ id: 'run', hours: 3.5, pace: 6 }] });
      await run(db, TODAY);
      await run(db, YESTERDAY);
    },
  });
  await button(page, /^1.961 − 0$/).click();
  await button(page, /^Setup/).click();
  await button(page, /^Vacances, 2/).click();
  await button(page, 'Retour').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^2.450 \+ 638 sport − 0$/)).toBeVisible();
  await button(page, /^2.450 \+ 638 sport − 0$/).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Prise de muscle', exact: true }).check();
  // 1 780 × 33,05 ÷ 24 × 1,1 = 2 696 ; P 144, L 88, G (2 696 − 576 − 792) ÷ 4 = 332. Séance : 1,1 × 637,83 = 702.
  await expect.poll(async () => clean(await result(page).innerText())).toMatch(/2 696 kcal.*144 g.*332 g.*88 g/);
  await button(page, 'Utiliser').click();
  await button(page, 'Retour').click();
  await expect(button(page, /^2.696 \+ 702 sport − 0$/)).toBeVisible();
  await day(page, /^mercredi 23 décembre/);
  await expect(button(page, /^1.961 − 0$/)).toBeVisible();
  await expect(main(page).getByText(/déjà comptée/).first()).toBeVisible();
});

test('C17 C22 cible au plancher : la pesée suivante propose le nouveau plancher', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      // Cas 7 : 1 657 calculés, 1 718 au repos. À 80 kg : 10 × 80 + 6,25 × 178 − 250 + 5 = 1 667,5, donc 1 668 ; P 192, L 72, G 63.
      await writeBody(db, { sex: 'male', birth: '1976-01-01', height: 178, body_fat: null, formula: 'mifflin' });
      await weigh(db, YESTERDAY, 85);
      await writeWeek(db, { hours: { sleep: 8.5, personal: 0.5, meals: 1.5, work: 9, commute: 1, 'walk-day': 0.25, domestic: 0.25 }, mets: {}, sports: [] });
    },
  });
  await button(page, 'Choisir mes cibles').click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('radio', { name: 'Sèche agressive', exact: true }).check();
  await button(page, /^Utiliser 1.718$/).click();
  await button(page, 'Retour').click();
  await expect(button(page, /^1.718 − 0$/)).toBeVisible();
  await expect(page.getByText('Ton poids a changé')).toHaveCount(0);
  await tab(page, 'Progrès');
  await button(page, 'Peser').first().click();
  await page.getByRole('textbox', { name: 'Poids du jour' }).fill('80');
  await button(page, 'Enregistrer').click();
  await tab(page, 'Accueil');
  await button(page, 'Voir').click();
  await expect.poll(async () => clean(await result(page).innerText())).toMatch(/1 668 kcal.*192 g.*63 g.*72 g/);
  await button(page, /^Utiliser 1.668$/).click();
  await expect(button(page, /^1.668 − 0$/)).toBeVisible();
});
