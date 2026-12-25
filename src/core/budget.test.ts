import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgets, type BudgetPeriod } from './budget.ts';
import { totals } from './nutrition.ts';
import type { DayFact } from './progress.ts';

const [D1, D2, D3, D4, D5] = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
const CUT: BudgetPeriod = {
  ...{ from_day: D1, kcal: 1961, protein: 192, carbs: 136, fat: 72 },
  rollover_cap: 0,
};
const ROLL = { ...CUT, rollover_cap: 200 };
const fact = (day: string, kcal: number, change: Partial<DayFact> = {}): DayFact => ({
  ...{ ...totals([]), day, kcal, entries: 1, pending: 0 },
  ...change,
});
const on = (day: string, facts: DayFact[], periods: BudgetPeriod[]) => budgets([day], facts, periods).get(day)!;

test('C21 le budget est la cible, plus le report : rien d’autre', () => {
  assert.deepEqual(on(D1, [], [CUT]), { base: 1961, report: 0, kcal: 1961, protein: 192, carbs: 136, fat: 72 });
});

test('C21 reste de 371 et plafond de 200 : 2 161 kcal et 186 g de glucides ; éteint, rien', () => {
  const facts = [fact(D1, 1590)];
  const { report, kcal, carbs } = on(D2, facts, [ROLL]);
  assert.deepEqual([report, kcal, carbs], [200, 2161, 186]);
  assert.equal(on(D2, facts, [CUT]).report, 0);
});

test('C21 le reste d’hier compte le report d’avant-hier ; un dépassement ne retire rien', () => {
  const facts = [fact(D1, 1590), fact(D2, 2011), fact(D3, 2500)];
  const all = budgets([D4, D1, D3, D2], facts, [ROLL]);
  assert.deepEqual([D1, D2, D3, D4].map((day) => all.get(day)!.report), [0, 200, 150, 0]);
});

test('C21 un jour vide, en attente ou incomplet ne reporte rien, sauf un jour entier', () => {
  const after = (change: Partial<DayFact>) => on(D2, [fact(D1, 1000, change)], [ROLL]).report;
  assert.equal(after({}), 200);
  assert.deepEqual([{ pending: 1 }, { kcal_unknown: 1 }, { entries: 0, kcal: 0 }].map(after), [0, 0, 0]);
  assert.equal(on(D2, [], [ROLL]).report, 0);
});

test('C21 chaque jour garde le plafond de sa période : allumé le 3, le 2 n’a rien reçu', () => {
  const periods = [CUT, { ...ROLL, from_day: D3 }, { ...ROLL, from_day: D5, rollover_cap: 50 }];
  const facts = [D1, D2, D3, D4].map((day) => fact(day, 1861));
  const all = budgets([D1, D2, D3, D4, D5], facts, periods);
  assert.deepEqual([...all.values()].map((b) => b!.report), [0, 0, 100, 200, 50]);
});

test('C5 sans cible, pas de budget ; avant la première, la première', () => {
  assert.equal(budgets([D1], [], []).get(D1), null);
  assert.equal(on('2026-12-01', [], [CUT]).kcal, 1961);
});
