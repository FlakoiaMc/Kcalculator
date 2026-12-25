import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estimate, type EstimateInput } from './estimate.ts';
import { fitMacros } from './fit.ts';

const input = (kg: number, height = 175): EstimateInput => ({
  body: { sex: 'male', birth: '1996-01-01', height, body_fat: null, formula: 'mifflin' },
  ...{ kg, today: '2026-12-24', week: { hours: {}, mets: {}, sports: [] }, goal: 'cut', proteinPerKg: 2.4, fatPerKg: 0.9 },
  sportMode: 'included',
});

test('C2 C16 160 kg en sèche : les protéines baissent d’un cran, les calories et les lipides ne bougent pas', () => {
  const before = estimate(input(160));
  assert.ok(before.excess > 0);
  const fitted = fitMacros(input(160));
  assert.deepEqual([fitted.proteinPerKg, fitted.fatPerKg], [2.3, 0.9]);
  const { target, excess } = estimate(fitted);
  assert.equal(excess, 0);
  assert.deepEqual([target.kcal, target.protein, target.fat], [before.target.kcal, 368, before.target.fat]);
});

test('C14 ce qui tient déjà ne change pas, et rien ne passe sous 1,4 et 0,8 g par kilo', () => {
  assert.equal(fitMacros(input(80)).proteinPerKg, 2.4);
  const { proteinPerKg, fatPerKg } = fitMacros({ ...input(300, 120), goal: 'cut-aggressive' });
  assert.deepEqual([proteinPerKg >= 1.4, fatPerKg >= 0.8], [true, true]);
});
