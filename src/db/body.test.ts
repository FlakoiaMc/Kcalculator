import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Body } from '../core/estimate.ts';
import {
  bodyGoal,
  chooseGoal,
  goalWeight,
  lastWeighing,
  readBody,
  readWeek,
  removeWeighing,
  restoreWeighings,
  saveWeighing,
  setGoalFat,
  setGoalWeight,
  weigh,
  weighingFor,
  writeBody,
  writeWeek,
} from './body.ts';
import type { Db } from './db.ts';
import { MIGRATIONS, openSchema } from './migrate.ts';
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
  const moved = await saveWeighing(db, '2026-12-10', 80.94, { from: '2026-12-01' });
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

/** Jour, poids, masse grasse : toute la table. */
const table = async (db: Db) => (await db.all<{ day: string; kg: number; body_fat: number | null }>('SELECT * FROM weighing ORDER BY day')).map((row) => Object.values(row));

test('S25 une pesée porte une masse grasse au dixième ; sans elle, inconnue, jamais zéro ; hors de 3 à 60 %, refusée', async () => {
  const db = await fresh();
  await weigh(db, '2026-12-20', 80);
  await weigh(db, '2026-12-24', 80, 18.74);
  assert.deepEqual(await table(db), [['2026-12-20', 80, null], ['2026-12-24', 80, 18.7]]);
  await weigh(db, '2026-12-24', 79); // l'estimation ne repèse que le poids
  assert.deepEqual((await table(db)).at(-1), ['2026-12-24', 79, 18.7]);
  await weigh(db, '2026-12-24', 79, null);
  assert.deepEqual((await table(db)).at(-1), ['2026-12-24', 79, null]);
  for (const wrong of [0, 2.9, 60.1]) await assert.rejects(weigh(db, '2026-12-24', 80, wrong));
});

test('S25 S1 corriger, déplacer, remplacer, supprimer : la masse grasse suit sa pesée, et « Annuler » la rend', async () => {
  const db = await fresh();
  await weigh(db, '2026-12-01', 82, 20);
  await weigh(db, '2026-12-10', 81, 19.2);
  await weigh(db, '2026-12-20', 80);
  const start = await table(db);
  const back = async (old: Parameters<typeof restoreWeighings>[1]) => {
    await restoreWeighings(db, old);
    assert.deepEqual(await table(db), start);
  };
  const saved = async (...args: Parameters<typeof saveWeighing> extends [Db, ...infer Rest] ? Rest : never) => {
    const old = await saveWeighing(db, ...args);
    const now = await table(db);
    await back(old);
    return now;
  };
  assert.deepEqual((await saved('2026-12-10', 80.5))[1], ['2026-12-10', 80.5, 19.2], 'pas touchée, elle reste');
  assert.deepEqual((await saved('2026-12-10', 81, { body_fat: 18.96 }))[1], ['2026-12-10', 81, 19]);
  assert.deepEqual((await saved('2026-12-10', 81, { body_fat: null }))[1], ['2026-12-10', 81, null], 'vidée, elle est inconnue');
  assert.deepEqual(await saved('2026-12-20', 82, { from: '2026-12-01' }), [['2026-12-10', 81, 19.2], ['2026-12-20', 82, 20]], 'déplacée avec son poids');
  assert.deepEqual((await saved('2026-12-10', 80, { from: '2026-12-20' }))[1], ['2026-12-10', 80, null], 'celle de la pesée remplacée ne reste pas');
  await back(await removeWeighing(db, '2026-12-10'));
});

test('S25 D14 une base d’avant la masse grasse s’ouvre sans rien perdre : pesées, corps et poids visé', async () => {
  const db = openNode();
  await openSchema(db, { migrations: MIGRATIONS.slice(0, 1) });
  await weigh(db, '2026-12-01', 82);
  await weigh(db, '2026-12-20', 80.4);
  const body: Body = { sex: 'male', birth: '1996-06-15', height: 180, body_fat: 22, formula: 'katch' };
  await writeState(db, 'body', body);
  await setGoalWeight(db, 76);
  await openSchema(db);
  assert.deepEqual(await table(db), [['2026-12-01', 82, null], ['2026-12-20', 80.4, null]]);
  assert.deepEqual(await readBody(db), body);
  assert.deepEqual(await bodyGoal(db), { measure: 'kg', kg: 76, body_fat: null });
});

test('S25 l’objectif est en kilos ou en masse grasse ; choisir l’un n’efface pas l’autre', async () => {
  const db = await fresh();
  assert.deepEqual(await bodyGoal(db), { measure: 'kg', kg: null, body_fat: null });
  await setGoalWeight(db, 76);
  await setGoalFat(db, 14.96);
  assert.deepEqual(await bodyGoal(db), { measure: 'kg', kg: 76, body_fat: 15 });
  await chooseGoal(db, 'body_fat');
  assert.deepEqual(await bodyGoal(db), { measure: 'body_fat', kg: 76, body_fat: 15 });
  await setGoalFat(db, null);
  assert.deepEqual(await bodyGoal(db), { measure: 'body_fat', kg: 76, body_fat: null });
  await chooseGoal(db, 'kg');
  assert.equal((await bodyGoal(db)).measure, 'kg');
});

test('S25 C10 la dernière masse grasse mesurée sert à l’estimation ; une plus ancienne ne l’écrase pas', async () => {
  const db = await fresh();
  const fat = async () => (await readBody(db)).body_fat;
  const body: Body = { sex: 'male', birth: '1996-06-15', height: 180, body_fat: 22, formula: 'katch' };
  await writeBody(db, body);
  await weigh(db, '2026-12-10', 80);
  assert.equal(await fat(), 22, 'une pesée sans elle n’y change rien');
  await weigh(db, '2026-12-10', 80, 18.7);
  assert.deepEqual(await readBody(db), { ...body, body_fat: 18.7 });
  await weigh(db, '2026-12-01', 82, 20);
  assert.equal(await fat(), 18.7, 'une pesée ajoutée à une date passée');
  await writeBody(db, { ...(await readBody(db)), height: 181 });
  await weigh(db, '2026-12-20', 79, 18);
  assert.deepEqual(await readBody(db), { ...body, height: 181, body_fat: 18 }, 'relue et réécrite, elle reste une mesure');
  await removeWeighing(db, '2026-12-20');
  assert.equal(await fat(), 18.7, 'supprimée, la précédente revient');
});

test('S25 C10 tapée dans l’estimation après la dernière mesure, elle vaut jusqu’à la suivante', async () => {
  const db = await fresh();
  const fat = async () => (await readBody(db)).body_fat;
  await weigh(db, '2026-12-10', 80, 18.7);
  await writeBody(db, { ...(await readBody(db)), body_fat: 17 });
  assert.equal(await fat(), 17);
  await weigh(db, '2026-12-01', 82, 20);
  assert.equal(await fat(), 17, 'une mesure plus ancienne');
  const old = await saveWeighing(db, '2026-12-20', 79, { body_fat: 18 });
  assert.equal(await fat(), 18);
  await restoreWeighings(db, old);
  assert.equal(await fat(), 17, '« Annuler » rend aussi celle qui était tapée');
  await weigh(db, '2026-12-10', 80, 18.2);
  assert.equal(await fat(), 18.2, 'la dernière mesure, corrigée depuis');
  await writeBody(db, { ...(await readBody(db)), body_fat: null });
  assert.equal(await fat(), 18.2, 'vidée, le champ propose de nouveau la mesure');
});
