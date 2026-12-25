import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portionsFor } from '../core/recipe.ts';
import type { FoodInput, Quantity } from '../core/types.ts';
import type { Db } from './db.ts';
import { createFood, deleteFood, foodById, updateFood } from './foods.ts';
import { addFood, createEntry, dayView, entryView, setEntry } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addPending, fillPending } from './products.ts';
import {
  addRecipeFood,
  changeRecipeFood,
  createRecipe,
  deleteRecipe,
  logRecipe,
  recipeView,
  removeRecipeLine,
  restoreRecipe,
  setFavorite,
  setRecipe,
  setRecipeQuantity,
} from './recipes.ts';

const DAY = '2027-01-10';
const EVENING = { day: DAY, time: '20:00' };
const q = (quantity: number, unit_label = 'g', unit_amount = 1): Quantity => ({ quantity, unit_label, unit_amount });
const input = (name: string, kcal: number | null, basis: FoodInput['basis'] = 'g'): FoodInput => ({
  ...{ name, basis, unit: null, kcal },
  ...{ protein: 10, carbs: 5, fat: 2, fiber: null, sugars: 0, salt: 0.5 },
});
const near = (actual: number | null | undefined, expected: number) =>
  assert.ok(Math.abs((actual ?? NaN) - expected) < 1e-9, `${actual} au lieu de ${expected}`);
const kcal = async (db: Db, entryId: number) => (await entryView(db, entryId))!.total.kcal;

/** Chili : 1 000 g de bœuf à 200 et 400 g de haricots à 100, soit 2 400 kcal ; 4 portions, 1 200 g cuits. */
async function fresh() {
  const db = openNode();
  await openSchema(db);
  const beef = await createFood(db, input('Boeuf haché', 200));
  const beans = await createFood(db, input('Haricots rouges', 100));
  const yogurt = await createFood(db, input('Yaourt', 60));
  const chili = await createRecipe(db, { name: 'Chili' });
  const lines = [await addRecipeFood(db, chili, beef, q(1000)), await addRecipeFood(db, chili, beans, q(400))] as const;
  await setRecipe(db, chili, { yield_portions: 4, cooked_weight: 1200 });
  return { db, beef, beans, yogurt, chili, lines };
}

test('R1 une recette porte son nom, ses lignes pour tout le plat, ses portions et son poids cuit', async () => {
  const { db, chili } = await fresh();
  const { recipe, lines, total, portion } = (await recipeView(db, chili))!;
  assert.deepEqual([recipe.name, recipe.yield_portions, recipe.cooked_weight], ['Chili', 4, 1200]);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.amounts.kcal]), [
    ['Boeuf haché', 1000, 2000],
    ['Haricots rouges', 400, 400],
  ]);
  near(total.kcal, 2400);
  near(portion.kcal, 600);
  assert.deepEqual([portion.fiber, portion.fiber_unknown], [0, 2]);
  assert.equal(await recipeView(db, chili + 1), null);
});

test('R1 le poids cuit s’efface, un nom vide ne remplace rien, une recette naît d’une portion', async () => {
  const { db, chili } = await fresh();
  await setRecipe(db, chili, { cooked_weight: null });
  await setRecipe(db, chili, { name: '  ' });
  const { recipe } = (await recipeView(db, chili))!;
  assert.deepEqual([recipe.name, recipe.yield_portions, recipe.cooked_weight], ['Chili', 4, null]);
  await setRecipe(db, chili, { name: ' Chili doux ' });
  assert.equal((await recipeView(db, chili))!.recipe.name, 'Chili doux');
  assert.equal((await recipeView(db, await createRecipe(db, { name: 'Soupe' })))!.recipe.yield_portions, 1);
  await assert.rejects(createRecipe(db, { name: ' ' }), /nom/);
});

test('R1 changer la quantité ou l’aliment d’une ligne : le poids reste, une fiche à la pièce en compte une', async () => {
  const { db, beans, yogurt, chili, lines } = await fresh();
  const pizza = await createFood(db, input('Pizza', 800, 'piece'));
  await setRecipeQuantity(db, lines[0], q(4, 'steak', 125));
  await changeRecipeFood(db, lines[0], yogurt);
  await changeRecipeFood(db, lines[1], pizza);
  const shown = async () =>
    (await recipeView(db, chili))!.lines.map((l) => [l.name, l.quantity, l.unit_label, l.basis, l.amounts.kcal]);
  assert.deepEqual(await shown(), [
    ['Yaourt', 500, 'g', 'g', 300],
    ['Pizza', 1, 'pièce', 'piece', 800],
  ]);
  await changeRecipeFood(db, lines[1], beans); // de la pièce au poids : rien à garder
  assert.deepEqual((await shown())[1], ['Haricots rouges', 100, 'g', 'g', 100]);
});

test('R1 une ligne retirée et une recette supprimée reviennent à l’identique', async () => {
  const { db, chili, lines } = await fresh();
  const dump = async () => [await db.all('SELECT * FROM recipe'), await db.all('SELECT * FROM recipe_line ORDER BY id')];
  const before = await dump();
  const line = await removeRecipeLine(db, lines[0]);
  assert.equal((await recipeView(db, chili))!.lines.length, 1);
  await restoreRecipe(db, line);
  assert.deepEqual(await dump(), before);
  const all = await deleteRecipe(db, chili);
  assert.deepEqual(await dump(), [[], []]);
  await restoreRecipe(db, all);
  await restoreRecipe(db, all);
  assert.deepEqual(await dump(), before);
});

test('R1 J15 annuler le retrait d’une ligne garde la quantité changée et l’aliment ajouté depuis', async () => {
  const { db, beef, chili, lines } = await fresh();
  const before = (await recipeView(db, chili))!.lines;
  const removed = await removeRecipeLine(db, lines[0]);
  await setRecipeQuantity(db, lines[1], q(333));
  await addRecipeFood(db, chili, beef, q(77));
  await setRecipe(db, chili, { yield_portions: 7 });
  await restoreRecipe(db, removed);
  const { recipe, lines: now } = (await recipeView(db, chili))!;
  assert.equal(recipe.yield_portions, 7);
  assert.deepEqual(now.map((l) => l.quantity).sort(), [before[0]!.quantity, 333, 77].sort());
});

test('R2 J3 noter à la portion : lignes de ma part, portions mangées, valeurs relues', async () => {
  const { db, beef, chili } = await fresh();
  await updateFood(db, beef, input('Boeuf haché', 240));
  const id = await logRecipe(db, chili, { ...EVENING, portions: 2 });
  const { entry, title, lines, total } = (await entryView(db, id))!;
  assert.deepEqual([title, entry.name, entry.meal, entry.portions, entry.needs_review], ['Chili', 'Chili', 'dinner', 2, 0]);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.kcal, l.origin]), [
    ['Boeuf haché', 500, 240, 'user'],
    ['Haricots rouges', 200, 100, 'user'],
  ]);
  near(total.kcal, 1400);
  near((await recipeView(db, chili))!.portion.kcal, 700);
  await deleteFood(db, beef); // fiche disparue : les valeurs de la ligne restent
  near(await kcal(db, await logRecipe(db, chili, { ...EVENING, portions: 1 })), 600);
});

test('R3 noter au poids : 250 g servis font 0,83 portion et 500 kcal', async () => {
  const { db, chili } = await fresh();
  const { recipe } = (await recipeView(db, chili))!;
  const portions = portionsFor({ ...recipe, cooked_weight: recipe.cooked_weight! }, 250);
  const id = await logRecipe(db, chili, { ...EVENING, portions });
  near((await entryView(db, id))!.entry.portions, 250 / 300);
  near(await kcal(db, id), 500);
});

test('J4 une recette d’une seule ligne, notée seule : sa quantité absorbe les portions', async () => {
  const { db, chili, lines } = await fresh();
  await removeRecipeLine(db, lines[1]);
  const { entry, lines: shown, total } = (await entryView(db, await logRecipe(db, chili, { ...EVENING, portions: 2 })))!;
  assert.deepEqual([entry.portions, shown[0]!.quantity, total.kcal], [1, 500, 1000]);
});

test('R4 dans une entrée en cours, la recette verse ses lignes, multipliées par les portions', async () => {
  const { db, yogurt, chili } = await fresh();
  const id = await createEntry(db, EVENING);
  await addFood(db, id, yogurt, q(100));
  assert.equal(await logRecipe(db, chili, { ...EVENING, entryId: id, portions: 1.5 }), id);
  const { entry, lines } = (await entryView(db, id))!;
  assert.deepEqual([entry.name, entry.portions], ['', 1]);
  assert.deepEqual(lines.map((l) => [l.name, l.quantity, l.position]), [
    ['Yaourt', 100, 0],
    ['Boeuf haché', 375, 1],
    ['Haricots rouges', 150, 2],
  ]);
  near(await kcal(db, id), 60 + 900);
});

test('R4 J3 un aliment ajouté après une recette compte entier, quelles que soient les portions', async () => {
  const { db, yogurt, chili } = await fresh();
  const id = await logRecipe(db, chili, { ...EVENING, portions: 250 / 300 });
  await addFood(db, id, yogurt, q(100));
  near(await kcal(db, id), 560);
  await setEntry(db, id, { portions: (2 * 250) / 300 }); // le tout, deux fois
  near(await kcal(db, id), 2 * 560);
});

test('J37 R3 une recette pesée cuite retient ce que la cuisson lui a fait perdre ; R4 l’entrée retient d’où elle vient', async () => {
  const { db, chili } = await fresh(); // 1 200 g cuits, 4 portions
  const { recipe } = (await recipeView(db, chili))!;
  const id = await logRecipe(db, chili, { ...EVENING, portions: portionsFor({ ...recipe, cooked_weight: recipe.cooked_weight! }, 250) });
  const { entry, grams } = (await entryView(db, id))!;
  assert.deepEqual([entry.from_recipe, entry.loss_g], [`recipe:${chili}`, 50]); // 350 g de lignes, 300 g cuits
  near(grams!, 250);
});

test('J37 R4 deux plats dans un repas : l’un pesé cuit, l’autre non, leur ordre ne change pas le poids de la part', async () => {
  const { db, chili, yogurt } = await fresh();
  const dessert = await createRecipe(db, { name: 'Yaourt sucré' });
  await addRecipeFood(db, dessert, yogurt, q(125));
  const weigh = async (...recipes: number[]) => {
    const id = await createEntry(db, { ...EVENING, portions: 0.5 });
    for (const recipe of recipes) await logRecipe(db, recipe, { ...EVENING, entryId: id, portions: 1 });
    return (await entryView(db, id))!.grams;
  };
  near(await weigh(chili, dessert), 425); // 300 g cuits et 125 g
  near(await weigh(dessert, chili), 425);
  near(await weigh(chili, chili), 600);
});

test('J37 J3 pesée cuite, une recette dont un aliment se compte à la pièce se compte en parts', async () => {
  const { db, chili } = await fresh();
  await addRecipeFood(db, chili, await createFood(db, input('Tortilla', 150, 'piece')), q(4, 'pièce'));
  const id = await logRecipe(db, chili, { ...EVENING, portions: 1 });
  const { entry, grams } = (await entryView(db, id))!;
  assert.deepEqual([entry.loss_g, grams], [0, null]);
});

test('R5 J37 un plat pesé cuit, enregistré comme recette, garde ce poids : autant de grammes, autant de calories', async () => {
  const { db, chili } = await fresh();
  const id = await logRecipe(db, chili, { ...EVENING, portions: 250 / 300 });
  const copy = await createRecipe(db, { name: 'Chili du dimanche', entryId: id });
  const { recipe } = (await recipeView(db, copy))!;
  assert.equal(recipe.yield_portions, 1);
  near(recipe.cooked_weight, 300);
  const again = await logRecipe(db, copy, { ...EVENING, portions: portionsFor({ ...recipe, cooked_weight: recipe.cooked_weight! }, 250) });
  near(await kcal(db, again), 500);
  // Rien n'a été pesé : rien à garder.
  const raw = await createEntry(db, EVENING);
  await addFood(db, raw, (await createFood(db, input('Riz', 130))), q(150));
  assert.equal((await recipeView(db, await createRecipe(db, { name: 'Riz', entryId: raw })))!.recipe.cooked_weight, null);
});

test('R4 P8 un produit scanné sans réseau, ajouté après une recette, compte entier une fois rempli', async () => {
  const { db, chili, yogurt } = await fresh();
  const entryId = await logRecipe(db, chili, { ...EVENING, portions: 0.5 });
  await addPending(db, entryId, '3000000000007', q(150));
  await db.run("UPDATE food SET source_code = '3000000000007' WHERE id = ?", [yogurt]);
  await fillPending(db, yogurt);
  near(await kcal(db, entryId), 300 + 90); // une demi-portion de chili, puis 150 g de yaourt, pas 75
});

test('R4 une seconde recette, ou un aliment, s’ajoute entière à une entrée de plusieurs portions', async () => {
  const { db, yogurt, chili } = await fresh();
  const id = await logRecipe(db, chili, { ...EVENING, portions: 0.5 });
  await logRecipe(db, chili, { ...EVENING, entryId: id, portions: 1 });
  near(await kcal(db, id), 900);
  const byHand = await createEntry(db, { ...EVENING, portions: 2 });
  await addFood(db, byHand, yogurt, q(100));
  await addFood(db, byHand, yogurt, q(100));
  near(await kcal(db, byHand), 120);
});

test('R4 une recette vide ne se note pas et ne laisse aucune entrée', async () => {
  const { db } = await fresh();
  const empty = await createRecipe(db, { name: 'Vide' });
  await assert.rejects(logRecipe(db, empty, { ...EVENING, portions: 1 }), /aliment/);
  assert.equal((await dayView(db, DAY)).entries.length, 0);
});

test('R5 enregistrer une entrée comme recette : ses lignes telles quelles, pour une portion', async () => {
  const { db, beef, yogurt } = await fresh();
  const id = await createEntry(db, EVENING);
  await addFood(db, id, beef, q(2, 'steak', 125));
  await addFood(db, id, yogurt, q(100));
  await setEntry(db, id, { portions: 2 });
  const { recipe, lines, total } = (await recipeView(db, await createRecipe(db, { name: 'Dîner', entryId: id })))!;
  assert.deepEqual([recipe.name, recipe.yield_portions], ['Dîner', 1]);
  assert.deepEqual(lines.map((l) => [l.food_id, l.quantity, l.unit_label, l.unit_amount]), [
    [beef, 2, 'steak', 125],
    [yogurt, 100, 'g', 1],
  ]);
  near(total.kcal, 560);
  const waiting = await createEntry(db, EVENING);
  await assert.rejects(createRecipe(db, { name: 'Rien', entryId: waiting }), /aliment/);
});

test('R12 R13 une recette garde ses minutes, sa photo et d’où elle vient ; supprimée puis annulée, elle rend tout', async () => {
  const { db, beans } = await fresh();
  const from = { source: 'link', source_ref: 'https://exemple.fr/chili' } as const;
  const id = await createRecipe(db, { name: ' Chili lu ', yield_portions: 6, minutes: 45, photo_file: 'chili.jpg', ...from });
  await addRecipeFood(db, id, beans, q(400));
  const read = async () => (await recipeView(db, id))!.recipe;
  const { name, yield_portions, minutes, photo_file, source, source_ref } = await read();
  assert.deepEqual({ name, yield_portions, minutes, photo_file, source, source_ref }, { name: 'Chili lu', yield_portions: 6, minutes: 45, photo_file: 'chili.jpg', ...from });
  const before = await recipeView(db, id);
  const gone = await deleteRecipe(db, id);
  assert.equal(await recipeView(db, id), null);
  await restoreRecipe(db, gone);
  assert.deepEqual(await recipeView(db, id), before);
  await setRecipe(db, id, { minutes: null, photo_file: null });
  const { minutes: none, photo_file: removed, source_ref: kept } = await read();
  assert.deepEqual([none, removed, kept], [null, null, from.source_ref]);
  await setRecipe(db, id, { minutes: 20, photo_file: 'autre.jpg' });
  assert.deepEqual([(await read()).minutes, (await read()).photo_file], [20, 'autre.jpg']);
});

test('R1 écrite par moi, une recette n’a ni minutes, ni photo, ni source', async () => {
  const { db, chili } = await fresh();
  const { minutes, photo_file, source, source_ref } = (await recipeView(db, chili))!.recipe;
  assert.deepEqual([minutes, photo_file, source, source_ref], [null, null, null, null]);
});

test('R5 modifier ou supprimer une recette ne change aucun repas noté', async () => {
  const { db, yogurt, chili, lines } = await fresh();
  await logRecipe(db, chili, { ...EVENING, portions: 1 });
  const before = await dayView(db, DAY);
  await setRecipeQuantity(db, lines[0], q(500));
  await changeRecipeFood(db, lines[1], yogurt);
  await setRecipe(db, chili, { name: 'Autre', yield_portions: 2 });
  assert.deepEqual(await dayView(db, DAY), before);
  await deleteRecipe(db, chili);
  // Tout ce qui se montre est resté ; seul le renvoi à une recette qui n'est plus s'en va.
  const [{ entry, ...meal }] = (await dayView(db, DAY)).entries as [(typeof before.entries)[number]];
  const [{ entry: noted, ...same }] = before.entries as [(typeof before.entries)[number]];
  assert.deepEqual([meal, entry], [same, { ...noted, from_recipe: null }]);
});

test('R5 J27 supprimée, une recette laisse son image aux repas notés, et son numéro ne leur donne pas celle de la suivante', async () => {
  const { db, beef, chili } = await fresh();
  await setRecipe(db, chili, { photo_file: 'chili.jpg' });
  await logRecipe(db, chili, { ...EVENING, portions: 1 });
  const meal = async () => (await dayView(db, DAY)).entries[0]!;
  const before = await meal();
  assert.equal(before.picture.photo, 'chili.jpg');
  const gone = await deleteRecipe(db, chili);
  assert.deepEqual((await meal()).picture, before.picture);
  const next = await createRecipe(db, { name: 'Autre', photo_file: 'autre.jpg' });
  assert.equal(next, chili); // SQLite rend le numéro libéré
  await addRecipeFood(db, next, beef, q(100));
  assert.deepEqual((await meal()).picture, before.picture);
  await restoreRecipe(db, gone);
  const { entry, picture } = await meal();
  assert.deepEqual([entry.from_recipe, entry.photo_file, picture], [`recipe:${next + 1}`, null, before.picture]);
});

test('R5 J27 une recette de la bibliothèque modifiée, puis supprimée : ses repas gardent la photo de l’originale', async () => {
  const { db, chili } = await fresh();
  await setRecipe(db, chili, { source: 'mealdb', source_ref: '53006' });
  await logRecipe(db, chili, { ...EVENING, portions: 1 });
  const picture = async () => (await dayView(db, DAY)).entries[0]!.picture;
  const before = await picture();
  assert.equal(before.dish, 'mealdb:53006');
  await deleteRecipe(db, chili);
  assert.deepEqual(await picture(), before);
});

test('R6 une étoile se met et s’enlève, sur un aliment comme sur une recette', async () => {
  const { db, beef, chili } = await fresh();
  const stars = async () => [(await foodById(db, beef))!.food.is_favorite, (await recipeView(db, chili))!.recipe.is_favorite];
  await setFavorite(db, { foodId: beef }, true);
  assert.deepEqual(await stars(), [1, 0]);
  await setFavorite(db, { recipeId: chili }, true);
  await setFavorite(db, { foodId: beef }, false);
  assert.deepEqual(await stars(), [0, 1]);
});
