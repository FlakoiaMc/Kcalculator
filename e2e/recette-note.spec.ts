import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { writeState } from '../src/db/state.ts';
import { addFood, openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Chercher et noter une recette ; la feuille d'ajout ouverte depuis une recette ; les favoris. */
const TODAY = '2026-12-24';
const now = `${TODAY}T12:30`;
const EGG = 'Oeuf cru';
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (page: Page) => page.getByRole('dialog');
const field = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const items = (page: Page) => sheet(page).getByRole('listitem');
/** À la portion ou au poids servi : par le ⋯ de la recette (R2, R3). */
const choosePart = async (page: Page, name: string) => {
  await button(page, `Plus : ${name}`).click();
  await button(page, 'Choisir ma part').click();
};

/** Le chili du PRD : 2 400 kcal, 4 portions, 1 200 g une fois cuit. */
async function chili(db: Db, patch: { cooked?: number | null; favorite?: 0 | 1 } = {}): Promise<number> {
  const { cooked = 1200, favorite = 0 } = patch;
  const bean = await createFood(db, { ...NOTHING, name: 'Haricots maison', basis: 'g', kcal: 120, protein: 8, carbs: 15, fat: 1, unit: null });
  const beef = await createFood(db, { ...NOTHING, name: 'Boeuf maison', basis: 'g', kcal: 240, protein: 20, carbs: 0, fat: 17, unit: null });
  const { lastId } = await db.run("INSERT INTO recipe (name, yield_portions, cooked_weight, is_favorite) VALUES ('Chili', 4, ?, ?)", [cooked, favorite]);
  for (const [position, [food, grams]] of [[bean, 1000], [beef, 500]].entries())
    await db.run(
      `INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity, basis, kcal, protein, carbs, fat)
       SELECT ?, ?, id, name, ?, basis, kcal, protein, carbs, fat FROM food WHERE id = ?`,
      [lastId, position, grams!, food!],
    );
  return lastId;
}
/** La feuille d'ajout, ouverte depuis la recette : rouverte comme après une interruption (D4). */
const fromRecipe = (replace = false) => async (db: Db) => {
  const recipeId = await chili(db, { favorite: 1 });
  const line = await db.get<{ id: number }>("SELECT id FROM recipe_line WHERE name = 'Boeuf maison'");
  await writeState(db, 'draft.search.recipe', {
    value: ' ',
    layers: [
      { id: 1, kind: 'screen', screen: { name: 'recipe', recipeId } },
      { id: 2, kind: 'sheet', sheet: { name: 'add', recipeId, ...(replace && { replaceLineId: line!.id }) } },
    ],
    day: TODAY,
    leftOn: TODAY,
  });
};

test('R4 une recette se cherche comme un aliment, et son + ajoute une portion', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db)) });
  await plus(page).click();
  await field(page).fill('chili');
  await expect(button(page, /^Chili 1 part, 300\sg 600\skcal 2 aliments$/)).toBeVisible();
  await expect(button(page, 'Créer la recette “chili”')).toBeAttached();
  await checkScreen(page, 'recette-note-cherchee');
  await button(page, 'Ajouter Chili').click();
  await expect(button(page, /^2 aliments · 600\skcal$/)).toBeVisible();
  await expect(field(page)).toHaveValue('');
  await expect(items(page).filter({ hasText: 'Chili' })).toHaveCount(1); // la dernière notée, en tête
  await button(page, 'Terminé').click();
  await expect(page.getByRole('button', { name: /^Chili.*600 kilocalories/ })).toBeVisible();
});

test('R3 « Choisir ma part », au poids servi : 250 g font 500 kcal', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db, { favorite: 1 })) });
  await plus(page).click();
  await choosePart(page, 'Chili');
  const portion = page.getByRole('dialog', { name: 'Chili' });
  await expect(portion.getByRole('textbox', { name: 'Portions' })).toHaveValue('1');
  await expect(portion.getByText(/^600\skcal$/)).toBeVisible();
  await portion.getByRole('radio', { name: 'Grammes servis' }).click();
  const grams = portion.getByRole('textbox', { name: 'Grammes servis' });
  await expect(grams).toHaveValue('300');
  await grams.fill('250');
  await expect(portion.getByText(/^500\skcal$/)).toBeVisible();
  await checkScreen(page, 'recette-note-portion');
  await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Chili.*500 kilocalories/ })).toBeVisible();
});

test('R2 un plat pas pesé se note en portions seulement', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db, { cooked: null, favorite: 1 })) });
  await plus(page).click();
  await choosePart(page, 'Chili');
  const portion = page.getByRole('dialog', { name: 'Chili' });
  await expect(portion.getByRole('textbox', { name: 'Portions' })).toBeVisible();
  await expect(portion.getByRole('radio')).toHaveCount(0);
  await portion.getByRole('button', { name: 'Plus', exact: true }).click();
  await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Chili.*900 kilocalories/ })).toBeVisible();
});

test('R4 dans une entrée en cours, la recette verse ses lignes', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db)) });
  await addFood(page, 'oeuf', EGG);
  await field(page).fill('chili');
  await button(page, 'Ajouter Chili').click();
  await expect(button(page, /^3 aliments · 670\skcal$/)).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(page.getByRole('button', { name: /^Oeuf cru, haricots maison/ })).toHaveCount(1);
});

test('R4 un aliment ajouté après une recette servie au poids compte entier', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db, { favorite: 1 })) });
  await plus(page).click();
  await choosePart(page, 'Chili');
  await page.getByRole('radio', { name: 'Grammes servis' }).click();
  await page.getByRole('textbox', { name: 'Grammes servis' }).fill('250');
  await page.getByRole('dialog', { name: 'Chili' }).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('button', { name: /^Chili.*500 kilocalories/ }).click();
  await button(page, 'Ajouter un aliment').click();
  await field(page).fill('oeuf');
  await button(page, `Ajouter ${EGG}`).click();
  await expect(button(page, /^3 aliments · 570\skcal$/)).toBeVisible();
});

test('R4 la feuille ouverte depuis une recette y ajoute des aliments, et rien d’autre', async ({ page }) => {
  await openApp(page, { now, seed: fromRecipe() });
  await expect(button(page, /^2 aliments · 2\s400\skcal$/)).toBeVisible();
  await field(page).fill('');
  await expect(sheet(page).getByText(/Copier d'hier|Code-barres|Photo|Étiquette|Chili/)).toHaveCount(0);
  await checkScreen(page, 'recette-note-depuis-recette');
  await field(page).fill('chili');
  await expect(button(page, 'Créer “chili”')).toBeVisible();
  await expect(sheet(page).getByText(/^Chili$|Créer la recette|Détailler/)).toHaveCount(0);
  await field(page).fill('oeuf');
  await button(page, `Ajouter ${EGG}`).click();
  await expect(button(page, /^3 aliments · 2\s470\skcal$/)).toBeVisible();
  await field(page).fill('haricots maison');
  await button(page, /^Haricots maison/).click();
  await expect(sheet(page)).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
});

test('R4 changer l’aliment d’une ligne de recette', async ({ page }) => {
  await openApp(page, { now, seed: fromRecipe(true) });
  await expect(page.getByRole('heading', { name: "Changer l'aliment" })).toBeVisible();
  await field(page).fill('oeuf');
  await button(page, /^Oeuf cru/).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByText('Boeuf maison')).toHaveCount(0);
  await expect(page.getByText(EGG).first()).toBeVisible();
});

test('R1 « Créer la recette » l’ouvre, prête à remplir', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await field(page).fill('chili');
  await button(page, 'Créer la recette “chili”').click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('chili');
  // Sa feuille d'ajout s'ouvre vide, et vider son champ n'efface pas la recherche d'en dessous.
  await button(page, 'Ajouter un aliment').click();
  await expect(field(page)).toHaveValue('');
  await field(page).fill('oeuf');
  await button(page, `Ajouter ${EGG}`).click();
  await expect(button(page, /^1 aliment · 70\skcal$/)).toBeVisible();
  await button(page, 'Terminé').click();
  await button(page, 'Retour').click();
  await expect(field(page)).toHaveValue('chili');
  await expect(button(page, /^chili 1 part, 50\sg 70\skcal/)).toBeVisible();
});

test('R6 une étoile, dans le menu, met en tête de « Déjà utilisés »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await chili(db)) });
  await addFood(page, 'oeuf', EGG);
  await field(page).fill('chili');
  await button(page, 'Plus : Chili').click();
  await button(page, 'Mettre en favori').click();
  await field(page).fill('haricots maison');
  await button(page, 'Plus : Haricots maison').click();
  await button(page, 'Mettre en favori').click();
  await field(page).fill('');
  await expect(items(page).filter({ hasText: /kcal/ })).toHaveText([/^\P{L}*Chili/u, /^\P{L}*Haricots maison/u, /^\P{L}*Oeuf cru/u]); // chacun son dessin d'abord
  await button(page, 'Plus : Chili').click();
  await button(page, 'Retirer des favoris').click();
  await expect(items(page).filter({ hasText: /kcal/ })).toHaveText([/^\P{L}*Haricots maison/u, /^\P{L}*Oeuf cru/u]);
});
