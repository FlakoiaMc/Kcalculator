import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addWorkout, recentActivities, removeWorkout, setWorkout, workoutsOn } from './workouts.ts';

const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const RUN = { day: TODAY, time: '18:00', activity_id: 'run', name: 'Course à pied', minutes: 60, met: 10, net_kcal: 637.8 };
const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};

test('S6 une séance se note, se modifie, se supprime et se remet', async () => {
  const db = await fresh();
  const id = await addWorkout(db, RUN);
  const typed = { ...RUN, time: '07:30', activity_id: null, name: 'Sport', minutes: null, met: null, net_kcal: 300 };
  const early = await addWorkout(db, typed);
  await addWorkout(db, { ...RUN, day: YESTERDAY });
  assert.deepEqual(await workoutsOn(db, TODAY), [{ id: early, ...typed }, { id, ...RUN }]);
  await setWorkout(db, id, { minutes: 30, net_kcal: 318.9 });
  const changed = { id, ...RUN, minutes: 30, net_kcal: 318.9 };
  assert.deepEqual((await workoutsOn(db, TODAY))[1], changed);
  assert.deepEqual(await removeWorkout(db, id), changed);
  assert.equal((await workoutsOn(db, TODAY)).length, 1);
  const { id: back, ...rest } = (await addWorkout(db, changed), (await workoutsOn(db, TODAY))[1]!);
  assert.ok(back);
  assert.deepEqual(rest, { ...RUN, minutes: 30, net_kcal: 318.9 });
  for (const missing of [setWorkout(db, 999, { minutes: 1 }), removeWorkout(db, 999)]) await assert.rejects(missing);
});

test('S6 les activités déjà notées : la dernière d’abord, avec sa dernière durée ; pas celles tapées à la main', async () => {
  const db = await fresh();
  await addWorkout(db, RUN);
  await addWorkout(db, { ...RUN, activity_id: 'yoga', name: 'Yoga', met: 2.5, minutes: 45 });
  await addWorkout(db, { ...RUN, day: YESTERDAY, minutes: 40 });
  await addWorkout(db, { ...RUN, activity_id: null, name: 'Sport' });
  assert.deepEqual(await recentActivities(db), [
    { activity_id: 'run', minutes: 40 },
    { activity_id: 'yoga', minutes: 45 },
  ]);
});
