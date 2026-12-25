import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../core/day.ts';
import { enough, markers, style } from '../core/diet.ts';
import type { Family } from '../core/family.ts';
import type { FoodInput } from '../core/types.ts';
import type { Db } from './db.ts';
import { dietOf, lastPlate, vagueMeals } from './diet.ts';
import { createFood, updateFood } from './foods.ts';
import { addFood, createEntry, setEntry } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';

const TODAY = '2026-12-24';
const ago = (n: number) => addDays(TODAY, -n);
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const sheet = (name: string, family: Family | null, change: Partial<FoodInput> = {}): FoodInput => ({
  ...{ name, family, basis: 'g', unit: null, kcal: 100, protein: 10, carbs: 10, fat: 2, fiber: null, sugars: null, salt: null },
  ...change,
});

async function fresh() {
  const db = openNode();
  await openSchema(db);
  const food = (name: string, family: Family | null, change?: Partial<FoodInput>) => createFood(db, sheet(name, family, change));
  const eat = async (day: string, foodId: number, grams = 100, time = '12:30') => {
    const id = await createEntry(db, { day, time });
    await addFood(db, id, foodId, g(grams));
    return id;
  };
  return { db, food, eat };
}

test('S18 J3 ce qui a été mangé : ma part, la famille, le jour et la section de chaque ligne', async () => {
  const { db, food, eat } = await fresh();
  const [fish, soup] = [await food('Sardine', 'fish'), await food('Soupe', 'dish', { basis: 'ml', kcal: 40, protein: 1, fat: 1 })];
  const egg = await food('Œuf dur', 'egg', { basis: 'piece', kcal: 70, protein: 6, fat: 5 });
  const lunch = await eat(ago(1), fish, 100);
  await addFood(db, lunch, egg, { quantity: 2, unit_label: 'œuf', unit_amount: 1 });
  await setEntry(db, lunch, { portions: 1.5 });
  await eat(ago(2), soup, 300, '20:00');
  const { now } = await dietOf(db, 7, TODAY);
  assert.deepEqual(now.eaten.toSorted((a, b) => b.day.localeCompare(a.day)), [
    { day: ago(1), section: 'lunch', family: 'fish', grams: 150, kcal: 150, protein: 15, fat: 3 },
    { day: ago(1), section: 'lunch', family: 'egg', grams: null, kcal: 210, protein: 18, fat: 15 }, // à la pièce : sans poids
    { day: ago(2), section: 'dinner', family: 'dish', grams: 300, kcal: 120, protein: 3, fat: 3 }, // 1 ml vaut 1 g
  ]);
});

test('S18 J6 un ancien goûter compte dans Midi', async () => {
  const { db, food } = await fresh();
  const ham = await food('Jambon', 'cold_cuts');
  await addFood(db, await createEntry(db, { day: ago(1), time: '16:00', meal: 'snack' }), ham, g(30));
  assert.deepEqual((await dietOf(db, 7, TODAY)).now.eaten.map(({ section }) => section), ['lunch']);
});

test('S17 la famille est celle de l’aliment d’aujourd’hui ; une ligne dont l’aliment a disparu n’en a plus', async () => {
  const { db, food, eat } = await fresh();
  const stew = await food('Ragoût maison', null);
  await eat(ago(1), stew);
  const families = async () => (await dietOf(db, 7, TODAY)).now.eaten.map(({ family }) => family);
  assert.deepEqual(await families(), [null]);
  await updateFood(db, stew, sheet('Ragoût maison', 'red_meat'));
  assert.deepEqual(await families(), ['red_meat']);
  await db.run('DELETE FROM food WHERE id = ?', [stew]);
  assert.deepEqual(await families(), [null]);
});

test('S3 S18 les jours complets : ni aujourd’hui, ni un jour vide, en attente ou à qui il manque une macro', async () => {
  const { db, food, eat } = await fresh();
  const apple = await food('Pomme', 'fruit');
  const mystery = await food('Sauce mystère', 'other', { fat: null });
  for (const n of [0, 1, 2, 4, 5, 7, 8]) await eat(ago(n), apple);
  await eat(ago(2), mystery); // des lipides inconnus
  await createEntry(db, { day: ago(4), time: '20:00' }); // en attente
  const { now, before, facts } = await dietOf(db, 7, TODAY);
  assert.deepEqual(now.days, [ago(7), ago(5), ago(1)]);
  assert.deepEqual(before.days, [ago(8)]);
  assert.deepEqual([now.span, before.span], [7, 7]);
  assert.deepEqual(facts.map(({ day }) => day), [8, 7, 5, 4, 2, 1].map(ago), 'pour la moyenne et le diagramme (S3, S4)');
});

test('S18 « Voir ces repas » : ceux qui ont une ligne sans famille ou un plat, le plus lourd d’abord, des seuls jours comptés', async () => {
  const { db, food, eat } = await fresh();
  const [pizza, stew, apple] = [await food('Pizza', 'dish', { kcal: 250 }), await food('Ragoût', null, { kcal: 120 }), await food('Pomme', 'fruit')];
  const light = await eat(ago(1), stew, 200); // 240 kcal
  const heavy = await eat(ago(2), pizza, 300, '20:10'); // 750 kcal
  await addFood(db, heavy, apple, g(100));
  await eat(ago(3), apple);
  await eat(ago(4), pizza);
  const meals = await vagueMeals(db, [ago(3), ago(2), ago(1)]);
  assert.deepEqual(meals, [
    { id: heavy, day: ago(2), time: '20:10', title: 'Pizza, pomme' },
    { id: light, day: ago(1), time: '12:30', title: 'Ragoût' },
  ]);
  assert.deepEqual(await vagueMeals(db, []), []);
});

test('S16 l’assiette de la grande carte : le dernier repas de la période qui a une photo, la sienne ou celle de sa recette', async () => {
  const { db, food, eat } = await fresh();
  const apple = await food('Pomme', 'fruit');
  const shown = async () => {
    const plate = await lastPlate(db, 7, TODAY);
    return plate && [plate.photo, plate.dish];
  };
  assert.equal(await shown(), null);
  await eat(ago(1), apple); // sans photo
  await createEntry(db, { day: ago(9), time: '12:30', photo_file: 'trop-vieux.jpg' });
  assert.equal(await shown(), null);
  await createEntry(db, { day: ago(3), time: '12:30', photo_file: 'bol.jpg' });
  assert.deepEqual(await shown(), ['bol.jpg', null]);
  await createEntry(db, { day: ago(2), time: '19:30', from_recipe: 'mealdb:53006' });
  assert.deepEqual(await shown(), [null, 'mealdb:53006']);
  const { lastId } = await db.run("INSERT INTO recipe (name, photo_file) VALUES ('Soupe', 'soupe.jpg')");
  await createEntry(db, { day: ago(2), time: '20:30', from_recipe: `recipe:${lastId}` });
  assert.deepEqual(await shown(), ['soupe.jpg', null]);
  await createEntry(db, { day: TODAY, time: '08:00', photo_file: 'aujourdhui.jpg' });
  assert.deepEqual(await shown(), ['soupe.jpg', null], 'la période s’arrête hier');
});

test('S18 90 jours d’un journal de deux ans se lisent en moins de 100 ms', async () => {
  const { db } = await fresh();
  await twoYears(db);
  await dietOf(db, 90, TODAY); // le premier passage prépare les requêtes
  const start = performance.now();
  const { now, before } = await dietOf(db, 90, TODAY);
  const read = performance.now() - start;
  assert.deepEqual([now.days.length, before.days.length, now.eaten.length], [90, 90, 90 * 15]);
  assert.ok(enough(now).ok && markers(now).length === 9 && style(now).length > 0);
  assert.ok(read < 100, `${read.toFixed()} ms`);
});

/** 730 jours, cinq repas de trois aliments. */
async function twoYears(db: Db): Promise<void> {
  const families: Family[] = ['vegetable', 'fruit', 'legume', 'fish', 'whole_grain', 'dairy', 'olive_oil', 'red_meat', 'nut', 'egg'];
  await db.tx(async (tx) => {
    const ids: number[] = [];
    for (const family of families) ids.push(await createFood(tx, sheet(`Aliment ${family}`, family)));
    await tx.run(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 3649)
       INSERT INTO entry (day, time, meal) SELECT date(?, '-' || (i / 5 + 1) || ' day'), '12:30', 'lunch' FROM n`,
      [TODAY],
    );
    await tx.run(
      `WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 2)
       INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal, protein, carbs, fat)
       SELECT e.id, i, ? + (e.id + i) % ?, 'Aliment', 80, 100, 10, 10, 2 FROM entry e, n`,
      [ids[0]!, families.length],
    );
  });
}
