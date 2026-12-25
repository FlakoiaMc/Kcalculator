import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totals } from './nutrition.ts';
import { macroShares, shares } from './shares.ts';

const line = (protein: number | null, carbs: number | null, fat: number | null) => ({
  ...{ quantity: 100, unit_label: 'g', unit_amount: 1, basis: 'g' as const, kcal: null, fiber: null, sugars: null, salt: null },
  ...{ protein, carbs, fat },
});

test('J28 J21 la part de chaque macro dans les calories du repas : 4, 4 et 9 kcal par gramme', () => {
  assert.deepEqual(macroShares(totals([line(25, 25, 0), line(0, 0, 200 / 9)])), { protein: 0.25, carbs: 0.25, fat: 0.5 });
  assert.equal(macroShares(totals([line(10, 0, 0)], 3))!.protein, 1);
});

test('J28 J19 une macro inconnue, ou aucune macro : pas de part, plutôt qu’une part fausse', () => {
  assert.equal(macroShares(totals([line(25, null, 10)])), null);
  assert.equal(macroShares(totals([line(0, 0, 0)])), null);
});

test('C1 la barre tricolore : la part de chaque macro dans les calories, 4, 4 et 9 kcal par gramme', () => {
  const { protein, carbs, fat } = shares({ protein: 90, carbs: 90, fat: 20 });
  assert.deepEqual([protein, carbs, fat].map((x) => Number(x.toFixed(3))), [0.4, 0.4, 0.2]);
});

test('C1 un champ vide ou une cible à zéro ne prend pas de place', () => {
  assert.deepEqual(shares({ protein: 100, carbs: null, fat: null }), { protein: 1, carbs: 0, fat: 0 });
  assert.deepEqual(shares({ protein: 0, carbs: 0, fat: 0 }), { protein: 0, carbs: 0, fat: 0 });
});
