import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../core/day.ts';
import { DAY_LINES } from '../core/activities.ts';
import { estimate, type Body, type Week } from '../core/estimate.ts';
import { inspect, replaceAll } from './backup.ts';
import { readWeek, weigh, writeBody, writeWeek } from './body.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { addFood, createEntry } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { budgetsOf, dayFacts, recalculated, weighings } from './progress.ts';
import { activeSetup, applyProposal, type Proposal } from './setups.ts';
import { budgetOn, saveTargets, setRollover } from './targets.ts';

const [D1, D2, D3, D4, D5] = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { fiber: null, sugars: null, salt: null, unit: null } as const;

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  const plate = await createFood(db, { ...NOTHING, name: 'Assiette', basis: 'piece', kcal: 1, protein: 0, carbs: 0, fat: 0 });
  const mystery = await createFood(db, {
    ...{ ...NOTHING, name: 'Sauce', basis: 'g' },
    ...{ kcal: null, protein: null, carbs: null, fat: null },
  });
  const eat = async (day: string, kcal: number, unknown = false) => {
    const entry = await createEntry(db, { day, time: '12:00' });
    await addFood(db, entry, plate, { quantity: kcal, unit_label: 'assiette', unit_amount: 1 });
    if (unknown) await addFood(db, entry, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
  };
  return { db, eat };
};

/** La Sèche du PRD. */
const TRACE = { day: D1, kg: 80, bmr: 1780, nap: 1.377, dej: 2451.2, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
const CUTTING: Proposal = { target: CUT, goal: 'cut', delta: -0.2, sport_mode: 'included', trace: TRACE, setupId: null };

/** Note le SQL demandé, sans rien changer. */
const listen = (db: Db, asked: string[]): Db => ({
  ...db,
  all: (sql, params) => (asked.push(sql), db.all(sql, params)),
  get: (sql, params) => (asked.push(sql), db.get(sql, params)),
});

test('C21 scénario de référence, étape 9 : le report', async () => {
  const { db, eat } = await fresh();
  await applyProposal(db, CUTTING, CUT, D1);
  await setRollover(db, 200, D1);
  const budget = async (day: string) => (await budgetOn(db, day))!;
  const first = await budget(D1);
  assert.deepEqual([first.kcal, first.carbs], [1961, 136]);
  await eat(D1, 1590);
  const next = await budget(D2);
  assert.deepEqual([next.report, next.kcal, next.carbs], [200, 2161, 186]);
  await eat(D2, 2011);
  assert.equal((await budget(D3)).report, 150);
  await eat(D3, 2500);
  assert.equal((await budget(D4)).report, 0);
  assert.equal((await budget(D5)).report, 0, 'après un jour vide');
  await eat(D4, 1000, true);
  assert.equal((await budget(D5)).report, 0, 'après un jour incomplet');
});

test('S3 les faits d’un jour : total, entrées, attente et inconnues ; un jour sans entrée n’en a pas', async () => {
  const { db, eat } = await fresh();
  await eat(D1, 500);
  await eat(D2, 900, true);
  await createEntry(db, { day: D2, time: '20:00' });
  await eat(D4, 700);
  const facts = await dayFacts(db, D1, D3);
  assert.deepEqual(
    facts.map(({ day, entries, pending, kcal, kcal_unknown }) => [day, entries, pending, kcal, kcal_unknown]),
    [
      [D1, 1, 0, 500, 0],
      [D2, 2, 1, 900, 1],
    ],
  );
});

test('C21 une longue chaîne se remonte jusqu’au premier jour qui l’arrête, sans requête par jour', async () => {
  const { db, eat } = await fresh();
  await saveTargets(db, CUT, D1);
  await setRollover(db, 500, D1);
  // 10 kcal d'écart par jour : le report grandit de 10 à chaque jour de la chaîne.
  const chain = Array.from({ length: 40 }, (_, i) => addDays('2027-02-10', i));
  await eat('2027-02-08', 1000); // le 9 est vide
  for (const day of chain) await eat(day, 1951);
  const last = addDays(chain[0]!, 40);
  const asked: string[] = [];
  assert.equal((await budgetOn(listen(db, asked), last))!.report, 400);
  assert.ok(asked.length <= 4, `${asked.length} lectures`);
  await eat(chain[9]!, 1, true); // incomplet : la chaîne repart du onzième jour
  assert.equal((await budgetOn(db, last))!.report, 300);
  // Une semaine demandée d'un coup donne les mêmes jours que demandés un par un.
  const week = [0, 3, 9, 10, 11, 40].map((n) => addDays(chain[0]!, n));
  const together = await budgetsOf(db, week);
  for (const day of week) assert.deepEqual(together.get(day), await budgetOn(db, day), day);
});

test('C21 la chaîne ne passe pas sous le jour où le report s’est allumé', async () => {
  const { db, eat } = await fresh();
  await saveTargets(db, CUT, D1);
  for (const day of [D1, D2, D3]) await eat(day, 1861);
  await setRollover(db, 200, D3);
  const all = await budgetsOf(db, [D4, D2, D3]);
  assert.deepEqual([D2, D3, D4].map((day) => all.get(day)!.report), [0, 100, 200]);
  assert.deepEqual([...(await budgetsOf(db, [])).keys()], []);
});

test('partie 16 le budget ne parcourt jamais tout le journal, report allumé', async () => {
  const { db, eat } = await fresh();
  await applyProposal(db, CUTTING, CUT, D1);
  await setRollover(db, 200, D1);
  await eat(D1, 1000);
  const plans: string[] = [];
  const explain: Db['all'] = async (sql, params) => {
    const plan = await db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params);
    plans.push(...plan.map(({ detail }) => detail));
    return db.all(sql, params);
  };
  await budgetsOf({ ...db, all: explain, get: async (sql, params) => (await explain<any>(sql, params))[0] }, [D2]);
  assert.ok(plans.length);
  assert.deepEqual(plans.filter((detail) => /^SCAN (e|l|entry|entry_line|target_period)\b(?!.*INDEX)/.test(detail)), []);
});

test('S2 S25 toutes les pesées, la plus ancienne d’abord, avec leur masse grasse si elle est connue', async () => {
  const { db } = await fresh();
  await weigh(db, D2, 80.4, 18.7);
  await weigh(db, D1, 81);
  assert.deepEqual(await weighings(db), [{ day: D1, kg: 81, body_fat: null }, { day: D2, kg: 80.4, body_fat: 18.7 }]);
});

const MAN: Body = { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' };
const WEEK: Week = { hours: Object.fromEntries(DAY_LINES.map((l) => [l.id, l.hours])), mets: {}, sports: [] };
const estimated = async (proposal: Proposal = CUTTING) => {
  const { db } = await fresh();
  await writeBody(db, MAN);
  await applyProposal(db, proposal, proposal.target, D1);
  return db;
};

test('C22 une pesée qui déplace la cible d’au moins 50 kcal en propose une nouvelle, sans rien écrire', async () => {
  const db = await estimated();
  assert.equal(await recalculated(db, D1), null, 'même poids');
  await weigh(db, D2, 75.6); // 44 kcal de métabolisme, 48 de cible
  assert.equal(await recalculated(db, D2), null);
  await weigh(db, D3, 75);
  const before = await activeSetup(db);
  const proposal = (await recalculated(db, D3))!;
  assert.deepEqual(proposal.target, { kcal: 1906, protein: 180, carbs: 144, fat: 68 });
  const { trace, target, ...rest } = proposal;
  assert.deepEqual(rest, { goal: 'cut', delta: -0.2, sport_mode: 'included', setupId: before!.id });
  assert.deepEqual([trace.day, trace.kg, trace.bmr, trace.protein_per_kg, trace.floor], [D3, 75, 1730, 2.4, false]);
  assert.deepEqual(await activeSetup(db), before);
  await applyProposal(db, proposal, target, D3);
  assert.equal(await recalculated(db, D3), null, 'acceptée, elle ne revient pas');
});

test('C22 seul le poids compte : une semaine type changée ne propose rien', async () => {
  const db = await estimated();
  await writeWeek(db, { ...WEEK, hours: { ...WEEK.hours, work: 4, domestic: 5 } });
  assert.equal(await recalculated(db, D2), null);
});

test('C22 S25 en Katch-McArdle, une masse grasse mesurée depuis déplace aussi la cible ; tapée ou en Mifflin, non', async () => {
  const db = await estimated();
  const katch: Body = { ...MAN, formula: 'katch' };
  await writeBody(db, katch);
  await weigh(db, D1, 80, 18.7);
  assert.equal(await recalculated(db, D1), null, 'celle du calcul');
  await weigh(db, D2, 80, 18); // 12 kcal de métabolisme
  assert.equal(await recalculated(db, D2), null);
  await weigh(db, D3, 80, 15); // 64 kcal de métabolisme, 70 de cible
  const { trace, target } = (await recalculated(db, D3))!;
  assert.deepEqual([trace.kg, Math.round(trace.bmr), target.kcal], [80, 1839, 2026]);
  await writeBody(db, { ...katch, body_fat: 12 });
  assert.equal(await recalculated(db, D3), null, 'tapée dans l’estimation : aucune pesée n’a rien déplacé');
  await writeBody(db, MAN);
  assert.equal(await recalculated(db, D3), null);
});

test('C22 rien pour un setup ajusté ou fait à la main, sans cible, ni avec un corps incomplet', async () => {
  const db = await estimated();
  await weigh(db, D2, 70);
  assert.ok(await recalculated(db, D2));
  await writeBody(db, { ...MAN, height: null });
  assert.equal(await recalculated(db, D2), null);
  await writeBody(db, MAN);
  await saveTargets(db, { kcal: 1800, protein: 150, carbs: 143, fat: 70 }, D2);
  assert.equal(await recalculated(db, D2), null);
  assert.equal(await recalculated((await fresh()).db, D2), null);
});

test('C22 une cible prise au plancher y reste : métabolisme de base arrondi au-dessus', async () => {
  const floor = { kcal: 1780, protein: 192, carbs: 91, fat: 72 };
  const proposal = { ...CUTTING, goal: 'cut-aggressive', delta: -0.25, target: floor, trace: { ...TRACE, floor: true } } as const;
  const db = await estimated(proposal);
  await writeWeek(db, { ...WEEK, hours: { ...WEEK.hours, sleep: 14, work: 2 } });
  await weigh(db, D2, 70);
  const { target, trace } = (await recalculated(db, D2))!;
  assert.deepEqual([target.kcal, trace.floor], [1680, true]);
});

test('C22 C25 l’enfant grandit : la cible se recalcule quand le lait demande 50 kcal de plus ou de moins, à poids égal', async () => {
  const { db } = await fresh();
  const mother = (birth: string | null): Body => ({ ...MAN, sex: 'female', nursing: birth === null ? null : { birth, mixed: false } });
  await writeBody(db, mother('2026-10-20'));
  const input = { body: mother('2026-10-20'), kg: 65, week: await readWeek(db), goal: 'maintenance', proteinPerKg: 1.8, fatPerKg: 1 } as const;
  const first = estimate({ ...input, today: '2026-12-24' });
  const trace = { ...TRACE, day: '2026-12-24', kg: 65, bmr: first.bmr, nap: first.nap, dej: first.dej, milk: 490, protein_per_kg: 1.8, fat_per_kg: 1 };
  await applyProposal(db, { ...CUTTING, goal: 'maintenance', delta: 0, target: first.target, trace }, first.target, '2026-12-24');
  assert.equal(await recalculated(db, '2026-12-24'), null);
  assert.equal(await recalculated(db, '2027-02-24'), null, 'quatre mois : 40 kcal de plus');
  const later = (await recalculated(db, '2027-03-24'))!; // cinq mois : 580
  assert.deepEqual([later.trace.milk, later.target.kcal - first.target.kcal], [580, 90]);
  assert.equal(await recalculated(db, '2027-05-24'), null, 'six mois passés : 460, trente de moins');
  await writeBody(db, mother(null)); // elle arrête
  const over = (await recalculated(db, '2027-01-24'))!;
  assert.deepEqual([over.trace.milk, over.target.kcal - first.target.kcal], [undefined, -490]);
});

/** Une base d'avant la revue : un setup réglé sur « chaque séance s'ajoute », et des séances. */
const old = async () => {
  const { db, eat } = await fresh();
  await applyProposal(db, { ...CUTTING, sport_mode: 'daily' }, CUT, D1);
  await db.run("INSERT INTO workout (day, time, name, minutes, net_kcal) VALUES (?, '18:00', 'Padel', 60, 638), (?, '18:00', 'Padel', 60, 638)", [D1, D2]);
  await eat(D1, 1590);
  return db;
};

test('C21 les séances d’avant la revue ne changent plus aucun budget', async () => {
  const db = await old();
  const all = await budgetsOf(db, [D1, D2]);
  assert.deepEqual([D1, D2].map((day) => all.get(day)!.kcal), [1961, 1961]);
  assert.deepEqual((await dayFacts(db, D1, D2)).map(({ day }) => day), [D1]);
});

test('D7 une vieille sauvegarde avec des séances s’importe toujours', async () => {
  const from = await old();
  const { db } = await fresh();
  await inspect(from, db);
  await replaceAll(db, from);
  assert.equal((await db.all('SELECT id FROM workout')).length, 2);
  assert.equal((await budgetOn(db, D2))!.kcal, 1961);
});
