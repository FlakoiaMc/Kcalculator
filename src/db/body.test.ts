import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Body } from '../core/estimate.ts';
import {
  goalWeight,
  lastWeighing,
  readBody,
  readWeek,
  removeWeighing,
  restoreWeighings,
  saveWeighing,
  setGoalWeight,
  weigh,
  weighingFor,
  writeBody,
  writeWeek,
} from './body.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { readState, writeState } from './state.ts';

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};

test('C10 un seul corps, vide au départ, relu tel qu’écrit', async () => {
  const db = await fresh();
  assert.deepEqual(await readBody(db), { sex: null, birth: null, height: null, body_fat: null, formula: 'mifflin' });
  const body: Body = { sex: 'female', birth: '1992-03-01', height: 168, body_fat: 22, formula: 'katch' };
  await writeBody(db, body);
  assert.deepEqual(await readBody(db), body);
});

test('C11 la semaine type est préremplie, puis relue telle qu’écrite ; un sport garde identifiant, heures et allure', async () => {
  const db = await fresh();
  const week = await readWeek(db);
  assert.deepEqual(week, {
    hours: { sleep: 8, personal: 1, meals: 1.5, work: 8, commute: 1, 'walk-day': 0.5, domestic: 1 },
    ...{ mets: {}, sports: [] },
  });
  const mine = { hours: { ...week.hours, work: 7 }, mets: { work: 1.8 }, sports: [{ id: 'run', hours: 4.5, pace: 5.25 }] };
  await writeWeek(db, mine);
  assert.deepEqual(await readWeek(db), mine);
});

test('S1 une pesée par jour, au dixième : la nouvelle remplace celle du jour', async () => {
  const db = await fresh();
  await weigh(db, '2026-12-23', 80);
  await weigh(db, '2026-12-24', 79.96);
  await weigh(db, '2026-12-24', 79.44);
  assert.deepEqual(await db.all('SELECT day, kg FROM weighing ORDER BY day'), [
    { day: '2026-12-23', kg: 80 },
    { day: '2026-12-24', kg: 79.4 },
  ]);
  await assert.rejects(weigh(db, '2026-12-24', 301));
});

test('C10 la dernière pesée jusqu’au jour demandé, compris', async () => {
  const db = await fresh();
  assert.equal(await lastWeighing(db, '2026-12-24'), null);
  await weigh(db, '2026-12-20', 81);
  await weigh(db, '2026-12-24', 80);
  const on = async (day: string) => (await lastWeighing(db, day))?.kg;
  assert.deepEqual([await on('2026-12-19'), await on('2026-12-23'), await on('2026-12-24')], [undefined, 81, 80]);
});

test('C17 avant la première pesée, c’est elle qui vaut ; ensuite, la dernière', async () => {
  const db = await fresh();
  assert.equal(await weighingFor(db, '2026-12-24'), null);
  await weigh(db, '2026-12-20', 81);
  await weigh(db, '2026-12-24', 80);
  const on = async (day: string) => (await weighingFor(db, day))?.kg;
  assert.deepEqual([await on('2026-12-19'), await on('2026-12-23'), await on('2026-12-25')], [81, 81, 80]);
});

test('C10 C22 une pesée fait oublier le poids essayé dans l’estimation, et rien d’autre', async () => {
  const db = await fresh();
  const kept = { goal: 'cut', protein: 2.6, fat: null, day: '2026-12-24' };
  await writeState(db, 'estimator', { ...kept, kg: 82 });
  await weigh(db, '2026-12-24', 75);
  assert.deepEqual(await readState(db, 'estimator'), kept);
});

test('S2 le poids visé se garde au dixième, et s’efface', async () => {
  const db = await fresh();
  assert.equal(await goalWeight(db), null);
  await setGoalWeight(db, 74.96);
  assert.equal(await goalWeight(db), 75);
  await setGoalWeight(db, null);
  assert.equal(await goalWeight(db), null);
});

test('S1 corriger, déplacer ou supprimer une pesée rend de quoi tout remettre', async () => {
  const db = await fresh();
  const all = () => db.all('SELECT day, kg FROM weighing ORDER BY day');
  await weigh(db, '2026-12-01', 82);
  await weigh(db, '2026-12-10', 81);
  const start = await all();
  const moved = await saveWeighing(db, '2026-12-10', 80.94, '2026-12-01');
  assert.deepEqual(await all(), [{ day: '2026-12-10', kg: 80.9 }]);
  await restoreWeighings(db, moved);
  assert.deepEqual(await all(), start);
  const added = await saveWeighing(db, '2026-12-05', 81.5);
  await restoreWeighings(db, added);
  assert.deepEqual(await all(), start);
  const removed = await removeWeighing(db, '2026-12-10');
  assert.deepEqual(await all(), [{ day: '2026-12-01', kg: 82 }]);
  await restoreWeighings(db, removed);
  assert.deepEqual(await all(), start);
});
