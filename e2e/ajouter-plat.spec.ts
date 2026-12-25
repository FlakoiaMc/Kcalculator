import { expect, test, type Page } from '@playwright/test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Db } from '../src/db/db.ts';
import { setStar } from '../src/db/dishes.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { smallPack } from '../src/db/pack.fixture.ts';
import { PACK_VERSION } from '../src/db/pack-version.ts';
import { saveParts } from '../src/db/parts.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { writeState } from '../src/db/state.ts';
import { addFood, loadLibrary, openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';
import { LASAGNE, MOUSSAKA, offProduct, simulateOff } from './off.ts';

/** Un plat s'ajoute avec ses aliments : recette, repas récent, emballage (A10, A17, A18, P13). */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T12:30`;
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Ajouter' });
const field = (page: Page) => sheet(page).getByRole('searchbox', { name: 'Chercher un aliment' });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const row = (page: Page, name: RegExp) => sheet(page).getByRole('listitem').getByRole('button', { name });
const count = (page: Page, text: RegExp) => sheet(page).getByRole('button', { name: text });
const tab = (page: Page, name: string) => sheet(page).getByRole('radio', { name }).check({ force: true });
const meal = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true });
const foods = (page: Page) => meal(page).getByRole('list', { name: 'Aliments' }).getByRole('listitem');
const card = (page: Page, name: RegExp) => page.getByRole('main').getByRole('button', { name });

/** Le chili du PRD : 2 400 kcal, 4 portions, 1 200 g une fois cuit. */
async function chili(db: Db): Promise<number> {
  const id = await createRecipe(db, { name: 'Chili', yield_portions: 4, cooked_weight: 1200 });
  await addRecipeFood(db, id, await createFood(db, { ...NOTHING, name: 'Haricots maison', basis: 'g', kcal: 120, unit: null }), g(1000));
  await addRecipeFood(db, id, await createFood(db, { ...NOTHING, name: 'Boeuf maison', basis: 'g', kcal: 240, unit: null }), g(500));
  return id;
}
async function open(page: Page, seed: (db: Db) => Promise<unknown> = async () => {}): Promise<void> {
  await openApp(page, { now, library: true, seed: async (db) => void (await seed(db)) });
  await loadLibrary(page);
  await plus(page).click();
}

// Sans glissement, la feuille est posée quand on la vise.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

test('A18 « moussaka » : mes recettes, puis la bibliothèque, chacune avec une part, son poids et ses aliments ; puis les aliments', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));
  await open(page, async (db) => {
    const id = await createRecipe(db, { name: 'Moussaka de mamie' });
    await addRecipeFood(db, id, await createFood(db, { ...NOTHING, name: 'Aubergine maison', basis: 'g', kcal: 90, unit: null }), g(350));
  });
  await field(page).fill('moussaka');
  await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText(['Aliment par aliment', 'Aliments et produits']);
  const group = sheet(page).locator('section').filter({ has: page.getByRole('heading', { name: 'Aliment par aliment' }) }).getByRole('listitem');
  const names = [/^Moussaka de mamie 1 part, 350\sg 315\skcal 1 aliment$/, /^Moussaka 1 part, 429\sg 463\skcal 8 aliments$/, /^Moussaka de pommes de terre 1 part, /, /^Détailler avec Claude$/];
  await expect(group).toHaveCount(names.length);
  for (const [i, name] of names.entries()) await expect(group.nth(i).getByRole('button').first()).toHaveAccessibleName(name);
  await expect(button(page, 'Détailler avec Claude')).toHaveCount(1);
  await checkScreen(page, 'ajouter-plat');
});

test('A18 un aliment d’abord, ses recettes derrière ; un ingrédient n’est pas un plat ; sans recette, un seul groupe', async ({ page }) => {
  await open(page);
  await field(page).fill('saumon');
  await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText(['Aliments et produits', 'Aliment par aliment']);
  await field(page).fill('aubergine');
  await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText(['Aliments et produits']);
});

test('A18 R4 J5 deux plats de suite rejoignent la même entrée, chacun avec ses aliments ; la feuille reste ouverte', async ({ page }) => {
  await open(page, chili);
  await field(page).fill('moussaka');
  await button(page, 'Ajouter Moussaka').click();
  await expect(count(page, /^8 aliments · 463\skcal$/)).toBeVisible();
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  await field(page).fill('chili');
  await button(page, 'Ajouter Chili').click();
  await expect(count(page, /^10 aliments · 1\s063\skcal$/)).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(card(page, /^Moussaka, 12:30, 1\s063 kilocalories/)).toHaveCount(1);
  await card(page, /^Moussaka, /).click();
  await expect(foods(page)).toHaveCount(10);
});

test('J5 un double toucher sur le + d’un plat n’en note qu’un, et n’ouvre pas la tuile venue sous le doigt', async ({ page }) => {
  await open(page);
  await field(page).fill('moussaka');
  const box = (await button(page, 'Ajouter Moussaka').boundingBox())!;
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(count(page, /^8 aliments · 463\skcal$/)).toBeVisible();
  await expect(sheet(page)).toBeVisible();
});

test('A18 R11 toucher la carte ouvre sa fiche ; « Ajouter au soir » y note une part et la feuille revient, puis « Ajouter à ce repas »', async ({ page }) => {
  await open(page);
  await sheet(page).getByRole('radio', { name: 'Soir' }).check({ force: true });
  await field(page).fill('moussaka');
  await row(page, /^Moussaka 1 part/).click();
  await expect(page.getByRole('region', { name: 'Moussaka' })).toBeVisible();
  await button(page, 'Ajouter au soir').click();
  await expect(count(page, /^8 aliments · 463\skcal$/)).toBeVisible();
  await expect(field(page)).toHaveValue('');
  await field(page).fill('ratatouille');
  await row(page, /^Ratatouille 1 part/).click();
  await button(page, 'Ajouter à ce repas').click();
  await expect(count(page, /^1[0-6] aliments · /)).toBeVisible();
  await addFood(page, 'oeuf', 'Oeuf cru'); // la suite les rejoint encore (J5)
  await button(page, 'Terminé').click();
  await expect(card(page, /^Moussaka, 19:30/)).toHaveCount(1);
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
});

test('A10 un repas de Claude revient en un seul plat ; son + le verse dans l’entrée en cours, le toucher l’ouvre', async ({ page }) => {
  await open(page, async (db) => {
    const entryId = await createEntry(db, { day: YESTERDAY, time: '12:30', name: 'Bol poulet, œuf, chou rouge' });
    await db.run("INSERT INTO analysis (entry_id, kind, state) VALUES (?, 'photo', 'done')", [entryId]);
    for (const [name, kcal] of [['Poulet maison', 120], ['Chou maison', 30]] as const)
      await addLine(db, entryId, await createFood(db, { ...NOTHING, name, basis: 'g', kcal, unit: null }), g(200), 'seen');
  });
  const bowl = row(page, /^Bol poulet, œuf, chou rouge/);
  await expect(bowl).toHaveAccessibleName(/^Bol poulet, œuf, chou rouge Hier midi 2 aliments 300\skcal$/);
  await expect(sheet(page).getByText(/Poulet maison|Chou maison/)).toHaveCount(0);
  await checkScreen(page, 'ajouter-plat-recents');
  await button(page, 'Plus : Bol poulet, œuf, chou rouge').click();
  await expect(button(page, 'Enregistrer comme recette')).toBeVisible();
  await page.keyboard.press('Escape');
  await addFood(page, 'oeuf', 'Oeuf cru');
  await page.clock.runFor(1000); // un second toucher aussitôt ne compterait pas (J5)
  await button(page, 'Ajouter Bol poulet, œuf, chou rouge').click();
  await expect(count(page, /^3 aliments · 370\skcal$/)).toBeVisible();
  await button(page, 'Terminé').click();
  await plus(page).click();
  await page.clock.runFor(1000);
  await bowl.click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(foods(page)).toHaveCount(2);
  await button(page, 'Retour').click();
  await expect(card(page, /^Bol poulet, œuf, chou rouge, 12:30, 300 kilocalories/)).toHaveCount(1);
});

test('R2 R3 A14 « Recettes » : mes recettes ; au ⋯, « Choisir ma part », en portions ou au poids servi', async ({ page }) => {
  await open(page, chili);
  await tab(page, 'Recettes');
  await expect(row(page, /^Chili 2 aliments 1 part, 300\sg 600\skcal$/)).toBeVisible();
  await button(page, 'Plus : Chili').click();
  await button(page, 'Choisir ma part').click();
  const portion = page.getByRole('dialog', { name: 'Chili' });
  await portion.getByRole('radio', { name: 'Grammes servis' }).click();
  await portion.getByRole('textbox', { name: 'Grammes servis' }).fill('250');
  await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card(page, /^Chili, 12:30, 500 kilocalories/)).toBeVisible();
});

test('R12 A14 « Favoris » dit que les recettes étoilées attendent le réseau, jamais « Aucun favori »', async ({ page }) => {
  await openApp(page, { now, seed: (db) => setStar(db, 'mealdb:53006', true) });
  await plus(page).click();
  await tab(page, 'Favoris');
  await expect(sheet(page).getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();
  await expect(sheet(page).getByText(/Aucun favori/)).toHaveCount(0);
  await checkScreen(page, 'ajouter-favoris-attente');
});

for (const recipe of [false, true])
  test(`A17 R4 ${recipe ? 'dans une recette' : 'pour changer un aliment'}, des aliments seulement : ni recettes, ni plats`, async ({ page }) => {
    await openApp(page, {
      ...{ now, library: true },
      seed: async (db) => {
        const recipeId = await chili(db);
        const entryId = await createEntry(db, { day: TODAY, time: '08:00' });
        const line = await addLine(db, entryId, (await db.get<{ id: number }>("SELECT id FROM food WHERE name = 'Boeuf maison'"))!.id, g(100));
        const past = await createEntry(db, { day: YESTERDAY, time: '12:30', name: 'Bol de Claude' });
        await db.run("INSERT INTO analysis (entry_id, kind, state) VALUES (?, 'photo', 'done')", [past]);
        await addLine(db, past, (await db.get<{ id: number }>("SELECT id FROM food WHERE name = 'Haricots maison'"))!.id, g(100));
        const layers = [{ id: 1, kind: 'sheet', sheet: { name: 'add', ...(recipe ? { recipeId } : { entryId, replaceLineId: line }) } }];
        await writeState(db, recipe ? 'draft.search.recipe' : 'draft.search', { value: '', layers, day: TODAY, leftOn: TODAY });
      },
    });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('listitem').getByRole('button', { name: /^Boeuf maison/ })).toBeVisible();
    await expect(dialog.getByText(/Bol de Claude|Chili|Recettes/)).toHaveCount(0);
    await dialog.getByRole('searchbox').fill('moussaka');
    await expect(dialog.getByRole('heading', { level: 2, name: 'Aliments et produits' })).toBeVisible();
    await expect(dialog.getByText(/Aliment par aliment|Détailler|Créer la recette/)).toHaveCount(0);
  });

// -------------------------------------------------------------- Emballages (P13, P14)

/** La moussaka de l'emballage, déjà lue : quatre aliments, ou sa liste pas encore demandée. */
const packaged = (split: boolean) => async (db: Db) => {
  const { lastId } = await db.run(
    "INSERT INTO food (source, source_code, name, brand, basis, kcal, protein, carbs, fat, is_dish) VALUES ('off', ?, 'Moussaka au bœuf', 'Fleury Michon', 'g', 128, 7, 8, 7, 1)",
    [MOUSSAKA],
  );
  if (split) await saveParts(db, lastId, ['20385', '6102', '20034', '12115'].map((code) => ({ code, share: 0.25 })));
};

test('P13 P14 un plat emballé choisi dans la liste entre avec ses aliments, à sa part', async ({ page }) => {
  await open(page, packaged(true));
  await field(page).fill('moussaka boeuf');
  await expect(row(page, /^Moussaka au bœuf Fleury Michon.* 300\sg 384\skcal$/)).toBeVisible();
  await button(page, 'Ajouter Moussaka au bœuf').click();
  await expect(count(page, /^4 aliments · /)).toBeVisible();
  await button(page, 'Terminé').click();
  await card(page, /^Moussaka au bœuf, /).click();
  await expect(foods(page)).toHaveCount(4);
  await expect(meal(page).getByText(/^Étiquette : 384\skcal pour 300\sg$/)).toBeVisible();
});

test('P13 toucher un plat emballé l’ajoute et ouvre le repas, aucune ligne en cours d’édition', async ({ page }) => {
  await open(page, packaged(true));
  await field(page).fill('moussaka boeuf');
  await row(page, /^Moussaka au bœuf/).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(foods(page)).toHaveCount(4);
  await expect(meal(page).getByRole('textbox', { name: 'Quantité' })).toHaveCount(0);
});

test('P13 sa liste pas encore lue, il entre tel quel et se décompose seul ; d’une autre sorte, il reste une ligne', async ({ page }) => {
  const asked = await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA) });
  await open(page, packaged(false));
  await field(page).fill('moussaka boeuf');
  await button(page, 'Ajouter Moussaka au bœuf').click();
  await expect(count(page, /^([5-9]|1\d) aliments · /)).toBeVisible();
  expect(asked).toContain(MOUSSAKA);
  await button(page, 'Terminé').click();
  await expect(card(page, /^Moussaka au bœuf, /)).toHaveCount(1);
});

test('P13 P12 du pack hors ligne, un plat se recopie, entre tel quel, puis se décompose dès que sa liste arrive', async ({ page }) => {
  const path = join(await mkdtemp(join(tmpdir(), 'kcal-plat-')), 'pack.db');
  await (await smallPack([
    { code: MOUSSAKA, name: 'Moussaka au bœuf', brand: 'Fleury Michon', kcal: 128, protein: 6.8, carbs: 8.1, fat: 7.2, serving: 300, dish: 1 },
    { code: LASAGNE, name: 'Lasagnes à la bolognaise', brand: 'Fleury Michon', kcal: 133, protein: 6.7, carbs: 11, fat: 6.7, serving: 300, dish: 1 },
  ], PACK_VERSION, path)).close();
  const pack = await readFile(path);
  await page.route('**/produits_fr.sqlite*', (route) => route.fulfill({ body: pack }));
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA), [LASAGNE]: offProduct(LASAGNE) });
  await openApp(page, { now, seed: async () => {} });
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByText(/2 produits hors ligne/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await plus(page).click();
  await field(page).fill('moussaka fleury');
  await expect(row(page, /^Moussaka au bœuf Fleury Michon.* 384\skcal$/)).toBeVisible();
  await button(page, 'Ajouter Moussaka au bœuf').click();
  await expect(count(page, /^([5-9]|1\d) aliments · /)).toBeVisible();
  await button(page, 'Terminé').click();
  await plus(page).click();
  await field(page).fill('lasagnes fleury');
  await button(page, 'Ajouter Lasagnes à la bolognaise').click();
  await expect(count(page, /^1 aliment · 399\skcal$/)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(count(page, /^1 aliment · 399\skcal$/), 'sa liste ne suffit pas').toBeVisible();
});

test('P9 P13 un plat choisi en ligne entre avec ses aliments, comme scanné', async ({ page }) => {
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA) });
  await page.route('https://search.openfoodfacts.org/**', (route) =>
    route.fulfill({ json: { hits: [{ code: MOUSSAKA, product_name: 'Moussaka en ligne', brands: ['Fleury Michon'], quantity: '300 g' }] }, headers: { 'access-control-allow-origin': '*' } }),
  );
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await field(page).fill('moussaka');
  await button(page, 'Produits en ligne').click();
  await button(page, 'Ajouter Moussaka en ligne').click();
  await expect(count(page, /^([5-9]|1\d) aliments · /)).toBeVisible();
});

test('A16 A17 « Lire la phrase » : une part de moussaka seule porte son nom ; 300 g en font 324 kcal', async ({ page }) => {
  await open(page);
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill('300 g de moussaka');
  await button(page, 'Lire la phrase').click();
  await expect(foods(page)).toHaveCount(8);
  await expect(button(page, "C'est bon")).toBeVisible();
  await button(page, 'Retour').click();
  await expect(card(page, /^Moussaka, 12:30, 32\d kilocalories/)).toHaveCount(1);
});
