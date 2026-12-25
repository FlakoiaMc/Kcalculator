import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FoodInput } from '../core/types.ts';
import type { Db } from './db.ts';
import { adoptDish, ciqualFoods, logDish, myRecipes, setStar, starred } from './dishes.ts';
import { createFood, updateFood } from './foods.ts';
import { addFood, createEntry, entryView } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addRecipeFood, createRecipe, logRecipe, recipeView, setRecipe } from './recipes.ts';
import { putInStock, stockNow, takeFromStock } from './stock.ts';

const NIGHT = { day: '2026-12-25', time: '19:30' };
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const YOGURT: FoodInput = { name: 'Yaourt', basis: 'g', unit: null, kcal: 60, protein: 4, carbs: 5, fat: 3, fiber: null, sugars: null, salt: null };
const MOUSSAKA = { ref: 'mealdb:53006', title: 'Moussaka', lines: [{ code: '6255', grams: 112 }, { code: '20002', grams: 63 }] };

async function fresh(): Promise<Db> {
  const db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (source, source_code, name, kcal, family) VALUES
    ('ciqual', '6255', 'Boeuf haché, cuit', 240, 'red_meat'), ('ciqual', '20002', 'Aubergine, cuite', 28, 'vegetable')`);
  return db;
}

test('A17 R4 une recette de la bibliothèque se note aliment par aliment, sous son nom, avec de quoi retrouver sa photo', async () => {
  const db = await fresh();
  const { entry, title, lines, grams, total } = (await entryView(db, await logDish(db, MOUSSAKA, { ...NIGHT, portions: 1 })))!;
  assert.deepEqual([title, entry.meal, entry.from_recipe, entry.portions, entry.loss_g], ['Moussaka', 'dinner', 'mealdb:53006', 1, 0]);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.origin]), [['Boeuf haché, cuit', 112, 'user'], ['Aubergine, cuite', 63, 'user']]);
  assert.equal(grams, 175);
  assert.ok(Math.abs(total.kcal - (112 * 2.4 + 63 * 0.28)) < 1e-9);
});

test('J3 R4 deux parts notées : les lignes de ma part doublent ; dans une entrée en cours, elles la rejoignent', async () => {
  const db = await fresh();
  const two = (await entryView(db, await logDish(db, MOUSSAKA, { ...NIGHT, portions: 2 })))!;
  assert.deepEqual([two.entry.portions, two.lines.map((l) => l.quantity)], [2, [224, 126]]);
  const id = await createEntry(db, NIGHT);
  await addFood(db, id, await createFood(db, YOGURT), g(100));
  assert.equal(await logDish(db, MOUSSAKA, { ...NIGHT, entryId: id, portions: 0.5 }), id);
  const { entry, lines } = (await entryView(db, id))!;
  assert.deepEqual([entry.name, entry.from_recipe, lines.map((l) => l.quantity)], ['', null, [100, 56, 31.5]]);
});

test('A17 le même aliment à deux endroits de la recette fait une ligne ; seul, il prend les portions (J4)', async () => {
  const db = await fresh();
  const twice = { ...MOUSSAKA, lines: [{ code: '20002', grams: 40 }, { code: '20002', grams: 23 }] };
  const { entry, lines } = (await entryView(db, await logDish(db, twice, { ...NIGHT, portions: 2 })))!;
  assert.deepEqual([entry.portions, lines.map((l) => l.quantity)], [1, [126]]);
});

test('R17 la version low FODMAP d’une des miennes garde ses fiches et leurs mesures ; la recette passe en tête des miennes', async () => {
  const db = await fresh();
  const yogurt = await createFood(db, YOGURT);
  const [first, second] = [await createRecipe(db, { name: 'Bol' }), await createRecipe(db, { name: 'Autre' })];
  for (const id of [first, second]) await addRecipeFood(db, id, yogurt, g(100));
  const pot = { foodId: yogurt, q: { quantity: 1, unit_label: 'pot', unit_amount: 125 } };
  const mine = { ref: `recipe:${first}`, title: 'Bol', lines: [pot, { code: '20002', grams: 63 }] };
  const { entry, lines } = (await entryView(db, await logDish(db, mine, { ...NIGHT, portions: 2 })))!;
  assert.deepEqual([entry.name, entry.from_recipe, entry.portions], ['Bol', `recipe:${first}`, 2]);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.unit_label, l.unit_amount]), [['Yaourt', 2, 'pot', 125], ['Aubergine, cuite', 126, 'g', 1]]);
  assert.deepEqual((await myRecipes(db)).map(({ id }) => id), [first, second]);
});

test('A17 un aliment absent de la base ne note rien', async () => {
  const db = await fresh();
  await assert.rejects(logDish(db, { ...MOUSSAKA, lines: [{ code: '1', grams: 5 }] }, { ...NIGHT, portions: 1 }), /se prépare/);
  assert.deepEqual(await db.all('SELECT * FROM entry'), []);
});

test('R12 R23 mes recettes viennent avec le code et la famille de leurs aliments ; vides, elles ne se proposent pas', async () => {
  const db = await fresh();
  await createRecipe(db, { name: 'Vide' });
  const id = await createRecipe(db, { name: 'Bol' });
  await addRecipeFood(db, id, 1, g(200));
  await addRecipeFood(db, id, await createFood(db, YOGURT), g(100));
  await setRecipe(db, id, { yield_portions: 2 });
  const [bowl, ...rest] = await myRecipes(db);
  assert.deepEqual(rest, []);
  assert.deepEqual([bowl!.name, bowl!.yield_portions, bowl!.source, bowl!.minutes], ['Bol', 2, null, null]);
  assert.deepEqual(bowl!.lines.map((l) => [l.name, l.code, l.family, l.kcal]), [['Boeuf haché, cuit', '6255', 'red_meat', 240], ['Yaourt', null, null, 60]]);
  assert.equal((await ciqualFoods(db)).get('20002')!.family, 'vegetable');
});

test('R4 mes recettes se proposent la dernière notée d’abord, aux valeurs des fiches d’aujourd’hui', async () => {
  const db = await fresh();
  const yogurt = await createFood(db, YOGURT);
  const [bowl, soup] = [await createRecipe(db, { name: 'Bol' }), await createRecipe(db, { name: 'Soupe' })];
  for (const id of [bowl, soup]) await addRecipeFood(db, id, yogurt, g(100));
  const names = async () => (await myRecipes(db)).map(({ name }) => name);
  await logRecipe(db, bowl, { ...NIGHT, portions: 1 });
  assert.deepEqual(await names(), ['Bol', 'Soupe']);
  await new Promise((done) => setTimeout(done, 5)); // deux notées à la même milliseconde se suivraient mal
  await logRecipe(db, soup, { ...NIGHT, portions: 1 });
  assert.deepEqual(await names(), ['Soupe', 'Bol']);
  await updateFood(db, yogurt, { ...YOGURT, kcal: 75 });
  assert.deepEqual((await myRecipes(db)).map(({ lines }) => lines.map(({ kcal }) => kcal)), [[75], [75]]);
});

const ORIGINAL = { ...MOUSSAKA, portions: 4, minutes: 30 };

test('R12 modifier une recette de la bibliothèque la copie dans les miennes, pour tout le plat, en grammes servis ; deux fois, une seule', async () => {
  const db = await fresh();
  const id = await adoptDish(db, ORIGINAL);
  assert.equal(await adoptDish(db, ORIGINAL), id);
  const [mine, ...rest] = await myRecipes(db);
  assert.deepEqual(rest, []);
  assert.deepEqual([mine!.id, mine!.name, mine!.yield_portions, mine!.minutes, mine!.source, mine!.source_ref], [id, 'Moussaka', 4, 30, 'mealdb', '53006']);
  assert.deepEqual(mine!.lines.map((l) => [l.name, l.code, l.quantity, l.unit_label]), [['Boeuf haché, cuit', '6255', 448, 'g'], ['Aubergine, cuite', '20002', 252, 'g']]);
  assert.ok(Math.abs((await recipeView(db, id))!.portion.kcal - (112 * 2.4 + 63 * 0.28)) < 1e-9); // une part vaut ce que disait la fiche
  assert.equal(mine!.photo_file, null);
});

test('R12 étoilée, la recette modifiée le reste ; l’original n’a plus d’étoile à lui', async () => {
  const db = await fresh();
  await setStar(db, 'mealdb:53006', true);
  await setStar(db, 'mealdb:52773', true);
  await adoptDish(db, ORIGINAL);
  assert.deepEqual(await starred(db), ['mealdb:52773']);
  assert.equal((await myRecipes(db))[0]!.is_favorite, 1);
  await adoptDish(db, { ...ORIGINAL, ref: 'mealdb:1' });
  assert.equal((await myRecipes(db)).find(({ source_ref }) => source_ref === '1')!.is_favorite, 0);
});

test('R12 un aliment absent de la base ne copie rien', async () => {
  const db = await fresh();
  await assert.rejects(adoptDish(db, { ...ORIGINAL, lines: [{ code: '1', grams: 5 }] }), /se prépare/);
  assert.deepEqual(await db.all('SELECT * FROM recipe'), []);
});

test('R12 une étoile de la bibliothèque ne recopie rien : la base ne garde que son numéro', async () => {
  const db = await fresh();
  await setStar(db, 'mealdb:53006', true);
  await setStar(db, 'mealdb:53006', true);
  assert.deepEqual(await starred(db), ['mealdb:53006']);
  assert.deepEqual(await myRecipes(db), []);
  await setStar(db, 'mealdb:53006', false);
  assert.deepEqual(await starred(db), []);
});

test('R12 les étoilées : la dernière notée d’abord, puis les jamais notées, la dernière étoilée en tête', async () => {
  const db = await fresh();
  for (const [i, id] of [53006, 52773, 52908, 52841].entries())
    await db.run('INSERT INTO recipe_star (ref, created_at) VALUES (?, ?)', [`mealdb:${id}`, `2026-12-0${i + 1}T10:00:00.000Z`]);
  await logDish(db, MOUSSAKA, { ...NIGHT, portions: 1 });
  await logDish(db, { ...MOUSSAKA, ref: 'mealdb:52773' }, { day: NIGHT.day, time: '12:30', portions: 1 });
  assert.deepEqual(await starred(db), ['mealdb:53006', 'mealdb:52773', 'mealdb:52841', 'mealdb:52908']);
});

test('F4 F5 le frigo et les placards se remplissent et se vident, par aliment', async () => {
  const db = await fresh();
  const item = (place: 'fridge' | 'cupboard', key: string, seen_on: string | null = null) => ({ place, key, name: key, food_id: null, seen_on });
  await putInStock(db, [item('fridge', 'aubergine', '2026-12-25'), item('cupboard', 'riz'), item('cupboard', 'huile')]);
  await putInStock(db, [item('fridge', 'aubergine', '2026-12-26')]);
  await takeFromStock(db, 'cupboard', 'huile');
  assert.deepEqual(await stockNow(db), { fridge: new Set(['aubergine']), cupboard: new Set(['riz']) });
});
