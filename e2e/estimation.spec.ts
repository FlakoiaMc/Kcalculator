import { expect, test, type Page } from '@playwright/test';
import type { GoalId } from '../src/core/activities.ts';
import type { Body } from '../src/core/estimate.ts';
import { readBody, readWeek, weigh, writeBody, writeWeek } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const TODAY = '2026-12-24';
const MAN: Body = { sex: 'male', birth: '1996-01-01', height: 180, body_fat: null, formula: 'mifflin' };

/** Un brouillon rouvre l'écran (D4) : l'essai ne dépend ni de Cibles, ni de Setups. */
const open = async (page: Page, { goal = 'cut', seed }: { goal?: GoalId | null; seed?: (db: Db) => Promise<unknown> } = {}) => {
  await openApp(page, {
    now: `${TODAY}T12:30`,
    seed: async (db) => {
      await seed?.(db);
      const layers = [{ id: 1, kind: 'screen', screen: { name: 'estimate', ...(goal && { goal }) } }];
      await writeState(db, 'draft.estimator', { value: null, layers, day: TODAY, leftOn: TODAY });
    },
  });
  await expect(result(page)).toBeVisible();
};
const known = async (db: Db) => {
  await writeBody(db, MAN);
  await weigh(db, '2026-12-20', 80);
};
/** Cas 7 de golden.json : une cible sous le métabolisme de base. */
const caseSeven = async (db: Db) => {
  await writeBody(db, { ...MAN, birth: '1976-01-01', height: 178 });
  await weigh(db, '2026-12-20', 85);
  const hours = { sleep: 8.5, personal: 0.5, meals: 1.5, work: 9, commute: 1, 'walk-day': 0.25, domestic: 0.25 };
  await writeWeek(db, { hours, mets: {}, sports: [] });
};

const result = (page: Page) => page.getByRole('group', { name: 'Résultat' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const plus = (page: Page, group: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name: 'Plus', exact: true });
/** Les espaces fines et insécables se lisent comme des espaces. */
const shows = (page: Page, ...texts: string[]) =>
  Promise.all(texts.map((text) => expect(result(page)).toContainText(new RegExp(text.replace(/[+?.*()]/g, '\\$&').replaceAll(' ', '\\s')))));

test('C10 C15 un corps vide dit ce qui manque ; rempli, le résultat paraît et suit chaque frappe', async ({ page }) => {
  await open(page, { seed: (db) => saveTargets(db, { kcal: 2100, protein: 150, carbs: 236, fat: 62 }, '2026-12-23') });
  await shows(page, 'Il manque : sexe, date de naissance, taille, poids.', 'Cible actuelle : 2 100 kcal');
  await expect(button(page, 'Utiliser')).toBeDisabled();
  await checkScreen(page, 'estimation-vide');
  await radio(page, 'Homme').check();
  await page.getByLabel('Date de naissance').fill('1996-01-01');
  await shows(page, 'Il manque : taille, poids.');
  await field(page, 'Taille').fill('300');
  await expect(page.getByText(/Entre 120 et 230\scm\./)).toBeVisible();
  await shows(page, 'Il manque : taille, poids.');
  await field(page, 'Taille').fill('180');
  await field(page, 'Poids').fill('80');
  await shows(page, '1 961 kcal', 'Protéines 192 g · 39 %', 'Glucides 136 g · 28 %', 'Lipides 72 g · 33 %', 'Cible actuelle : 2 100 kcal');
  await expect(button(page, 'Utiliser')).toBeEnabled();
  await field(page, 'Poids').fill('90');
  await shows(page, 'Protéines 216 g');
});

test('C10 Katch-McArdle demande une masse grasse', async ({ page }) => {
  await open(page, { seed: known });
  await shows(page, '1 961 kcal');
  await radio(page, 'Katch-McArdle').check();
  await shows(page, 'Il manque : masse grasse.');
  await field(page, 'Masse grasse').fill('15');
  await expect(button(page, 'Utiliser')).toBeEnabled();
});

test('C11 C16 les loisirs sont le reste de la journée ; au-delà de 24 h, « Utiliser » est grisé', async ({ page }) => {
  await open(page, { seed: known });
  const leisure = page.getByRole('listitem').filter({ hasText: 'Loisirs' });
  await expect(leisure).toContainText(/3\sh/);
  await plus(page, 'Sommeil').click();
  await expect(leisure).toContainText(/2,75\sh/);
  await field(page, 'Sommeil').fill('8,1');
  await field(page, 'Sommeil').blur();
  await expect(field(page, 'Sommeil')).toHaveValue('8');
  await field(page, 'Sommeil').fill('13');
  await field(page, 'Sommeil').blur();
  await expect(leisure).toContainText(/0\sh/);
  await shows(page, 'Ta journée dépasse de 2 h.');
  await expect(button(page, 'Utiliser')).toBeDisabled();
  await checkScreen(page, 'estimation-24h');
});

test('C11 les MET se modifient sous « Avancé »', async ({ page }) => {
  await open(page, { seed: known });
  await expect(page.getByText('MET', { exact: true })).toHaveCount(0);
  await button(page, 'Avancé').click();
  const met = page.getByRole('listitem').filter({ hasText: 'MET' }).filter({ hasText: 'Travail' }).getByRole('textbox');
  await expect(met).toHaveValue('1,3');
  await met.fill('2,3');
  await shows(page, '2 436 kcal');
});

test('C12 un sport se cherche, s’ajoute avec son allure, compte dans le résultat et se retire', async ({ page }) => {
  await open(page, { seed: known });
  const search = page.getByRole('searchbox', { name: 'Ajouter un sport' });
  await search.fill('footing');
  await page.getByRole('button', { name: /^Course à pied/ }).click();
  await expect(search).toHaveValue('');
  await shows(page, '2 034 kcal');
  const pace = page.getByRole('textbox', { name: 'Allure, minutes par km' });
  await expect(pace).toHaveValue('6:00');
  await pace.fill('500');
  await pace.blur();
  await expect(pace).toHaveValue('5:00');
  await pace.fill('1:00'); // hors bornes : rien ne change
  await pace.blur();
  await expect(pace).toHaveValue('5:00');
  await plus(page, 'Course à pied, heures par semaine').click();
  await checkScreen(page, 'estimation-sport');
  await button(page, 'Plus : Course à pied').click();
  await button(page, 'Supprimer').last().click();
  await shows(page, '1 961 kcal');
});

test('C14 l’objectif règle les g/kg ; réglés à la main ils restent, « Valeurs conseillées » les remet', async ({ page }) => {
  await open(page, { seed: known });
  await expect(field(page, 'Protéines')).toHaveValue('2,4');
  await expect(radio(page, 'Sèche')).toHaveAccessibleDescription(/^−20\s%$/);
  await radio(page, 'Sèche').evaluate((goal) => goal.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'estimation-objectifs');
  await radio(page, 'Maintien').check();
  await expect(field(page, 'Protéines')).toHaveValue('1,8');
  await plus(page, 'Protéines').click();
  await plus(page, 'Lipides').click();
  await expect(field(page, 'Protéines')).toHaveValue('1,9');
  await expect(field(page, 'Lipides')).toHaveValue('1,15');
  await radio(page, 'Sèche').check();
  await expect(field(page, 'Protéines')).toHaveValue('1,9');
  await button(page, 'Valeurs conseillées').click();
  await expect(field(page, 'Protéines')).toHaveValue('2,4');
  await expect(field(page, 'Lipides')).toHaveValue('0,9');
  await expect(button(page, 'Valeurs conseillées')).toHaveCount(0);
});

test('C17 sous le métabolisme de base, la phrase s’affiche et deux boutons remplacent « Utiliser »', async ({ page }) => {
  await open(page, { goal: 'cut-aggressive', seed: caseSeven });
  await shows(page, "1 657 kcal, c'est moins que ce que ton corps dépense au repos : 1 718 kcal.", 'Protéines 204 g', 'Glucides 52 g', 'Lipides 77 g');
  await expect(button(page, 'Utiliser')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Utiliser 1\s718$/ })).toBeEnabled();
  await checkScreen(page, 'estimation-plancher');
  await page.getByRole('button', { name: /^Garder 1\s657$/ }).click();
  await expect(page.getByRole('heading', { name: 'Estimation' })).toHaveCount(0);
  await expect(page.getByText(/1\s657/).first()).toBeVisible(); // l'accueil porte la nouvelle cible
});

test('C16 C2 protéines et lipides au-dessus des calories : l’excès se dit, « Utiliser » est grisé', async ({ page }) => {
  await open(page, { goal: 'cut-aggressive', seed: known });
  await field(page, 'Protéines').fill('3,2');
  await field(page, 'Lipides').fill('1,8');
  await shows(page, 'de trop : retire');
  await expect(button(page, 'Utiliser')).toBeDisabled();
});

test('C19 « Voir le calcul » déroule chaque étape avec ses nombres', async ({ page }) => {
  await open(page, { seed: known });
  await expect(page.getByText('Calcul à 12 % près. Il ne remplace pas un avis médical.')).toBeVisible();
  await button(page, 'Voir le calcul').click();
  const said = (await page.getByRole('region', { name: 'Estimation' }).innerText()).replace(/\s+/g, ' ');
  for (const step of [
    '10 × 80 kg + 6,25 × 180 cm − 5 × 30 ans + 5 = 1 780 kcal',
    'Sommeil : 8 h × 1',
    '1 780 × 1,377 = 2 451 kcal',
    'entre 2 157 et 2 745 kcal',
    'Sèche, −20 % : 1 961 kcal',
    '80 kg × 2,4 = 192 g',
    '80 kg × 0,9 = 72 g',
    '(1 961 − 4 × 192 − 9 × 72) ÷ 4 = 136 g',
  ])
    expect(said).toContain(step);
  await page.getByText('1. Au repos').evaluate((title) => title.scrollIntoView({ block: 'start' }));
  await checkScreen(page, 'estimation-calcul');
});

test('C18 « Utiliser » active la cible et ferme ; « Ajuster » ouvre Cibles avec ces nombres', async ({ page }) => {
  await open(page, { seed: known });
  await button(page, 'Ajuster').click();
  await expect(page.getByRole('heading', { name: 'Cibles' })).toBeVisible();
  await expect(field(page, 'Calories')).toHaveValue(/^1\s961$/);
  await button(page, 'Retour').click();
  await button(page, 'Utiliser').click();
  await expect(page.getByRole('heading', { name: 'Estimation' })).toHaveCount(0);
  await expect(page.getByText(/1\s961/).first()).toBeVisible();
});

test('C18 D4 fermée ou interrompue, l’estimation garde la saisie et ne touche pas à la cible', async ({ page }) => {
  await open(page, {
    goal: null,
    seed: async (db) => {
      await known(db);
      expect([(await readBody(db)).height, (await readWeek(db)).sports]).toEqual([180, []]);
    },
  });
  await shows(page, '2 451 kcal'); // Maintien, sans objectif choisi
  await radio(page, 'Prise de muscle').check();
  await field(page, 'Taille').fill('190');
  await field(page, 'Poids').fill('82');
  await page.waitForTimeout(500); // le temps de l'écrire
  await page.reload();
  await expect(field(page, 'Poids')).toHaveValue('82');
  await expect(field(page, 'Taille')).toHaveValue('190');
  await expect(page.getByRole('radio', { name: 'Prise de muscle' })).toBeChecked();
  await button(page, 'Fermer').click();
  await expect(page.getByText('Choisir mes cibles')).toBeVisible();
  await button(page, 'Choisir mes cibles').click();
  await button(page, 'Estimer mes calories').click();
  await expect(field(page, 'Poids')).toHaveValue('82');
  await expect(page.getByRole('radio', { name: 'Prise de muscle' })).toBeChecked();
});

test('C9 ouverte depuis un objectif de Setups, « Utiliser » crée un setup à son nom et l’active', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T12:30`,
    seed: async (db) => {
      await known(db);
      await saveTargets(db, { kcal: 2100, protein: 150, carbs: 236, fat: 62 }, '2026-12-23');
      const screens = [{ name: 'setups' }, { name: 'estimate', goal: 'cut', forNew: true }];
      const layers = screens.map((screen, i) => ({ id: i + 1, kind: 'screen', screen }));
      await writeState(db, 'draft.estimator', { value: null, layers, day: TODAY, leftOn: TODAY });
    },
  });
  await shows(page, '1 961 kcal');
  await button(page, 'Utiliser').click();
  const setups = page.getByRole('region', { name: 'Setups' });
  await expect(setups.getByRole('listitem').filter({ hasText: 'actif' })).toContainText(/Sèche/);
  await expect(setups.getByText('Mes cibles')).toBeVisible();
});

test('C25 « J’allaite » : l’âge de l’enfant règle ce qui s’ajoute, le déficit épargne le lait, et tout se garde', async ({ page }) => {
  await open(page, { goal: 'maintenance', seed: known });
  await expect(page.getByRole('switch', { name: "J'allaite" })).toHaveCount(0); // un homme
  await radio(page, 'Femme').check();
  const before = Number((await result(page).innerText()).match(/([\d\s]+)\skcal|^([\d\s]+)/)![0].replace(/\D/g, ''));
  await page.getByRole('switch', { name: "J'allaite" }).click();
  await shows(page, "Il manque : naissance de l'enfant.");
  await page.getByLabel("Naissance de l'enfant").fill('2016-10-20');
  await expect(page.getByText(/Entre 0 et 48\smois\./)).toBeVisible();
  await page.getByLabel("Naissance de l'enfant").fill('2026-10-20');
  await expect(page.getByText(/^\+\s490\skcal par jour, pour un enfant de 2\smois : l'énergie du lait/)).toBeVisible();
  const kcal = (x: number) => `${Math.floor(x / 1000)} ${String(x % 1000).padStart(3, '0')} kcal`;
  await shows(page, kcal(before + 490));
  await checkScreen(page, 'estimation-allaitement');
  await button(page, 'Voir le calcul').click();
  await expect(page.getByText(/^Allaitement, enfant de 2\smois : \+ 490\s=/)).toBeVisible();
  await radio(page, 'Sèche').check();
  await expect(page.getByText(/Le déficit ne porte pas sur le lait\. .* ta sage-femme ou ton médecin\./)).toBeVisible();
  await radio(page, 'Maintien').check();
  await page.getByRole('switch', { name: 'Aussi du lait infantile' }).click();
  await shows(page, kcal(before + 245));
  await page.getByRole('switch', { name: 'Aussi du lait infantile' }).click();
  await button(page, 'Utiliser').click();
  await expect(page.getByText(new RegExp(`^Cible : ${kcal(before + 490).replaceAll(' ', '\\s')} par jour\\.`))).toBeVisible();
});

test('C22 C25 l’enfant a grandi : l’accueil propose de recalculer, et « Voir » mène à l’estimation à jour', async ({ page }) => {
  const mother: Body = { ...MAN, sex: 'female', nursing: { birth: '2026-10-20', mixed: false } };
  await open(page, { goal: 'maintenance', seed: async (db) => (await writeBody(db, mother), weigh(db, '2026-12-20', 65)) });
  await button(page, 'Utiliser').click();
  await expect(page.getByText(/^Cible : .* par jour\./)).toBeVisible();
  await page.waitForTimeout(600); // la base de repli s'écrit un peu après
  await page.clock.setSystemTime(new Date('2027-03-24T12:30'));
  await page.reload();
  await expect(page.getByText("L'allaitement change ta cible : la recalculer ?")).toBeVisible();
  await button(page, 'Voir').click();
  await expect(page.getByText(/^\+\s580\skcal par jour, pour un enfant de 5\smois/)).toBeVisible();
  await button(page, 'Utiliser').click();
  await expect(page.getByText('la recalculer ?')).toHaveCount(0);
});
