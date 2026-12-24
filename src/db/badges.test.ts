import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../core/day.ts';
import { badgeOn, readBadges } from './badges.ts';
import { weigh } from './body.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { addFood, createEntry } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { createRecipe } from './recipes.ts';
import { saveTargets } from './targets.ts';
import { addWater } from './water.ts';

const START = '2026-11-01';
const day = (n: number) => addDays(START, n);

async function open(): Promise<Db> {
  const db = openNode();
  await openSchema(db);
  return db;
}
const days = async (db: Db, today: string, family: string) =>
  (await readBadges(db, today)).filter((badge) => badge.family === family).map((badge) => badge.day);

test('Jalons : une base vide n’en a aucun', async () => {
  const all = await readBadges(await open(), day(0));
  assert.ok(all.every((badge) => badge.day === null && badge.count === 0));
});

test('Jalons : repas notés, photos et série, avec leur jour ; un jour à venir ne compte pas', async () => {
  const db = await open();
  // Écrits dans le désordre : c'est le jour du repas qui date le jalon.
  for (const n of [9, 8, 7, 5, 4, 3, 2, 1, 0]) await createEntry(db, { day: day(n), time: '12:30' });
  await createEntry(db, { day: day(9), time: '20:00', photo_file: 'a.jpg' });
  await createEntry(db, { day: day(20), time: '20:00', photo_file: 'b.jpg' });
  assert.deepEqual(await days(db, day(9), 'meals'), [day(0), day(9), null, null, null]);
  assert.deepEqual(await days(db, day(9), 'photos'), [day(9), null, null]);
  assert.deepEqual(await days(db, day(9), 'streak'), [day(2), null, null, null, null, null]);
  const all = await readBadges(db, day(9));
  assert.deepEqual(['meals', 'photos', 'streak'].map((f) => all.find(({ family }) => family === f)!.count), [10, 1, 3]);
});

test('Jalons : jours dans le budget, finis et complets, aux mêmes seuils que J24', async () => {
  const db = await open();
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, day(0));
  const none = { fiber: null, sugars: null, salt: null, unit: null } as const;
  const food = await createFood(db, { ...none, name: 'Plat', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const eat = async (n: number, grams: number) =>
    addFood(db, await createEntry(db, { day: day(n), time: '12:30' }), food, { quantity: grams, unit_label: 'g', unit_amount: 1 });
  for (let n = 0; n < 140; n++) await eat(n, n < 100 ? 1000 : n === 105 ? 2500 : 2000);
  assert.deepEqual(await days(db, day(100), 'budget'), [null, null, null]); // aujourd'hui n'est pas fini
  assert.deepEqual(await days(db, day(139), 'budget'), [day(100), day(107), day(130)]);
});

test('Jalons : celui d’un jour, le plus haut ; le lendemain, rien', async () => {
  const db = await open();
  assert.equal(await badgeOn(db, day(0)), null);
  for (const n of [0, 1, 2]) await createEntry(db, { day: day(n), time: '12:30' });
  assert.deepEqual((({ family, step }) => [family, step])((await badgeOn(db, day(0)))!), ['meals', 1]);
  assert.equal(await badgeOn(db, day(1)), null);
  await weigh(db, day(2), 80); // première pesée, le jour des trois d'affilée
  assert.deepEqual((({ family, step, day: on }) => [family, step, on])((await badgeOn(db, day(2)))!), ['streak', 3, day(2)]);
  assert.equal(await badgeOn(db, day(3)), null);
});

test('Jalons : pesées, recettes et litres d’eau', async () => {
  const db = await open();
  await weigh(db, day(3), 80);
  await weigh(db, day(1), 81);
  for (let n = 0; n < 8; n++) await addWater(db, day(n), 1500);
  await createRecipe(db, { name: 'Chili' });
  await db.run("UPDATE recipe SET created_at = '2026-11-02T10:00:00Z'");
  assert.deepEqual(await days(db, day(9), 'weighings'), [day(1), null, null]);
  assert.deepEqual(await days(db, day(9), 'water'), [day(6), null]);
  assert.deepEqual(await days(db, day(9), 'recipes'), [day(1), null]);
  assert.equal((await readBadges(db, day(9))).find(({ family }) => family === 'water')!.count, 12);
});
