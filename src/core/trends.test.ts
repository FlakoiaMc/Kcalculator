import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Budget } from './budget.ts';
import type { DayFact } from './progress.ts';
import { change, changes, dayBars, goalShare, meanOf, split, weekBars } from './trends.ts';

const TODAY = '2026-12-24';
const fact = (day: string, part: Partial<DayFact> = {}) =>
  ({
    ...{ day, entries: 1, pending: 0, net_kcal: 0, kcal: 1000, protein: 50, carbs: 110, fat: 40 },
    ...{ kcal_unknown: 0, protein_unknown: 0, carbs_unknown: 0, fat_unknown: 0, ...part },
  }) as DayFact;
const budget = (kcal: number) => ({ kcal, protein: 100, carbs: 200, fat: 50 }) as Budget;

test('S2 le chemin vers le poids visé, de la première pesée à la dernière, à la perte comme à la prise', () => {
  assert.equal(goalShare(84, 80, 76), 0.5);
  assert.equal(goalShare(60, 63, 66), 0.5);
  assert.equal(goalShare(84, 85, 76), 0);
  assert.equal(goalShare(84, 75, 76), 1);
  assert.equal(goalShare(76, 77, 76), null);
});

test('S2 variations : face à la dernière pesée d’avant la période, null si elle manque ou date trop', () => {
  const list = [
    { day: '2026-07-01', kg: 86 },
    { day: '2026-12-10', kg: 81.2 },
    { day: '2026-12-16', kg: 80.7 },
    { day: '2026-12-24', kg: 80.4 },
  ];
  assert.equal(change(list, 7, TODAY), -0.3);
  assert.equal(change(list, 30, TODAY), null);
  assert.equal(change(list, 90, TODAY), -5.6);
  assert.deepEqual(changes(list, TODAY).map(({ kg }) => kg), [-0.3, null, -5.6, -5.6]);
  assert.equal(change(list.slice(0, 1), 90, TODAY), null);
  assert.deepEqual(changes(list.slice(3), TODAY).map(({ kg }) => kg), [null, null, null, null]);
});

test('S4 la barre garde ses kcal mesurées ; les macros s’en partagent la hauteur', () => {
  // 4 × 50 + 4 × 100 + 9 × 40 = 960 pour 1 000 mesurées.
  assert.deepEqual(split(fact(TODAY, { carbs: 100 })), { fat: 0.375, carbs: 400 / 960, protein: 200 / 960, rest: 0 });
});

test('S4 une macro inconnue laisse sa part non répartie, jamais aux autres (règle 3)', () => {
  assert.deepEqual(split(fact(TODAY, { fat: 0, fat_unknown: 1 })), { fat: 0, carbs: 0.44, protein: 0.2, rest: 0.36 });
  assert.deepEqual(split(fact(TODAY, { protein: 0, carbs: 0, fat: 0 })), { fat: 0, carbs: 0, protein: 0, rest: 1 });
});

test('S4 un jour incomplet a sa barre, un jour vide ou inconnu n’en a pas', () => {
  const facts = new Map([fact('2026-12-21', { kcal_unknown: 1 }), fact('2026-12-22', { kcal: 0, pending: 1 })].map((f) => [f.day, f]));
  const bars = dayBars(['2026-12-21', '2026-12-22', '2026-12-23'], facts, new Map([['2026-12-21', budget(1961)]]));
  assert.deepEqual(bars.map(({ kcal, partial, budget }) => [kcal, partial, budget]), [[1000, true, 1961], [null, true, null], [null, false, null]]);
});

test('S4 à 90 jours, une barre par semaine : la moyenne de ses jours complets, dans les 90 seulement', () => {
  const facts = [
    fact('2026-09-24', { kcal: 9000 }), // le 91e jour
    fact('2026-09-25', { kcal: 1500 }),
    fact('2026-12-22', { kcal: 1000 }),
    fact('2026-12-23', { kcal: 2000 }),
    fact('2026-12-21', { kcal: 100, kcal_unknown: 1 }),
  ];
  const bars = weekBars(facts, new Map([['2026-12-22', budget(1900)], ['2026-12-23', budget(2100)]]), TODAY);
  assert.equal(bars.length, 13);
  assert.deepEqual([bars[0]!.day, bars[0]!.kcal, bars[12]!.day, bars[12]!.kcal, bars[12]!.budget], ['2026-09-25', 1500, '2026-12-17', 1500, 2000]);
  assert.equal(bars[5]!.kcal, null);
});

test('S3 la cible moyenne ignore les jours sans cible', () => {
  assert.equal(meanOf([null, 100, 200, undefined]), 150);
  assert.equal(meanOf([null]), null);
});
