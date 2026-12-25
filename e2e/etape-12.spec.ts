import { expect, test, type Page } from '@playwright/test';
import { saveTargets } from '../src/db/targets.ts';
import type { Db } from '../src/db/db.ts';
import { loadLibrary, openApp, plus, reopen } from './app.ts';
import { openDay } from './maquette.ts';
import { LASAGNE, MOUSSAKA, offProduct, simulateOff } from './off.ts';

/**
 * Recette des étapes 12 et 13 (PRD, partie 17), par l'écran seul : un plat s'ajoute avec ses aliments, d'où qu'il vienne ; le journal n'en
 * montre qu'une ligne ; ouvert, chaque aliment se change et le total suit.
 */
const now = '2026-12-24T19:35';
const seed = (db: Db) => saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2026-12-01');

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
/** Une section du journal, par son titre. */
const section = (page: Page, name: string) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });
const evening = (page: Page) => section(page, 'Soir');
const meal = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true });
const foods = (page: Page) => meal(page).getByRole('list', { name: 'Aliments' }).getByRole('listitem');
const food = (page: Page, name: string) => foods(page).filter({ hasText: name });
const part = (page: Page) => meal(page).getByRole('textbox', { name: 'Ma part' });
const total = (page: Page) => meal(page).getByRole('group', { name: 'Total du repas' });
const number = (text: string) => new RegExp(`(^|\\D)${text.replace(' ', '\\s?')}\\s*kcal`);

async function done(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Tape un poids à la place de celui d'un aliment. */
async function weigh(page: Page, name: string, grams: string) {
  await food(page, name).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const field = food(page, name).getByRole('textbox', { name: 'Quantité' });
  await field.fill(grams);
  await field.blur();
}

async function scan(page: Page, code: string) {
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill(code);
  await button(page, 'Chercher').click();
  await page.getByRole('dialog', { name: 'Produit' }).getByRole('button', { name: 'Ajouter', exact: true }).click();
}

test('étape 12 « moussaka » s’ajoute avec ses aliments ; le journal n’en montre qu’une ligne, avec son total et sa photo', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await search(page).fill('moussaka');
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { level: 2 })).toHaveText([/Aliment par aliment/, /Aliments et produits/]); // A18 : un plat composé, les recettes d'abord
  await expect(sheet.getByText('8 aliments')).toBeVisible();
  await button(page, 'Ajouter Moussaka').click();
  await expect(sheet.getByRole('button', { name: /^8 aliments ·/ })).toContainText(number('463'));
  await done(page);
  const card = evening(page).getByRole('button', { name: /^Moussaka/ });
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAccessibleName(/463 kilocalories/);
  await card.click();
  await expect(foods(page)).toHaveCount(8);
  await expect(total(page)).toContainText(number('463'));
  await food(page, 'Aubergine').getByRole('button', { name: 'Plus', exact: true }).click(); // J35 : au pas de J12
  await expect(total(page)).not.toContainText(number('463'));
});

test('étape 12 « riz » : les aliments d’abord, et rien ne se décompose', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await search(page).fill('riz');
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 }).first()).toHaveText(/Aliments et produits/);
});

test('J36 dans ma part, un aliment change le poids de la part ; pour 100 g, les autres se partagent le reste', async ({ page }) => {
  await openDay(page, 'soir noté');
  await evening(page).getByRole('button', { name: /^Moussaka/ }).click();
  await expect(foods(page)).toHaveCount(8);
  await expect(part(page)).toHaveValue('300');
  await expect(total(page)).toContainText(number('343'));
  await weigh(page, 'Bœuf haché', '102');
  await expect(part(page)).toHaveValue('330');
  await expect(total(page)).toContainText(number('415'));
  await weigh(page, 'Bœuf haché', '72');
  await expect(part(page)).toHaveValue('300');
  await meal(page).getByRole('radio', { name: 'Pour 100 g' }).click();
  await weigh(page, 'Bœuf haché', '34');
  await expect(part(page)).toHaveValue('300');
  await expect(total(page)).toContainText(number('392'));
  await meal(page).getByRole('radio', { name: /^Dans ma part/ }).click();
  await expect(food(page, 'Aubergine cuite')).toContainText('63\u00a0g');
});

test('J3 changer ma part change tous les aliments, et le journal', async ({ page }) => {
  await openDay(page, 'soir noté');
  await evening(page).getByRole('button', { name: /^Moussaka/ }).click();
  await part(page).fill('150');
  await part(page).blur();
  await expect(food(page, 'Bœuf haché')).toContainText('36\u00a0g');
  await expect(total(page)).toContainText(number('171'));
  await button(page, 'Terminé').click();
  await expect(evening(page).getByRole('button', { name: /^Moussaka/ })).toHaveAccessibleName(/171 kilocalories/);
});

test('A16 A17 un plat décrit sans Claude entre avec ses aliments, à côté du reste', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill('une part de moussaka et une pomme');
  await button(page, 'Lire la phrase').click();
  await expect(foods(page)).toHaveCount(9);
  await expect(food(page, 'Aubergine')).toHaveCount(1);
  await expect(food(page, 'Pomme de terre')).toHaveCount(1);
  await expect(button(page, "C'est bon")).toBeVisible();
});

test('P13 P14 un plat scanné entre avec ses aliments ; « Revenir à l’étiquette », puis « Décomposer », une salade entre les deux', async ({ page }) => {
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Moussaka' }) });
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await scan(page, MOUSSAKA);
  await evening(page).getByRole('button', { name: /^Moussaka/ }).click();
  await expect(meal(page).getByText(/^Étiquette : 384\skcal pour 300\sg$/)).toBeVisible();
  const count = await foods(page).count();
  expect(count, 'ses aliments, et non le produit').toBeGreaterThan(3);
  await button(page, 'Ajouter un aliment').click();
  await search(page).fill('laitue');
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter Laitue/ }).first().click();
  await done(page);
  await expect(foods(page)).toHaveCount(count + 1);
  await button(page, 'Plus : Repas').click();
  await button(page, "Revenir à l'étiquette").click();
  await expect(foods(page), 'le produit en une ligne, et la salade').toHaveCount(2);
  await button(page, 'Plus : Repas').click();
  await button(page, 'Décomposer').click();
  await expect(foods(page)).toHaveCount(count + 1);
});

test('A20 J4 un plat noté tel quel est une ligne ; une salade ajoutée en fait un groupe', async ({ page }) => {
  await simulateOff(page, { [LASAGNE]: offProduct(LASAGNE) });
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await scan(page, LASAGNE);
  await evening(page).getByRole('button', { name: /^Lasagnes/ }).click();
  await expect(meal(page).getByText(/^1 part = 300\sg, 133\skcal pour 100\sg$/)).toBeVisible();
  await expect(total(page)).toContainText(number('399'));
  await meal(page).getByRole('radio', { name: 'Grammes' }).click();
  await expect(part(page)).toHaveValue('300');
  await button(page, /^Avec une salade/).click();
  await search(page).fill('laitue');
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter Laitue/ }).first().click();
  await done(page);
  await expect(foods(page)).toHaveCount(2);
  await button(page, 'Terminé').click();
  await expect(evening(page).getByRole('button', { name: /^Lasagnes/ }), 'une seule carte').toHaveCount(1);
});

test('A10 un plat noté revient en un seul plat dans « Récents », et son + le note à nouveau avec ses aliments', async ({ page }) => {
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await search(page).fill('moussaka');
  await button(page, 'Ajouter Moussaka').click();
  await done(page);
  await expect(evening(page).getByRole('button', { name: /^Moussaka/ }), 'écrit, avant de fermer').toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-25T12:20'));
  await page.reload();
  await plus(page).click();
  const recent = page.getByRole('dialog').getByRole('listitem');
  await expect(recent.filter({ hasText: 'Moussaka' })).toHaveCount(1);
  await expect(recent.filter({ hasText: 'Moussaka' })).toContainText('8 aliments');
  await expect(recent.filter({ hasText: 'Aubergine' })).toHaveCount(0);
  await button(page, 'Ajouter Moussaka').click();
  await done(page);
  await section(page, 'Midi').getByRole('button', { name: /^Moussaka/ }).click();
  await expect(foods(page)).toHaveCount(8);
});

/** Un pixel, à la place de chaque photo : l'essai regarde d'où elle vient et où elle se montre. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const PICTURES = /^https:\/\/(www\.themealdb\.com|images\.openfoodfacts\.org)\/images\//;
const [PLATE, PACK, CUTOUT] = [/#https:\/\/www\.themealdb\.com\/images\/media\/meals\//, /#https:\/\/images\.openfoodfacts\.org\//, /#https:\/\/www\.themealdb\.com\/images\/ingredients\//];

/** Combien d'images l'iPhone garde (D15). */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const opening = indexedDB.open('kcalculator-images');
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const counting = opening.result.transaction('about').objectStore('about').count();
    await new Promise((resolve) => (counting.onsuccess = resolve));
    opening.result.close();
    return counting.result;
  });

test('A19 D15 sans réseau, les images déjà vues se remontrent : à l’accueil, dans le repas et dans la feuille d’ajout', async ({ page }) => {
  const asked = new Set<string>();
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Barquette de moussaka' }) });
  await page.route(PICTURES, (route) => {
    asked.add(route.request().url());
    return route.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
  });
  await openApp(page, { now, seed, library: true });
  await loadLibrary(page);
  await scan(page, MOUSSAKA);
  await plus(page).click();
  await search(page).fill('moussaka');
  await button(page, 'Ajouter Moussaka').click();
  await done(page);

  const look = async () => {
    const [dish, box] = [evening(page).getByRole('button', { name: /^Moussaka/ }), evening(page).getByRole('button', { name: /^Barquette/ })];
    await expect(dish.locator('img')).toHaveAttribute('src', PLATE);
    await expect(box.locator('img')).toHaveAttribute('src', PACK);
    await dish.click();
    await expect(foods(page)).toHaveCount(8);
    for (const one of await foods(page).all()) await expect(one.locator('img')).toHaveAttribute('src', CUTOUT);
    await button(page, 'Terminé').click();
    await plus(page).click();
    const rows = page.getByRole('dialog').getByRole('listitem');
    await expect(rows.filter({ hasText: 'Barquette' }).locator('img')).toHaveAttribute('src', PACK);
    await search(page).fill('moussaka');
    const recipes = page.getByRole('dialog').locator('section').filter({ has: page.getByRole('heading', { name: 'Aliment par aliment' }) });
    const pictures = recipes.getByRole('listitem').first().locator('img');
    await expect(pictures).toHaveCount(5); // l'assiette, puis ses quatre aliments les plus lourds (A18)
    await expect(pictures.first()).toHaveAttribute('src', PLATE);
    for (let i = 1; i < 5; i++) await expect(pictures.nth(i)).toHaveAttribute('src', CUTOUT);
    await search(page).fill('');
    await done(page);
  };
  await look();
  await expect.poll(() => kept(page)).toBe(asked.size);

  await page.unroute(PICTURES);
  const missing: string[] = [];
  await page.route(PICTURES, (route) => (missing.push(route.request().url()), route.abort()));
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  await reopen(page);
  await look();
  expect(missing, 'rien à redemander').toEqual([]);
});
