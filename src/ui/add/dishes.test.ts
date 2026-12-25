import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { letterAnswer } from '../../../e2e/bibliotheque.ts';
import { ciqualFoods, logDish, myRecipes } from '../../db/dishes.ts';
import { entryView } from '../../db/journal.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { addRecipeFood, createRecipe } from '../../db/recipes.ts';
import { applyReference, readReference } from '../../db/reference.ts';
import { classify, indexOf, type ClassifyContext } from '../../recipes/classify.ts';
import { buildRecipe, readMeals } from '../../recipes/library.ts';
import { dishOf } from '../../recipes/mine.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import type { ShelfDish } from '../library.ts';
import { dishesFor, partKcal, partOf, partText } from './dishes.ts';

const db = openNode();
await openSchema(db);
await applyReference(db, await readReference(openNode('public/ciqual.sqlite')));
const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const about: ClassifyContext = { tables, foods: await ciqualFoods(db), month: 12, choices: {} };
const code = async (of: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [of]))!.id;
const mineId = await createRecipe(db, { name: 'Ma moussaka' });
await addRecipeFood(db, mineId, await code('6254'), { quantity: 300, unit_label: 'g', unit_amount: 1 });

const theirs = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => readMeals(letterAnswer(letter))).map((meal): ShelfDish => {
  const recipe = buildRecipe(meal, tables, about.foods).recipe!;
  return { ...recipe, photo_file: null, mealId: meal.id, ...classify(recipe.ref, recipe, about) };
});
const mine = (await myRecipes(db)).map((recipe): ShelfDish => {
  const [ref, dish] = [`recipe:${recipe.id}`, dishOf(recipe, tables)];
  return { ...dish, ref, portions: 1, photo: null, photo_file: null, source: null, mealId: null, ...classify(ref, dish, about) };
});
const dishes = [...mine, ...theirs];
const library = { ...indexOf(dishes), byRef: new Map(dishes.map((dish) => [dish.ref, dish])) };
const titles = (query: string) => dishesFor(query, library).map(({ title }) => title);
const moussaka = library.byRef.get('mealdb:53006')!;

test('A18 R4 un plat se cherche par son titre : les miennes d’abord, puis la bibliothèque, chacune une fois', () => {
  assert.deepEqual(titles('moussaka'), ['Ma moussaka', 'Moussaka', 'Moussaka de pommes de terre']);
  assert.deepEqual(titles('mous'), ['Ma moussaka', 'Moussaka', 'Moussaka de pommes de terre']);
  assert.deepEqual(titles('moussaka pommes de terre'), ['Moussaka de pommes de terre']);
});

test('A18 ni par un ingrédient, ni par la moitié de ses mots, ni sous deux lettres ; une faute, si rien d’autre', () => {
  assert.deepEqual(titles('aubergine'), []);
  assert.deepEqual(titles('moussaka végétarienne au tofu'), []);
  assert.deepEqual(titles('m'), []);
  assert.deepEqual(titles('ratatouile'), ['Ratatouille']);
});

test('A18 R20 avec « Low FODMAP strict », la bibliothèque ne propose que ce qui est admis ou s’adapte ; mes recettes restent', async () => {
  const strict = (query: string) => dishesFor(query, { ...library, strict: true }).map(({ title }) => title);
  assert.deepEqual([titles('ratatouille'), strict('ratatouille')], [['Ratatouille'], []]); // trop d'oignon pour s'en passer
  for (const title of strict('moussaka').slice(1)) assert.ok(theirs.some((dish) => dish.title === title && (dish.check!.ok || dish.adapted)), title);
  assert.equal(strict('moussaka')[0], 'Ma moussaka');
});

test('A18 quatre au plus', () => {
  const many = dishes.flatMap((dish) => [1, 2, 3, 4, 5].map((i) => ({ ...dish, ref: `mealdb:${i}${dish.ref.split(':')[1]}`, card: { ...dish.card, ref: `mealdb:${i}${dish.ref.split(':')[1]}` } })));
  assert.equal(dishesFor('moussaka', { ...indexOf(many), byRef: new Map(many.map((dish) => [dish.ref, dish])) }).length, 4);
});

test('A18 une part : ses calories, son poids, ses quatre aliments les plus lourds, et autant d’aliments qu’une fois notée', async () => {
  const part = partOf(moussaka, false);
  assert.deepEqual([partKcal(part), partText(part), part.count], ['463\u00a0kcal', '1 part, 429\u00a0g', 8]);
  assert.deepEqual(part.pictured.map(({ name }) => name).toSorted(), ['Aubergine', 'Bœuf', 'Pomme de terre', 'Tomate']);
  const lines = part.pictured.length && moussaka.lines.map(({ ingredient, grams }) => ({ code: ingredient!.served, grams: grams! }));
  const entry = await entryView(db, await logDish(db, { ref: moussaka.ref, title: 'Moussaka', lines: lines || [] }, { day: '2026-12-24', time: '12:30', portions: 1 }));
  assert.equal(entry!.lines.length, part.count);
});

test('A18 R17 avec « Low FODMAP strict », la part de sa version adaptée', () => {
  const dish = library.byRef.get('mealdb:53011')!;
  const [plain, adapted] = [partOf(dish, false), partOf(dish, true)];
  assert.deepEqual([plain.adapted, adapted.adapted, adapted.count], [false, true, plain.count - 1]);
  assert.ok(adapted.grams! < plain.grams!);
});

test('A18 règle 3 : un poids inconnu ne se dit pas, des calories inconnues se disent', () => {
  const totals = { ...moussaka.totals };
  assert.equal(partText({ grams: null }), '1 part');
  assert.equal(partKcal({ totals: { ...totals, kcal: 200, kcal_unknown: 1 } }), 'au moins 200\u00a0kcal');
  assert.equal(partKcal({ totals: { ...totals, kcal: 0, kcal_unknown: 2 } }), '?\u00a0kcal');
});
