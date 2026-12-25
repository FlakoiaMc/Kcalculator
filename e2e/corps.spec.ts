import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import { chooseGoal, setGoalFat, setGoalWeight, weigh, writeBody } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** « Corps », la seconde vue d'Analyse : l'IMC situé (S24), la masse grasse et l'objectif (S25). */
const TODAY = '2026-12-24';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const main = (page: Page) => page.getByRole('main');
const pesees = (page: Page) => page.getByRole('region', { name: 'Pesées' });
const pick = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).check({ force: true });
const card = (page: Page, name: string) => main(page).locator('[class*=half]').filter({ has: page.getByRole('heading', { name, exact: true }) });
const toBody = async (page: Page) => {
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await pick(page, 'Corps');
  await expect(card(page, 'IMC')).toBeVisible();
};
const open = async (page: Page, seed: (db: Db) => Promise<unknown> = async () => {}) => {
  await openApp(page, { now: `${TODAY}T18:30`, seed: async (db) => void (await seed(db)) });
  await toBody(page);
};
const man = (db: Db, height: number | null = 180) => writeBody(db, { sex: 'male', birth: '1996-06-15', height, body_fat: null, formula: 'mifflin' });

/** Un mois de vie, dont une pesée sur deux porte une masse grasse : de 21,4 à 18,7 %. */
async function life(db: Db) {
  await month(db);
  for (let i = 0; i <= 6; i++) await weigh(db, addDays(TODAY, -84 + 14 * i), Math.round((84.6 - 0.7 * i) * 10) / 10, Math.round((21.4 - 0.45 * i) * 10) / 10);
  await setGoalWeight(db, 76);
}
/** Trois mesures en un mois, et l'objectif en masse grasse. */
async function fat(db: Db) {
  await man(db);
  await weigh(db, '2026-11-24', 82, 20.7);
  await weigh(db, '2026-12-10', 81);
  await weigh(db, '2026-12-17', 80.6, 19.4);
  await weigh(db, TODAY, 80, 18.7);
  await setGoalWeight(db, 76);
  await setGoalFat(db, 15);
  await chooseGoal(db, 'body_fat');
}

test('S24 180 cm, 85 kg : 26,2, le repère en sauge et en kilos, un point au-delà, « 4 kg au-dessus »', async ({ page }) => {
  await open(page, async (db) => (await man(db), await weigh(db, TODAY, 85)));
  const bmi = card(page, 'IMC');
  await expect(bmi).toContainText(/^IMC26,2/);
  await expect(bmi.getByText(/^Repère : de 18,5 à 25, soit de 60 à 81\skg$/)).toBeVisible();
  await expect(bmi.getByText(/^4\skg au-dessus$/)).toBeVisible();
  await expect(bmi.getByText("L'IMC ne distingue pas le muscle de la graisse.")).toBeVisible();
  // Sur l'échelle, de 15 à 35 : le repère de 18,5 à 25, le point à 26,2.
  const box = async (name: string) => (await bmi.locator(`[class*=${name}]`).boundingBox())!;
  const [track, range, here] = [await box('track'), await box('range'), await box('here')];
  const at = (x: number) => 15 + (20 * (x - track.x)) / track.width;
  expect(at(range.x)).toBeCloseTo(18.5, 1);
  expect(at(range.x + range.width)).toBeCloseTo(25, 1);
  expect(at(here.x + here.width / 2)).toBeCloseTo(26.2, 1);
  await expect(bmi.locator('[class*=range]'), 'en sauge').toHaveCSS('background-color', 'rgb(159, 174, 94)');
  await checkScreen(page, 'corps-au-dessus');
});

test('S24 dans le repère, en dessous, et au bord de l’échelle quand il en sort ; jamais un adjectif', async ({ page }) => {
  for (const [kg, shown, said] of [[80, '24,7', 'Dans le repère'], [58, '17,9', '2 kg en dessous'], [130, '40,1', '49 kg au-dessus']] as const) {
    await page.goto('about:blank');
    await open(page, async (db) => (await man(db), await weigh(db, TODAY, kg)));
    const bmi = card(page, 'IMC');
    await expect(bmi).toContainText(shown);
    await expect(bmi).toContainText(new RegExp(said.replaceAll(' ', '\\s')));
    await expect(bmi).not.toContainText(/surpoids|obés|maigreur|normal|trop/i);
    const [track, here] = [(await bmi.locator('[class*=track]').boundingBox())!, (await bmi.locator('[class*=here]').boundingBox())!];
    if (kg === 130) expect(here.x + here.width / 2).toBeCloseTo(track.x + track.width, 0);
  }
});

test('S24 sans taille ou sans poids : « ? », ce qui manque, et « Compléter » ouvre l’estimation', async ({ page }) => {
  await open(page, async (db) => (await man(db, null), await weigh(db, TODAY, 80)));
  const bmi = card(page, 'IMC');
  await expect(bmi).toContainText(/^IMC\?/);
  await expect(bmi).toContainText('Il manque : taille.');
  await expect(bmi.locator('[class*=here]'), 'aucun point').toHaveCount(0);
  await bmi.getByRole('button', { name: 'Compléter' }).click();
  await page.getByRole('textbox', { name: 'Taille' }).fill('180');
  await button(page, 'Retour').click();
  await expect(bmi).toContainText(/^IMC24,7/);
  await bmi.getByRole('button', { name: /^Taille : 180\scm, modifier$/ }).click();
  await expect(page.getByRole('textbox', { name: 'Taille' })).toHaveValue('180');
});

test('S25 S1 une masse grasse se note sous le poids, sans geste de plus ; vide, elle reste inconnue', async ({ page }) => {
  await open(page, async (db) => (await man(db), await weigh(db, '2026-12-20', 80.4, 18.9)));
  await button(page, 'Peser').click();
  const form = page.getByRole('dialog', { name: 'Peser' });
  const field = form.getByRole('textbox', { name: 'Masse grasse' });
  await expect(form.getByRole('textbox', { name: 'Poids du jour' }), 'le clavier reste au poids').toBeFocused();
  await expect(field, 'celle d’un autre jour n’est pas une mesure d’aujourd’hui').toHaveValue('');
  await checkScreen(page, 'corps-peser');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(/^80,4\skg notés\.$/)).toBeVisible();
  await pick(page, 'Masse grasse');
  await expect(card(page, 'Masse grasse'), 'la dernière mesurée').toContainText(/18,9\s%dimanche 20 décembre/i);

  await button(page, 'Peser').click();
  for (const wrong of ['0', '2,9', '61']) {
    await field.fill(wrong);
    await expect(form.getByText(/^Entre 3 et 60\s%\.$/)).toBeVisible();
    await expect(form.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  }
  await field.fill('18,74');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(/^80,4\skg et 18,7\s% notés\.$/)).toBeVisible();
  await expect(card(page, 'Masse grasse')).toContainText(/18,7\s%Aujourd'hui/);

  await button(page, 'Peser').click();
  await expect(field, 'celle du jour se voit, et reste').toHaveValue('18,7');
  await page.keyboard.type('80,1');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(card(page, 'Masse grasse')).toContainText(/18,7\s%Aujourd'hui/);
  await button(page, 'Annuler').click();
  await pick(page, 'Poids');
  await expect(card(page, 'Poids')).toContainText(/80,4\skg/);
});

test('S25 « Corps » bascule entre « Poids » et « Masse grasse » : même courbe, mêmes périodes, variations en points, même chemin', async ({ page }) => {
  await open(page, fat);
  await expect(page.getByRole('radio', { name: 'Masse grasse', exact: true }), 'l’objectif est en masse grasse').toBeChecked();
  const measured = card(page, 'Masse grasse');
  await expect(measured).toContainText(/18,7\s%Aujourd'hui65\skg de masse maigre/);
  await expect(measured).toContainText(/soit 76,5\skg si ton muscle ne bouge pas/);
  await expect(measured.getByRole('button', { name: /^Visé : 15\s%$/ })).toBeVisible();
  const table = page.getByRole('table', { name: 'Masse grasse' });
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table.getByRole('row', { name: /^jeudi 17 décembre 19,4\s%$/ })).toBeAttached();
  await expect(main(page).getByText(/^35\s% du chemin$/), 'de 20,7 à 15').toBeVisible();
  await expect(main(page).getByText(/^Masse grasse visée : 15\s%$/)).toBeVisible();
  await expect(button(page, /^Variations/)).toHaveText(/7\sjours −0,7\spoint 30\sjours −2\spoints 90\sjours \?\spoints Depuis le début −2\spoints/);
  await page.locator('[class*=plot]').first().click({ position: { x: 4, y: 60 } });
  await expect(page.locator('[class*=bubble]')).toHaveText(/^20,7\s%mardi 24 novembre$/);
  await checkScreen(page, 'corps-graisse');

  await pick(page, 'Poids');
  const weight = card(page, 'Poids');
  await expect(weight).toContainText(/80\skgAujourd'hui/);
  await expect(weight.getByRole('button', { name: /^Visé : 15\s% de masse grasse$/ }), 'le poids visé ne se montre plus').toBeVisible();
  await expect(weight.locator('[class*=line]')).toHaveCount(0);
  await expect(main(page).getByText(/du chemin/)).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Poids' }).getByRole('row')).toHaveCount(5);
  await checkScreen(page, 'corps-poids-autre-but');
});

test('S25 sans assez de mesures, la carte est là et dit quoi faire', async ({ page }) => {
  await open(page, async (db) => (await man(db), await weigh(db, '2026-12-20', 80.4), await weigh(db, '2026-12-22', 80.2)));
  await pick(page, 'Masse grasse');
  await expect(card(page, 'Masse grasse')).toContainText(/\?\s%Pas encore mesurée/);
  await expect(main(page).getByRole('heading', { name: 'Courbe de masse grasse' })).toBeVisible();
  await expect(main(page).getByText('La courbe se trace dès deux mesures. Ta masse grasse se note avec ton poids.')).toBeVisible();
  await checkScreen(page, 'corps-graisse-vide');
  await button(page, 'Peser').click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Masse grasse' }).fill('19');
  await button(page, 'Enregistrer').click();
  await expect(main(page).getByText('Encore une mesure pour tracer la courbe.')).toBeVisible();
  await button(page, 'Ajouter une pesée passée').click();
  await expect(pesees(page)).toBeVisible();
});

test('S25 l’objectif se choisit dans Pesées et depuis « Corps » ; l’un remplace l’autre sans effacer sa valeur', async ({ page }) => {
  await open(page, async (db) => (await man(db), await weigh(db, '2026-12-01', 82, 20), await weigh(db, TODAY, 80, 18.7)));
  await pick(page, 'Masse grasse');
  await button(page, 'Choisir une masse grasse visée').click();
  const goal = pesees(page).getByRole('textbox', { name: 'Masse grasse visée' });
  await goal.fill('15');
  await goal.blur();
  await expect(pesees(page).getByText(/^15\s%, soit 76,5\skg si ton muscle ne bouge pas\.$/)).toBeVisible();
  await checkScreen(page, 'corps-objectif');
  await pesees(page).getByRole('radio', { name: 'Poids', exact: true }).check({ force: true });
  await pesees(page).getByRole('textbox', { name: 'Poids visé' }).fill('76');
  await button(page, 'Retour').click();
  await pick(page, 'Poids');
  await card(page, 'Poids').getByRole('button', { name: /^Visé : 76\skg$/ }).click();
  await pesees(page).getByRole('radio', { name: 'Masse grasse', exact: true }).check({ force: true });
  await expect(goal, 'gardée').toHaveValue('15');
  await button(page, 'Retour').click();
  await page.reload();
  await toBody(page);
  await expect(page.getByRole('radio', { name: 'Masse grasse', exact: true }), 'la vue s’ouvre sur elle').toBeChecked();
  await expect(card(page, 'Masse grasse').getByRole('button', { name: /^Visé : 15\s%$/ })).toBeVisible();
});

test('S25 S13 dans Pesées : corriger, déplacer, supprimer ; « Annuler » rend la masse grasse aussi', async ({ page }) => {
  await open(page, fat);
  await button(page, /^Visé/).click();
  const row = (day: string) => pesees(page).getByRole('button', { name: new RegExp(`^${day}`) });
  const field = pesees(page).getByRole('dialog').getByRole('textbox', { name: 'Masse grasse' });
  await expect(pesees(page)).toContainText(/80\skg.*18,7\s% de masse grasse.*−2\skg depuis le 24\snov\./i);
  await expect(row('Jeudi 17 décembre')).toHaveText(/80,6\s*kg −0,4\s*kg 19,4\s*% de masse grasse/);
  await expect(row('Jeudi 10 décembre')).not.toContainText('%');
  await button(page, /^Jeudi 17 décembre/).click();
  await expect(field).toHaveValue('19,4');
  await checkScreen(page, 'corps-corriger');
  await field.fill('');
  await button(page, 'Enregistrer').click();
  await expect(row('Jeudi 17 décembre'), 'vidée : inconnue').not.toContainText('%');
  await button(page, 'Annuler').click();
  await expect(row('Jeudi 17 décembre')).toContainText(/19,4\s% de masse grasse/);

  await button(page, /^Jeudi 17 décembre/).click();
  await button(page, /^Date, /).click();
  await button(page, /vendredi 18 décembre/).click();
  await expect(field, 'elle suit sa pesée').toHaveValue('19,4');
  await button(page, 'Enregistrer').click();
  await expect(row('Vendredi 18 décembre')).toContainText(/19,4\s% de masse grasse/);
  await expect(row('Jeudi 17 décembre')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(row('Jeudi 17 décembre')).toContainText(/19,4\s% de masse grasse/);

  await button(page, 'Plus : Jeudi 17 décembre').click();
  await button(page, 'Supprimer').click();
  await expect(row('Jeudi 17 décembre')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(row('Jeudi 17 décembre')).toContainText(/19,4\s% de masse grasse/);
});

test('S25 D4 une masse grasse tapée, l’appli fermée, se retrouve ; quittée exprès, elle ne revient pas', async ({ page }) => {
  await open(page, (db) => weigh(db, '2026-12-20', 80));
  const field = page.getByRole('dialog', { name: 'Peser' }).getByRole('textbox', { name: 'Masse grasse' });
  await button(page, 'Peser').click();
  await field.fill('18,2');
  await page.waitForTimeout(400);
  await page.reload();
  await toBody(page);
  await button(page, 'Peser').click();
  await expect(field).toHaveValue('18,2');
  await button(page, 'Fermer').click();
  await button(page, 'Peser').click();
  await expect(field).toHaveValue('');
});

test('S25 C10 la dernière masse grasse mesurée est proposée dans l’estimation, et Katch-McArdle s’en sert', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T12:30`,
    seed: async (db) => {
      await writeBody(db, { sex: 'male', birth: '1996-01-01', height: 180, body_fat: 25, formula: 'katch' });
      await weigh(db, '2026-12-20', 80, 18.7);
      await weigh(db, '2026-12-10', 81, 20);
      await writeState(db, 'draft.estimator', { value: null, layers: [{ id: 1, kind: 'screen', screen: { name: 'estimate', goal: 'maintenance' } }], day: TODAY, leftOn: TODAY });
    },
  });
  const field = page.getByRole('textbox', { name: 'Masse grasse', exact: true });
  await expect(field).toHaveValue('18,7');
  await button(page, 'Voir le calcul').click();
  await expect(page.getByRole('region', { name: 'Estimation' })).toContainText(/370 \+ 21,6 × 80\skg × \(1 − 18,7 ÷ 100\)/);
  // Tapée ici, elle vaut jusqu'à la prochaine mesure.
  await field.fill('17');
  await page.waitForTimeout(300);
  await button(page, 'Fermer').click();
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await button(page, /^Mon corps/).click();
  await expect(field).toHaveValue('17');
});

test('S24 S25 trois mois de mesures : l’écran, dans ses deux vues', async ({ page }) => {
  await open(page, life);
  await checkScreen(page, 'corps-plein');
  await pick(page, 'Masse grasse');
  await main(page).getByRole('heading', { name: 'Courbe de masse grasse' }).evaluate((el) => el.scrollIntoView());
  await checkScreen(page, 'corps-plein-graisse');
  await button(page, /^Variations/).click();
  await checkScreen(page, 'corps-pesees');
});
