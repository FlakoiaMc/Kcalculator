import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import { letterAnswer } from '../../../e2e/bibliotheque.ts';
import { addDays, dayOf, timeOf } from '../../core/day.ts';
import { timeIn } from '../../core/meal.ts';
import type { FoodInput } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { ciqualFoods, myRecipes } from '../../db/dishes.ts';
import { createFood } from '../../db/foods.ts';
import { createEntry, addFood, dayView, entryView } from '../../db/journal.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { addRecipeFood, createRecipe, setRecipe } from '../../db/recipes.ts';
import { applyReference, readReference } from '../../db/reference.ts';
import { saveTargets } from '../../db/targets.ts';
import { classify, type ClassifyContext } from '../../recipes/classify.ts';
import { buildRecipe, readMeals } from '../../recipes/library.ts';
import { dishOf } from '../../recipes/mine.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import type { ShelfDish } from '../library.ts';
import { connect } from '../live.ts';
import { goTab, push, setDay, useNav } from '../nav.ts';
import { undoToast, useToast } from '../toast.ts';
import { addAndGoHome, leftAfter, noteDish } from './log.ts';
import { shownOf } from './shown.ts';

const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const today = dayOf(new Date());
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });

let db: Db;
let context: ClassifyContext;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  const file = openNode('public/ciqual.sqlite');
  await applyReference(db, await readReference(file));
  await file.close();
  connect(db);
  goTab('recipes');
  setDay(today);
  context = { tables, foods: await ciqualFoods(db), month: 12, choices: {} };
});

/** Une recette de la bibliothèque des essais, comme src/ui/library.ts la calcule. */
function shelved(id: string): ShelfDish {
  const meal = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => readMeals(letterAnswer(letter))).find((one) => one.id === id)!;
  const recipe = buildRecipe(meal, tables, context.foods).recipe!;
  return { ...recipe, photo_file: null, mealId: id, ...classify(recipe.ref, recipe, context) };
}
/** Une des miennes. */
async function owned(id: number): Promise<ShelfDish> {
  const recipe = (await myRecipes(db)).find((one) => one.id === id)!;
  const dish = dishOf(recipe, tables);
  const ref = `recipe:${id}`;
  return { ...dish, ref, portions: recipe.yield_portions, photo: null, photo_file: null, source: null, mealId: null, ...classify(ref, dish, context) };
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} et non ${b}`);
const codeOf = async (code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id;

test('R11 A17 une part de la bibliothèque se note servie, dans sa section, à son heure, et vaut ce que dit la fiche', async () => {
  const dish = shelved('53006');
  const { entry, total, grams } = (await entryView(db, await noteDish(dish, { section: 'breakfast' })))!;
  assert.deepEqual([entry.day, entry.meal, entry.time], [today, 'breakfast', timeIn('breakfast', timeOf(new Date()))]);
  assert.deepEqual([entry.name, entry.portions, entry.from_recipe], ['Moussaka', 1, 'mealdb:53006']);
  near(total.kcal, dish.totals.kcal);
  near(grams!, dish.grams!);
});

test('R17 la version low FODMAP se note sans ce qu’elle retire', async () => {
  const dish = shelved('53011');
  const { entry, lines, total } = (await entryView(db, await noteDish(dish, { adapted: true, portions: 2 })))!;
  assert.deepEqual([entry.name, entry.portions, lines.length], [dish.title, 2, dish.lines.length - 1]);
  assert.ok(lines.every(({ name }) => !/^Ail\b/.test(name)));
  near(total.kcal, 2 * shownOf(dish, true).totals.kcal);
});

test('R17 une des miennes, adaptée, garde ses propres fiches : la note vaut ce que montre la fiche', async () => {
  // Du bœuf noté cru, et mon riz à moi : la table les connaît, sous d'autres valeurs.
  const RICE: FoodInput = { name: 'Riz', basis: 'g', unit: null, kcal: 200, protein: 4, carbs: 40, fat: 2, fiber: 1, sugars: 0, salt: 0 };
  const id = await createRecipe(db, { name: 'Bol' });
  await addRecipeFood(db, id, await createFood(db, RICE), { quantity: 2, unit_label: 'bol', unit_amount: 150 });
  await addRecipeFood(db, id, await codeOf('6254'), g(300));
  await addRecipeFood(db, id, await codeOf('11000'), g(6)); // l'ail
  await setRecipe(db, id, { yield_portions: 2 });
  const dish = await owned(id);
  assert.deepEqual(dish.adapted!.version.changes.map(({ to }) => to), [null]);
  const view = (await entryView(db, await noteDish(dish, { adapted: true })))!;
  assert.deepEqual(view.lines.map((line) => [line.quantity, line.unit_label]), [[1, 'bol'], [150, 'g']]);
  near(view.total.kcal, shownOf(dish, true).totals.kcal);
  assert.equal(view.entry.from_recipe, `recipe:${id}`);
  // Telle quelle, elle se note comme avant (R2), ail compris.
  assert.equal((await entryView(db, await noteDish(dish, {})))!.lines.length, 3);
});

test('R4 dans une entrée en cours, elle verse ses lignes pour une part', async () => {
  const entryId = await createEntry(db, { day: today, time: '12:30' });
  await addFood(db, entryId, await codeOf('11000'), g(5));
  assert.equal(await noteDish(shelved('52915'), { entryId }), entryId);
  assert.equal((await entryView(db, entryId))!.lines.length, 4);
});

test('R11 le jour est celui de l’accueil si on en vient, sinon aujourd’hui', async () => {
  const past = addDays(today, -3);
  goTab('home');
  setDay(past);
  const dayOfEntry = async (id: number) => (await entryView(db, id))!.entry.day;
  assert.equal(await dayOfEntry(await noteDish(shelved('52915'), {})), past);
  goTab('recipes');
  assert.equal(await dayOfEntry(await noteDish(shelved('52915'), {})), today);
});

test('R11 « Il te restera » dit à l’avance ce que dira l’accueil ; sans cible, rien', async () => {
  const dish = shelved('53006');
  assert.equal(await leftAfter(db, today, dish.totals), null);
  await saveTargets(db, { kcal: 1961, protein: 150, carbs: 192, fat: 66 }, addDays(today, -7));
  const id = await createEntry(db, { day: today, time: '08:00' });
  await addFood(db, id, await codeOf('6255'), g(133.3));
  const { kcal, unknown } = (await leftAfter(db, today, dish.totals))!;
  assert.equal(unknown, false);
  await noteDish(dish, {});
  assert.equal(kcal, 1961 - Math.round((await dayView(db, today)).total!.kcal));
  assert.equal((await leftAfter(db, today, { ...dish.totals, kcal_unknown: 1 }))!.unknown, true);
});

test('R11 « Ajouter au soir » note, revient à l’accueil au bon jour, l’annonce, et s’annule', async () => {
  setDay(addDays(today, -3)); // l'accueil était resté sur un jour passé
  push({ name: 'dish', ref: 'mealdb:53006' });
  await addAndGoHome(shelved('53006'), { adapted: false, section: 'dinner' });
  const { tab, day, layers } = useNav.getState();
  assert.deepEqual([tab, day, layers.length], ['home', today, 0]);
  assert.equal(useToast.getState().current?.text, 'Moussaka ajoutée au soir');
  assert.deepEqual((await dayView(db, today)).entries.map(({ title, entry }) => [title, entry.meal]), [['Moussaka', 'dinner']]);
  undoToast();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual((await dayView(db, today)).entries, []);
});
