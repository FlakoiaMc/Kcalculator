import { expect, test, type Page } from '@playwright/test';
import { readWeek, writeWeek } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { month } from './decor.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

const now = '2026-12-24T12:30';
const welcome = (page: Page) => page.getByRole('region', { name: 'Bienvenue' });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const next = (page: Page) => button(page, 'Continuer').click();
const pick = (page: Page, name: string | RegExp) => page.getByRole('radio', { name, exact: typeof name === 'string' }).check();
const asks = (page: Page, title: string) => expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
/** Un corps de 80 kg, jusqu'à l'écran de l'objectif compris. */
async function answerAll(page: Page, goal: RegExp, sessions?: string) {
  await next(page);
  await pick(page, 'Homme');
  await next(page);
  await page.getByLabel('Date de naissance').fill('1996-01-01');
  await next(page);
  await page.getByRole('textbox', { name: 'Taille' }).fill('180');
  await page.getByRole('textbox', { name: 'Poids' }).fill('80');
  await next(page);
  await pick(page, /^Plutôt assise/);
  await next(page);
  if (sessions) await pick(page, sessions);
  await next(page);
  await pick(page, goal);
  await next(page);
}

test('C23 Partie 3, règle 7 : « Passer » mène à l’accueil, et le parcours ne revient pas', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await asks(page, 'Bienvenue');
  await checkScreen(page, 'bienvenue-1');
  await button(page, 'Passer').click();
  await expect(welcome(page)).toHaveCount(0);
  await expect(plus(page)).toBeVisible();
  await page.reload();
  await expect(plus(page)).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('C23 Partie 3, règle 7 : le geste retour passe aussi', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await asks(page, 'Bienvenue');
  await page.goBack();
  await expect(welcome(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kcal.welcome'))).toBe('vu');
});

test('C23 Partie 3, règle 7 : un journal déjà rempli ne montre pas le parcours', async ({ page }) => {
  await openApp(page, { now, welcome: true, seed: month });
  await expect(plus(page)).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('C10 C13 C18 huit écrans puis le plan, et « Commencer » pose la cible', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await next(page);
  await asks(page, 'Quel est ton sexe ?');
  await expect(button(page, 'Continuer')).toBeDisabled();
  await pick(page, 'Homme');
  await checkScreen(page, 'bienvenue-2');
  await next(page);
  await page.getByLabel('Date de naissance').fill('2020-01-01');
  await expect(page.getByText(/Entre 15 et 100\sans\./)).toBeVisible();
  await expect(button(page, 'Continuer')).toBeDisabled();
  await page.getByLabel('Date de naissance').fill('1996-01-01');
  await checkScreen(page, 'bienvenue-3');
  await next(page);
  await page.getByRole('textbox', { name: 'Taille' }).fill('300');
  await expect(page.getByText(/Entre 120 et 230\scm\./)).toBeVisible();
  await page.getByRole('textbox', { name: 'Poids' }).fill('80,5');
  await checkScreen(page, 'bienvenue-4');
  await expect(button(page, 'Continuer')).toBeDisabled();
  await page.getByRole('textbox', { name: 'Taille' }).fill('180');
  await page.getByRole('textbox', { name: 'Poids' }).fill('80');
  await next(page);
  await pick(page, /^Plutôt assise/);
  await checkScreen(page, 'bienvenue-5');
  await next(page);
  await checkScreen(page, 'bienvenue-6');
  await next(page);
  await pick(page, /^Sèche −20/);
  await checkScreen(page, 'bienvenue-7');
  await next(page);
  await expect(page.getByText('Facultatif. Il se trace sur la courbe d’Analyse.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Poids visé' }).fill('75');
  await checkScreen(page, 'bienvenue-8');
  await next(page);
  await asks(page, 'Ton plan');
  await expect(welcome(page)).toContainText(/1\s961/);
  await expect(welcome(page)).toContainText(/192\sg.*136\sg.*72\sg/);
  await expect(page.getByText('Tu pourras tout changer dans Cibles.')).toBeVisible();
  await expect(page.getByText('Claude les lit, avec une clé à ajouter dans Réglages.')).toBeVisible();
  await checkScreen(page, 'bienvenue-9');
  await button(page, 'Commencer').click();
  await expect(welcome(page)).toHaveCount(0);
  await expect(button(page, /1\s961/).first()).toBeVisible();
  await page.reload();
  await expect(button(page, /1\s961/).first()).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('E2 C23 « Retour » est le rond blanc des autres écrans, « Passer » lui fait face, et une réponse choisie passe à l’encre', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await expect(button(page, 'Retour'), 'rien avant la première question').toHaveCount(0);
  await next(page);
  await asks(page, 'Quel est ton sexe ?');
  await page.waitForTimeout(400); // l'écran a fini d'entrer
  const [back, skip] = [(await button(page, 'Retour').boundingBox())!, (await button(page, 'Passer').boundingBox())!];
  expect([back.x, back.width, back.height]).toEqual([16, 44, 44]);
  await expect(button(page, 'Retour')).toHaveText('');
  expect(Math.abs(back.y + back.height / 2 - (skip.y + skip.height / 2)), 'sur la même ligne').toBeLessThan(1);
  await pick(page, 'Homme');
  const face = welcome(page).locator('label', { hasText: 'Homme' }).locator('[class*=face]');
  await expect(face).toHaveCSS('background-color', 'rgb(38, 34, 46)');
});

test('D4 interrompu, il reprend à la même question ; « Retour » garde les réponses', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await next(page);
  await pick(page, 'Femme');
  await next(page);
  await asks(page, 'Quelle est ta date de naissance ?');
  await page.waitForTimeout(500); // le brouillon s'écrit derrière l'écran
  await page.reload();
  await asks(page, 'Quelle est ta date de naissance ?');
  await button(page, 'Retour').click();
  await asks(page, 'Quel est ton sexe ?');
  await expect(page.getByRole('radio', { name: 'Femme' })).toBeChecked();
});

test('D4 J15 le geste retour remonte une question à la fois, et le « Continuer » suivant garde ce qui suit', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await answerAll(page, /^Sèche −20/, '3');
  await asks(page, 'Quel poids vises-tu ?');
  for (const title of ['Quel est ton objectif ?', 'Combien de séances de sport par semaine ?', 'À quoi ressemble ta journée ?']) {
    await page.waitForTimeout(400);
    await page.goBack();
    await asks(page, title);
  }
  await pick(page, /^Très active/);
  await page.waitForTimeout(500);
  await page.reload();
  await asks(page, 'À quoi ressemble ta journée ?');
  await expect(page.getByRole('radio', { name: /^Très active/ })).toBeChecked();
  await next(page);
  await expect(page.getByRole('radio', { name: '3', exact: true })).toBeChecked();
  await next(page);
  await expect(page.getByRole('radio', { name: /^Sèche −20/ })).toBeChecked();
});

test('C17 sous la dépense au repos, le plan la propose, l’explique et laisse garder l’autre', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));
  const seed = async (db: Db) => {
    const week = await readWeek(db);
    await writeWeek(db, { ...week, hours: { ...week.hours, sleep: 11 } });
  };
  await openApp(page, { now, welcome: true, seed });
  await answerAll(page, /^Sèche agressive/);
  await next(page);
  await expect(welcome(page)).toContainText(/1\s780/); // 10 × 80 + 6,25 × 180 − 5 × 30 + 5
  await expect(page.getByText(/c'est moins que ce que ton corps dépense au repos/)).toBeVisible();
  await expect(page.getByText(/demandent une clé/)).toHaveCount(0);
  await checkScreen(page, 'bienvenue-plancher');
  await button(page, /^Garder 1\s7/).click();
  await expect(button(page, /1\s77\d/).first()).toBeVisible();
});

test('C23 C25 sous « Femme », « J’allaite » attend la naissance de l’enfant ; pour un homme, rien', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  await next(page);
  const nursing = page.getByRole('switch', { name: "J'allaite" });
  await pick(page, 'Homme');
  await expect(nursing).toHaveCount(0);
  await pick(page, 'Femme');
  await expect(button(page, 'Continuer')).toBeEnabled();
  await nursing.click();
  await expect(button(page, 'Continuer')).toBeDisabled();
  await page.getByLabel("Naissance de l'enfant").fill('2026-10-20');
  await expect(page.getByText(/^\+\s490\skcal par jour/)).toBeVisible();
  await checkScreen(page, 'bienvenue-allaitement');
  await next(page);
  await asks(page, 'Quelle est ta date de naissance ?');
});
