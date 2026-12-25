import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Db } from './db.ts';
import { logDish, setStar } from './dishes.ts';
import { createFood, quantitiesToAdd } from './foods.ts';
import { addFood, copyEntries, createEntry, entryView, setEntry } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addPackaged, saveParts } from './parts.ts';
import { noteMeal, recentDishes, recents } from './recent.ts';
import { addRecipeFood, createRecipe, logRecipe, setFavorite } from './recipes.ts';

const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const at = { day: '2026-12-24', time: '12:30' };

let db: Db;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
});
const food = (name: string, kcal: number | null = 100) => createFood(db, { ...NOTHING, name, basis: 'g', kcal, unit: null });
const ciqual = async (code: string) =>
  (await db.run("INSERT INTO food (source, source_code, name, basis, kcal, protein, carbs, fat) VALUES ('ciqual', ?1, ?1, 'g', 100, 1, 1, 1)", [code])).lastId;
/** Un plat préparé, et ses aliments s'ils sont connus. */
async function packaged(name: string, ...parts: string[]): Promise<number> {
  const { lastId } = await db.run("INSERT INTO food (source, source_code, name, basis, kcal, is_dish) VALUES ('off', ?1, ?1, 'g', 130, 1)", [name]);
  if (parts.length) await saveParts(db, lastId, parts.map((code) => ({ code, share: 1 / parts.length })));
  return lastId;
}
const eat = async (foodId: number, grams = 100, when = at) => {
  const entryId = await createEntry(db, when);
  await addFood(db, entryId, foodId, g(grams));
  return entryId;
};
/** Une entrée remplie par Claude. */
const fromClaude = async (name: string, ...foods: number[]) => {
  const entryId = await createEntry(db, { ...at, name, photo_file: 'plat.jpg' });
  await db.run("INSERT INTO analysis (entry_id, kind, state) VALUES (?, 'photo', 'done')", [entryId]);
  for (const foodId of foods) await addFood(db, entryId, foodId, g(77), 'seen');
  return entryId;
};
const keys = async () => (await recents(db)).map(({ kind, id }) => `${kind} ${id}`);

test('A10 R4 le dernier noté d’abord ; une ligne ajoutée ce matin à un vieux repas reste la dernière', async () => {
  const [rice, egg, bean] = [await food('Riz'), await food('Oeuf'), await food('Haricots')];
  const old = await eat(rice);
  await db.run("UPDATE entry SET created_at = '2026-12-22T12:00:00Z'");
  await eat(bean);
  await addFood(db, old, egg, g(100));
  assert.deepEqual(await keys(), [`food ${egg}`, `food ${bean}`, `food ${rice}`]);
});

test('A10 née d’une recette, d’un emballage décomposé ou de Claude, une entrée compte pour un seul plat', async () => {
  const [rice, beef, leek] = [await food('Riz'), await food('Bœuf'), await ciqual('leek')];
  await eat(rice);
  const chili = await createRecipe(db, { name: 'Chili' });
  await addRecipeFood(db, chili, beef, g(500));
  await addRecipeFood(db, chili, rice, g(300));
  const recipe = await logRecipe(db, chili, { ...at, portions: 1 });
  const library = await logDish(db, { ref: 'mealdb:53006', title: 'Moussaka', lines: [{ code: 'leek', grams: 80 }] }, { ...at, portions: 1 });
  const box = await createEntry(db, at);
  await addPackaged(db, box, await packaged('Gratin', 'leek'), g(300));
  const photo = await fromClaude('Bol poulet', beef, leek);
  assert.deepEqual(await keys(), [`entry ${photo}`, `entry ${box}`, `entry ${library}`, `entry ${recipe}`, `food ${rice}`]);
  assert.deepEqual((await recents(db)).map(({ ref }) => ref).slice(2, 4), ['mealdb:53006', `recipe:${chili}`]);
});

test('R6 A10 un plat dont la recette a son étoile le dit, la mienne comme celle de la bibliothèque', async () => {
  await ciqual('leek');
  const chili = await createRecipe(db, { name: 'Chili' });
  await addRecipeFood(db, chili, await food('Bœuf'), g(500));
  await logRecipe(db, chili, { ...at, portions: 1 });
  await logDish(db, { ref: 'mealdb:53006', title: 'Moussaka', lines: [{ code: 'leek', grams: 80 }] }, { ...at, portions: 1 });
  await fromClaude('Bol', await food('Riz'));
  const stars = async () => (await recents(db)).map(({ starred }) => starred);
  assert.deepEqual(await stars(), [0, 0, 0]);
  await setFavorite(db, { recipeId: chili }, true);
  await setStar(db, 'mealdb:53006', true);
  assert.deepEqual(await stars(), [0, 1, 1]);
});

test('A10 le même plat, noté plusieurs fois ou copié, ne revient qu’une fois : sa dernière note', async () => {
  const beef = await food('Bœuf');
  await ciqual('leek');
  const moussaka = { ref: 'mealdb:53006', title: 'Moussaka', lines: [{ code: 'leek', grams: 80 }] };
  await logDish(db, moussaka, { ...at, portions: 1 });
  const photo = await fromClaude('Bol poulet', beef);
  const last = await logDish(db, moussaka, { ...at, day: '2026-12-25', portions: 2 });
  const { created: [copy] } = await copyEntries(db, [photo], { day: '2026-12-25' });
  assert.deepEqual(await keys(), [`entry ${copy}`, `entry ${last}`]);
});

test('A10 un repas noté aliment par aliment, à la main, donne ses aliments, même s’il a un nom', async () => {
  const [rice, tuna] = [await food('Riz'), await food('Thon')];
  const entryId = await eat(rice);
  await addFood(db, entryId, tuna, g(80));
  await setEntry(db, entryId, { name: 'Déjeuner' });
  assert.deepEqual(await keys(), [`food ${tuna}`, `food ${rice}`]);
  const waiting = await createEntry(db, { ...at, name: 'Déjeuner' });
  await db.run("INSERT INTO analysis (entry_id, kind, state) VALUES (?, 'text', 'cancelled')", [waiting]);
  await addFood(db, waiting, rice, g(50)); // l'attente annulée, l'utilisateur l'a rempli lui-même
  assert.deepEqual(await keys(), [`food ${rice}`, `food ${tuna}`]);
});

test('A10 un emballage décomposé dans un repas commencé à la main y compte pour un produit', async () => {
  const rice = await food('Riz');
  await ciqual('leek');
  const gratin = await packaged('Gratin', 'leek');
  await addPackaged(db, await eat(rice), gratin, g(300));
  assert.deepEqual(await keys(), [`food ${gratin}`, `food ${rice}`]);
});

test('A10 R4 une recette versée dans un repas en cours y est aussi, une seule fois si elle a déjà fait un repas', async () => {
  const [rice, beef] = [await food('Riz'), await food('Bœuf')];
  const chili = await createRecipe(db, { name: 'Chili' });
  await addRecipeFood(db, chili, beef, g(500));
  await logRecipe(db, chili, { ...at, portions: 1, entryId: await eat(rice) });
  assert.equal((await keys())[0], `recipe ${chili}`);
  const alone = await logRecipe(db, chili, { ...at, portions: 1 });
  assert.deepEqual((await keys()).filter((key) => !key.startsWith('food')), [`entry ${alone}`]);
});

test('A11 A10 les aliments d’un plat ne changent pas la dernière quantité', async () => {
  const [rice, leek] = [await food('Riz'), await ciqual('leek')];
  await eat(rice, 150);
  await fromClaude('Bol', rice);
  await addPackaged(db, await eat(rice, 160), await packaged('Gratin', 'leek'), g(300));
  const quantities = await quantitiesToAdd(db, [rice, leek]);
  assert.deepEqual([quantities.get(rice), quantities.get(leek)], [g(160), g(100)]);
});

test('A11 P14 un plat préparé propose sa part, jamais la dernière quantité ni 100 g', async () => {
  const gratin = await packaged('Gratin');
  await eat(gratin, 120);
  assert.deepEqual((await quantitiesToAdd(db, [gratin])).get(gratin), g(300));
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, position, origin) VALUES (?, 'part (250 g)', 'autre', 250, 0, 'package')", [gratin]);
  assert.deepEqual((await quantitiesToAdd(db, [gratin])).get(gratin), { quantity: 1, unit_label: 'part (250 g)', unit_amount: 250 });
});

test('A10 le plat tel qu’il a été mangé, et la photo que sa copie n’a pas', async () => {
  const [beef, rice] = [await food('Bœuf', 200), await food('Riz')];
  const photo = await fromClaude('Bol poulet', beef, rice);
  await setEntry(db, photo, { portions: 2 });
  const { created: [copy] } = await copyEntries(db, [photo], { day: '2026-12-25' });
  const [dish] = await recentDishes(db, [copy!, 999]);
  assert.deepEqual([dish!.title, dish!.lines.length, dish!.total.kcal, dish!.picture.photo], ['Bol poulet', 2, 462, 'plat.jpg']);
});

test('A10 son + le note à nouveau : une entrée à lui, au jour et à l’heure dits', async () => {
  const source = await fromClaude('Bol poulet', await food('Bœuf', 200), await food('Riz'));
  const id = await noteMeal(db, source, { day: '2026-12-25', time: '08:00' });
  const { entry, lines, total } = (await entryView(db, id))!;
  assert.deepEqual([entry.day, entry.time, entry.meal, entry.name, lines.length, total.kcal], ['2026-12-25', '08:00', 'breakfast', 'Bol poulet', 2, 231]);
  await assert.rejects(noteMeal(db, 999, at), /n’existe plus/);
});

test('A10 J5 R4 dans une entrée en cours, il y verse ses aliments, à la quantité qu’on en avait mangée', async () => {
  const [beef, rice, apple] = [await food('Bœuf', 200), await food('Riz'), await food('Pomme')];
  const source = await fromClaude('Bol poulet', beef, rice);
  await setEntry(db, source, { portions: 2 });
  const chili = await createRecipe(db, { name: 'Compote' });
  await addRecipeFood(db, chili, apple, g(100));
  await addRecipeFood(db, chili, rice, g(10));
  const current = await logRecipe(db, chili, { ...at, portions: 2 }); // deux portions : la base garde les lignes pour une
  assert.equal(await noteMeal(db, source, { ...at, entryId: current }), current);
  const { lines, entry } = (await entryView(db, current))!;
  assert.deepEqual(lines.map(({ name, quantity }) => [name, quantity]), [['Pomme', 200], ['Riz', 20], ['Bœuf', 154], ['Riz', 154]]);
  assert.equal(entry.name, 'Compote');
});
