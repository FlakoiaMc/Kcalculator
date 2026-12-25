import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ingredient } from '../core/dish.ts';
import { totals } from '../core/nutrition.ts';
import type { FoodInput } from '../core/types.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { linkFoods, rawFood, saveLink, servedLine, type LinkLine, type LinkRecipe } from './links.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { recipeView } from './recipes.ts';

/** Riz et ail comme dans data/ingredients.csv : l'un gonfle à la cuisson, l'autre garde son poids. */
const row = (key: string, base: string, raw: string, served: string): Ingredient => ({
  ...{ key, name: base, base, raw, served, ml: null, piece: null, measures: {}, cupboard: false, season: null, fodmap: null },
});
const TABLES: RecipeTables = { ingredients: [row('rice', 'riz', '1', '2'), row('garlic', 'ail', '3', '3')], recipes: [], seasons: {}, fodmap: [], swaps: [] };
const NONE = { protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };

async function fresh() {
  const db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (source, source_code, name, kcal, protein) VALUES
    ('ciqual', '1', 'Riz blanc, cru', 350, 7), ('ciqual', '2', 'Riz blanc, cuit', 140, 3), ('ciqual', '3', 'Ail, cru', 110, 6), ('ciqual', '4', 'Beurre', 750, 1)`);
  const [raw, cooked, garlic, butter] = (await db.all<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' ORDER BY source_code")).map(({ id }) => id);
  return { db, raw: raw!, cooked: cooked!, garlic: garlic!, butter: butter! };
}
const line = (name: string, foodId: number | null, grams: number, more: Partial<LinkLine> = {}): LinkLine => ({
  ...{ id: 1, said: '', name, foodId, grams, origin: 'given', quantity: grams, unit_label: 'g', unit_amount: 1 },
  ...more,
});
const recipe = (lines: LinkLine[], more: Partial<LinkRecipe> = {}): LinkRecipe => ({
  ...{ address: 'https://exemple.fr/riz', title: 'Riz à l’ail', portions: 4, estimated: false, minutes: 25, photo: null, lines },
  ...more,
});
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} au lieu de ${expected}`);
const count = async (db: Db, table: string) => (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))!.n;

test('R10 R13 enregistrée, une recette lue pèse ce qu’on sert : les calories sont celles du cru', async () => {
  const { db, raw, cooked, garlic } = await fresh();
  const id = await saveLink(db, recipe([line('riz', raw, 200), line('ail', garlic, 10)], { photo: 'riz.jpg' }), TABLES);
  const view = (await recipeView(db, id))!;
  const { name, yield_portions, minutes, photo_file, source, source_ref } = view.recipe;
  assert.deepEqual([name, yield_portions, minutes, photo_file, source, source_ref], ['Riz à l’ail', 4, 25, 'riz.jpg', 'link', 'https://exemple.fr/riz']);
  // 200 g crus à 350 kcal font 500 g cuits à 140 ; l'ail ne change pas de poids.
  assert.deepEqual(view.lines.map((l) => [l.food_id, l.name, l.quantity, l.unit_label]), [[cooked, 'Riz blanc, cuit', 500, 'g'], [garlic, 'Ail, cru', 10, 'g']]);
  near(view.total.kcal, 700 + 11);
});

test('R13 ce que la page donne déjà cuit, ou que la table ne connaît pas, garde sa fiche et son poids', async () => {
  const { db, raw, cooked, butter } = await fresh();
  const whole = async (foodId: number, tables: RecipeTables | null) =>
    (await recipeView(db, await saveLink(db, recipe([line('x', foodId, 100)]), tables)))!.lines.map((l) => [l.food_id, l.quantity]);
  assert.deepEqual(await whole(cooked, TABLES), [[cooked, 100]]);
  assert.deepEqual(await whole(butter, TABLES), [[butter, 100]]);
  assert.deepEqual(await whole(raw, null), [[raw, 100]]); // la table n'est pas encore là
});

test('R10 un ingrédient cité deux fois fait une ligne ; une mesure choisie reste', async () => {
  const { db, raw, cooked, garlic } = await fresh();
  const lines = [line('riz', raw, 100), line('ail', garlic, 2, { unit_label: 'gousse', unit_amount: 5 }), line('riz cuit', cooked, 50)];
  const { lines: kept } = (await recipeView(db, await saveLink(db, recipe(lines), TABLES)))!;
  assert.deepEqual(kept.map((l) => [l.name, l.quantity, l.unit_label, l.unit_amount]), [['Riz blanc, cuit', 300, 'g', 1], ['Ail, cru', 2, 'gousse', 5]]);
});

test('I11 un ingrédient sans aliment garde son nom et son poids ; ses valeurs restent inconnues, jamais zéro', async () => {
  const { db, garlic } = await fresh();
  const { lines, total } = (await recipeView(db, await saveLink(db, recipe([line('ras el hanout', null, 8), line('ail', garlic, 10)]), TABLES)))!;
  assert.deepEqual(lines.map((l) => [l.food_id, l.name, l.quantity, l.kcal]), [[null, 'ras el hanout', 8, null], [garlic, 'Ail, cru', 10, 110]]);
  assert.deepEqual([total.kcal, total.kcal_unknown], [11, 1]);
});

test('R13 tout ou rien : sans nom, ni recette ni ligne', async () => {
  const { db, garlic } = await fresh();
  await assert.rejects(saveLink(db, recipe([line('ail', garlic, 10)], { title: ' ' }), TABLES), /nom/);
  assert.deepEqual([await count(db, 'recipe'), await count(db, 'recipe_line')], [0, 0]);
});

test('R13 les calories montrées avant d’enregistrer sont celles d’après', async () => {
  const { db, raw, garlic } = await fresh();
  const read = recipe([line('riz', raw, 200), line('ail', garlic, 10), line('sel', null, 1)]);
  const foods = await linkFoods(db, read.lines.map(({ foodId }) => foodId), TABLES);
  const shown = totals(read.lines.map((l) => servedLine(l, foods)), 1 / read.portions);
  assert.deepEqual(shown, (await recipeView(db, await saveLink(db, read, TABLES)))!.portion);
});

test('R13 une fiche à la pièce en compte une, quel que soit le poids lu', async () => {
  const { db } = await fresh();
  const cube: FoodInput = { name: 'Cube de bouillon', basis: 'piece', unit: null, kcal: 20, ...NONE };
  const id = await createFood(db, cube);
  const foods = await linkFoods(db, [id], TABLES);
  const { basis, quantity, unit_label } = servedLine(line('bouillon', id, 1, { unit_label: 'pièce' }), foods);
  assert.deepEqual([basis, quantity, unit_label], ['piece', 1, 'pièce']);
});

test('R23 la table rend la fiche crue d’un aliment servi ; la sienne s’il ne cuit pas ; rien si elle ne le connaît pas', async () => {
  const { db, raw, cooked, garlic, butter } = await fresh();
  assert.deepEqual(await Promise.all([cooked, raw, garlic, butter].map((id) => rawFood(db, id, TABLES))), [raw, raw, garlic, null]);
  assert.equal(await rawFood(db, cooked, null), null);
});
