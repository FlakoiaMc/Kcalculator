import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shares } from './shares.ts';

test('C1 la barre tricolore : la part de chaque macro dans les calories, 4, 4 et 9 kcal par gramme', () => {
  const { protein, carbs, fat } = shares({ protein: 90, carbs: 90, fat: 20 });
  assert.deepEqual([protein, carbs, fat].map((x) => Number(x.toFixed(3))), [0.4, 0.4, 0.2]);
});

test('C1 un champ vide ou une cible à zéro ne prend pas de place', () => {
  assert.deepEqual(shares({ protein: 100, carbs: null, fat: null }), { protein: 1, carbs: 0, fat: 0 });
  assert.deepEqual(shares({ protein: 0, carbs: 0, fat: 0 }), { protein: 0, carbs: 0, fat: 0 });
});
