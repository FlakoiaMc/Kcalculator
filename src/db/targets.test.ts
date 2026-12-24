import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { budgetOn, saveTargets, setRollover, setSportMode, targetOn } from './targets.ts';

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};

const [D20, D22, D23, D24, D25] = ['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];
const KEEP = { kcal: 2451, protein: 144, carbs: 271, fat: 88 };
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const LOW = { kcal: 1800, protein: 150, carbs: 143, fat: 70 };

test('C4 enregistrer écrit le setup « Mes cibles » et la ligne du jour', async () => {
  const db = await fresh();
  await saveTargets(db, CUT, D24);
  assert.deepEqual(await db.all('SELECT id, name, kcal, protein, carbs, fat, origin FROM setup'), [
    { id: 1, name: 'Mes cibles', ...CUT, origin: 'manual' },
  ]);
  assert.deepEqual(await targetOn(db, D24), {
    ...{ from_day: D24, setup_id: 1, setup_name: 'Mes cibles', ...CUT },
    ...{ sport_mode: 'included', delta: 0, rollover_cap: 0 },
  });
});

test('C4 deux enregistrements le même jour, puis un autre jour : un seul setup, une ligne par jour, le passé intact', async () => {
  const db = await fresh();
  await saveTargets(db, KEEP, D23);
  await saveTargets(db, CUT, D23);
  const past = await db.all('SELECT * FROM target_period');
  assert.equal(past.length, 1);
  await saveTargets(db, LOW, D24);
  assert.deepEqual(await db.all('SELECT * FROM target_period WHERE from_day < ?', [D24]), past);
  assert.deepEqual(await db.all('SELECT from_day, kcal FROM target_period ORDER BY from_day'), [
    { from_day: D23, kcal: 1961 },
    { from_day: D24, kcal: 1800 },
  ]);
  assert.deepEqual(await db.all('SELECT name, kcal FROM setup'), [{ name: 'Mes cibles', kcal: 1800 }]);
});

test('C4 sport compté chaque jour, écart et plafond du report passent d’un enregistrement au suivant', async () => {
  const db = await fresh();
  await saveTargets(db, KEEP, D22);
  await db.run("UPDATE setup SET sport_mode = 'daily', delta = -0.2");
  await db.run("UPDATE target_period SET sport_mode = 'daily', delta = -0.2, rollover_cap = 200");
  const kept = { sport_mode: 'daily', delta: -0.2, rollover_cap: 200 };
  for (const [target, day] of [[CUT, D22], [LOW, D24]] as const) {
    await saveTargets(db, target, day);
    const { sport_mode, delta, rollover_cap, kcal } = (await targetOn(db, day))!;
    assert.deepEqual({ sport_mode, delta, rollover_cap, kcal }, { ...kept, kcal: target.kcal });
  }
  await db.run('UPDATE target_period SET rollover_cap = 350 WHERE from_day = ?', [D24]);
  await saveTargets(db, CUT, D25);
  assert.equal((await targetOn(db, D25))!.rollover_cap, 350);
});

test('C4 des nombres qui ne se tiennent pas sont refusés sans rien laisser', async () => {
  const db = await fresh();
  await saveTargets(db, CUT, D23);
  for (const wrong of [{ ...CUT, kcal: 2964 }, { ...CUT, carbs: 136.5 }]) {
    await assert.rejects(saveTargets(db, wrong, D24));
  }
  assert.deepEqual(await db.all('SELECT kcal, carbs FROM setup'), [{ kcal: 1961, carbs: 136 }]);
  assert.deepEqual(await db.all('SELECT from_day FROM target_period'), [{ from_day: D23 }]);
});

test('cible du jour : la dernière qui a commencé ; avant la première, la première ; aucune, rien', async () => {
  const db = await fresh();
  assert.equal(await targetOn(db, D24), null);
  assert.equal(await budgetOn(db, D24), null);
  await saveTargets(db, KEEP, D22);
  await saveTargets(db, CUT, D24);
  const kcal = await Promise.all([D20, D22, D23, D24, D25].map(async (day) => (await targetOn(db, day))!.kcal));
  assert.deepEqual(kcal, [2451, 2451, 2451, 1961, 1961]);
});

test('C5 le budget du jour part de sa cible : protéines et lipides tels quels, glucides en différence', async () => {
  const db = await fresh();
  await saveTargets(db, KEEP, D22);
  await saveTargets(db, CUT, D24);
  assert.deepEqual(await budgetOn(db, D23), { base: 2451, sport: 0, report: 0, ...KEEP });
  assert.deepEqual(await budgetOn(db, D25), { base: 1961, sport: 0, report: 0, ...CUT });
});

test('C21 régler le report écrit la ligne du jour, garde la cible et ne touche pas le passé', async () => {
  const db = await fresh();
  await saveTargets(db, CUT, D23);
  const past = await targetOn(db, D23);
  await setRollover(db, 200, D24);
  assert.deepEqual(await targetOn(db, D24), { ...past, from_day: D24, rollover_cap: 200 });
  assert.deepEqual(await targetOn(db, D23), past);
  await setRollover(db, 0, D24);
  assert.equal((await targetOn(db, D24))!.rollover_cap, 0);
});

test('C21 plafond de 50 à 500, entier, et pas de report sans cible', async () => {
  const db = await fresh();
  await assert.rejects(setRollover(db, 200, D24));
  await saveTargets(db, CUT, D24);
  for (const cap of [49, 501, 60.5, -50]) await assert.rejects(setRollover(db, cap, D24), String(cap));
  for (const cap of [50, 500]) await setRollover(db, cap, D24);
  assert.equal((await targetOn(db, D24))!.rollover_cap, 500);
});

test('C20 le sport se règle par setup : dès aujourd’hui pour l’actif, sans toucher aux jours pour un autre', async () => {
  const db = await fresh();
  await saveTargets(db, CUT, D23);
  await setRollover(db, 200, D23);
  await db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Autre', 1800, 150, 143, 70)");
  await setSportMode(db, 2, 'daily', D24);
  assert.equal((await db.all('SELECT * FROM target_period')).length, 1);
  await setSportMode(db, 1, 'daily', D24);
  assert.deepEqual(await db.all('SELECT from_day, sport_mode, rollover_cap, kcal FROM target_period ORDER BY from_day'), [
    { from_day: D23, sport_mode: 'included', rollover_cap: 200, kcal: 1961 },
    { from_day: D24, sport_mode: 'daily', rollover_cap: 200, kcal: 1961 },
  ]);
  assert.deepEqual(await db.all('SELECT sport_mode FROM setup'), [{ sport_mode: 'daily' }, { sport_mode: 'daily' }]);
  await assert.rejects(setSportMode(db, 9, 'daily', D24));
});
