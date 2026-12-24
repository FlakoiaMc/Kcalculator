import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankFood, draftOf, foodProblem, inputOf } from './foodForm.ts';
import type { Food, FoodInput } from './types.ts';

const EMPTY = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const food = (part: Partial<FoodInput>): FoodInput => ({ name: 'Pain maison', basis: 'g', unit: null, ...EMPTY, ...part });
const field = (part: Partial<FoodInput>) => foodProblem(food(part))?.field;

test('A12 seul le nom est obligatoire', () => {
  assert.equal(foodProblem(food({})), null);
  assert.equal(field({ name: '  ' }), 'name');
});

test('A12 pour 100 : 902 kcal et 100 g par macro au plus', () => {
  for (const basis of ['g', 'ml'] as const) {
    assert.equal(foodProblem(food({ basis, kcal: 902, protein: 100, carbs: 100, fat: 100 })), null);
    assert.equal(field({ basis, kcal: 902.1 }), 'kcal');
    for (const macro of ['protein', 'carbs', 'fat'] as const) assert.equal(field({ basis, [macro]: 100.1 }), macro);
  }
  assert.equal(foodProblem(food({ kcal: 1046 }))!.text, 'Calories : 902\u00a0kcal au plus pour 100\u00a0g.');
  assert.equal(foodProblem(food({ basis: 'ml', fat: 120 }))!.text, 'Lipides : 100\u00a0g au plus pour 100\u00a0ml.');
});

test('A12 à la pièce : 5 000 kcal et 500 g par macro au plus', () => {
  assert.equal(foodProblem(food({ basis: 'piece', kcal: 5000, protein: 500, carbs: 500, fat: 500 })), null);
  assert.equal(field({ basis: 'piece', carbs: 501 }), 'carbs');
  assert.equal(foodProblem(food({ basis: 'piece', kcal: 5001 }))!.text, 'Calories : 5\u202f000\u00a0kcal au plus pour 1\u00a0pièce.');
});

test('A12 une mesure a un nom et un poids, et ne remplace pas l’unité de base', () => {
  assert.equal(foodProblem(food({ unit: { label: 'tranche', amount: 30 } })), null);
  for (const label of ['', ' ', 'g', 'ML', 'pièce', 'Piece']) assert.equal(field({ unit: { label, amount: 30 } }), 'unit', label);
  assert.equal(field({ unit: { label: 'tranche', amount: 0 } }), 'unit');
  assert.equal(field({ unit: { label: 'tranche', amount: 5001 } }), 'unit');
  assert.equal(field({ basis: 'piece', unit: { label: 'boîte', amount: 101 } }), 'unit');
});

test('A12 un champ vide reste inconnu, une mesure vide n’existe pas', () => {
  assert.deepEqual(inputOf(blankFood('Pain maison')), food({}));
  const half = { ...blankFood('Pain'), unit: { label: 'tranche', amount: null } };
  assert.equal(foodProblem(inputOf(half))?.field, 'unit');
});

test('A12 modifier reprend toute la fiche, valeurs non affichées comprises', () => {
  const found = { ...food({ kcal: 250, salt: 1.2 }), id: 7, source: 'personal' } as unknown as Food;
  const unit = { label: 'tranche', amount: 30, kind: 'autre', position: 0, origin: 'user' } as const;
  assert.deepEqual(inputOf(draftOf(found, [unit])), food({ kcal: 250, salt: 1.2, unit: { label: 'tranche', amount: 30 } }));
  assert.equal(inputOf(draftOf(found, [])).unit, null);
});
