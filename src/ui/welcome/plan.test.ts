import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOALS } from '../../core/activities.ts';
import { goalWeight, lastWeighing, readBody, readWeek } from '../../db/body.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { activeSetup } from '../../db/setups.ts';
import { targetOn } from '../../db/targets.ts';
import { isFirstLaunch, markWelcomed } from './first.ts';
import { canGoOn, DAYS, finish, keepBody, planOf, weekOf, type Answers } from './plan.ts';

const TODAY = '2026-12-24';
const EMPTY = { sex: null, birth: null, height: null, body_fat: null, formula: 'mifflin' } as const;
const MAN: Answers = { sex: 'male', birth: '1996-01-01', height: 180, kg: 80, day: 'seated', goal: 'cut' };
const LIGHT: Answers = { sex: 'female', birth: '1956-01-01', height: 160, kg: 60, day: 'seated', goal: 'cut-aggressive' };

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};
const usual = async () => readWeek(await fresh());
/** Onze heures de sommeil : la dépense passe sous 1,33 fois le repos. */
const quiet = async () => {
  const week = await usual();
  return { ...week, hours: { ...week.hours, sleep: 11 } };
};

test('C23 Partie 3, règle 7 : le parcours vient sans repas ni cible, et ne revient plus une fois passé', async () => {
  const kept = new Map<string, string>();
  const fake = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true, writable: true });
  const db = await fresh();
  assert.equal(await isFirstLaunch(db), true);
  markWelcomed();
  assert.equal(await isFirstLaunch(db), false);

  kept.clear();
  await db.run("INSERT INTO entry (day, time, meal) VALUES (?, '12:30', 'lunch')", [TODAY]);
  assert.equal(await isFirstLaunch(db), false);

  const aimed = await fresh();
  await finish(aimed, MAN, planOf(MAN, EMPTY, await usual(), TODAY)!, 'result', TODAY);
  assert.equal(await isFirstLaunch(aimed), false);
});

test('C24 C11 chaque journée remplit les mêmes 24 h : les loisirs restent de 3 h', async () => {
  const week = await usual();
  for (const { id } of DAYS) assert.equal(planOf({ ...MAN, day: id }, EMPTY, week, TODAY)!.result.leisure, 3, id);
  assert.deepEqual(weekOf(MAN, week), week, 'assise : la semaine type de départ');
  const [seated, standing, active] = DAYS.map(({ id }) => planOf({ ...MAN, day: id }, EMPTY, week, TODAY)!.result.nap);
  assert.ok(seated! < standing! && standing! < active!);
});

test('C24 C12 une séance devient une heure de musculation modérée ; aucune, aucun sport', async () => {
  const week = await usual();
  assert.deepEqual(weekOf({ ...MAN, sessions: 3 }, week).sports, [{ id: 'weights-moderate', hours: 3 }]);
  assert.deepEqual(weekOf({ ...MAN, sessions: 0 }, week).sports, []);
});

test('C13 le plan est celui de l’estimation : 1 961 kcal, 192, 136 et 72 g', async () => {
  const plan = planOf(MAN, EMPTY, await usual(), TODAY)!;
  assert.deepEqual(plan.result.target, { kcal: 1961, protein: 192, carbs: 136, fat: 72 });
  assert.equal(plan.floor, null);
});

test('C10 une réponse hors bornes ou absente ne passe pas ; les facultatives, si', () => {
  const on = (step: Parameters<typeof canGoOn>[0], answers: Answers) => canGoOn(step, answers, TODAY);
  assert.deepEqual([on('sex', {}), on('sex', MAN)], [false, true]);
  assert.deepEqual([on('birth', {}), on('birth', { birth: '2020-01-01' }), on('birth', MAN)], [false, false, true]);
  assert.deepEqual([on('size', { height: 180 }), on('size', { height: 300, kg: 80 }), on('size', MAN)], [false, false, true]);
  assert.deepEqual([on('day', {}), on('goal', {}), on('sport', {}), on('weight', {})], [false, false, true, true]);
  assert.deepEqual([on('weight', { goalKg: 20 }), on('weight', { goalKg: 75 })], [false, true]);
});

test('C17 sous le métabolisme de base, le plan propose ce métabolisme et garde l’autre', async () => {
  const { result, floor } = planOf(LIGHT, EMPTY, await quiet(), TODAY)!;
  assert.ok(result.target.kcal < result.bmr);
  assert.equal(floor!.target.kcal, Math.ceil(result.bmr));
});

test('C18 S2 finir écrit le corps, la semaine, la pesée, le poids visé et le setup actif', async () => {
  const db = await fresh();
  const answers: Answers = { ...LIGHT, sessions: 0, goalKg: 55 };
  const plan = planOf(answers, EMPTY, await quiet(), TODAY)!;
  await finish(db, answers, plan, 'floor', TODAY);
  assert.deepEqual(await readBody(db), { ...EMPTY, sex: 'female', birth: '1956-01-01', height: 160 });
  assert.deepEqual(await readWeek(db), await quiet());
  assert.deepEqual(await lastWeighing(db, TODAY), { day: TODAY, kg: 60 });
  assert.equal(await goalWeight(db), 55);
  assert.equal((await targetOn(db, TODAY))!.kcal, plan.floor!.target.kcal);
  const setup = (await activeSetup(db))!;
  assert.deepEqual([setup.name, setup.origin, setup.estimate!.floor], [GOALS[0]!.label, 'estimated', true]);
});

test('C10 passer garde le corps déjà connu, sans ce qui sort des bornes', async () => {
  const db = await fresh();
  await keepBody(db, { sex: 'male', birth: '1996-01-01', height: 300 }, TODAY);
  assert.deepEqual(await readBody(db), { ...EMPTY, sex: 'male', birth: '1996-01-01' });
  assert.equal(await lastWeighing(db, TODAY), null);
});

test('C10 S1 S2 passer garde aussi la journée, les séances, la pesée du jour et le poids visé', async () => {
  const db = await fresh();
  await keepBody(db, { ...MAN, sessions: 3, goalKg: 75 }, TODAY);
  assert.deepEqual(await lastWeighing(db, TODAY), { day: TODAY, kg: 80 });
  assert.equal(await goalWeight(db), 75);
  assert.deepEqual(await readWeek(db), weekOf({ ...MAN, sessions: 3 }, await usual()));
  assert.equal(await activeSetup(db), null, 'aucune cible ne se pose toute seule');
});

test('C16 homme de 160 kg en sèche : le plan tient dans ses calories et dit ce qui a baissé', async () => {
  const { result, fitted } = planOf({ ...MAN, height: 175, kg: 160 }, EMPTY, await usual(), TODAY)!;
  assert.equal(result.excess, 0);
  assert.match(fitted!, /protéines à 2,3\sg par kilo au lieu de 2,4\.$/);
  assert.equal(planOf(MAN, EMPTY, await usual(), TODAY)!.fitted, null);
});

test('C23 C25 sous « Femme », « J’allaite » attend la naissance de l’enfant, puis compte dans le plan et se garde', async () => {
  const nursing = { birth: '2026-10-20', mixed: false };
  const on = (answers: Answers) => canGoOn('sex', answers, TODAY);
  assert.deepEqual([on({ sex: 'female' }), on({ sex: 'female', nursing: { ...nursing, birth: null } }), on({ sex: 'female', nursing })], [true, false, true]);
  assert.equal(on({ sex: 'male', nursing: { ...nursing, birth: null } }), true); // coché, puis « Homme »
  const woman: Answers = { ...LIGHT, goal: 'maintenance' };
  const week = await usual();
  const plan = (answers: Answers) => planOf(answers, EMPTY, week, TODAY)!;
  assert.equal(plan({ ...woman, nursing }).result.target.kcal, plan(woman).result.target.kcal + 490);
  const db = await fresh();
  await finish(db, { ...woman, nursing }, plan({ ...woman, nursing }), 'result', TODAY);
  assert.deepEqual((await readBody(db)).nursing, nursing);
  assert.equal((await activeSetup(db))!.estimate!.milk, 490);
});
