import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totals } from './nutrition.ts';
import { macroShares } from './shares.ts';

const line = (protein: number | null, carbs: number | null, fat: number | null) => ({
  ...{ quantity: 100, unit_label: 'g', unit_amount: 1, basis: 'g' as const, kcal: null, fiber: null, sugars: null, salt: null },
  ...{ protein, carbs, fat },
});

test('J21 la part de chaque macro dans les calories du repas : 4, 4 et 9 kcal par gramme', () => {
  assert.deepEqual(macroShares(totals([line(25, 25, 0), line(0, 0, 200 / 9)])), { protein: 0.25, carbs: 0.25, fat: 0.5 });
  assert.equal(macroShares(totals([line(10, 0, 0)], 3))!.protein, 1);
});

test('J19 une macro inconnue, ou aucune macro : pas de part, plutôt qu’une part fausse', () => {
  assert.equal(macroShares(totals([line(25, null, 10)])), null);
  assert.equal(macroShares(totals([line(0, 0, 0)])), null);
});
