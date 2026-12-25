import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kcalScale, pieces, weightScale } from './scale.ts';

test('S4 l’échelle des calories part de zéro et dépasse le plus haut', () => {
  assert.deepEqual(kcalScale([1961, 2200, null]), { min: 0, max: 2500, ticks: [0, 1000, 2000] });
  assert.deepEqual(kcalScale([350]), { min: 0, max: 350, ticks: [0, 100, 200, 300] });
  assert.deepEqual(kcalScale([5100, 1961]), { min: 0, max: 6000, ticks: [0, 2000, 4000, 6000] });
});

test('S4 sans rien de connu, l’échelle existe quand même', () => {
  assert.deepEqual(kcalScale([null]), { min: 0, max: 1000, ticks: [0, 500, 1000] });
});

test('S2 l’échelle du poids entoure les pesées et le poids visé', () => {
  assert.deepEqual(weightScale([80.4, 79.8]), { min: 79, max: 81, ticks: [79, 80, 81] });
  assert.deepEqual(weightScale([80, 80]), { min: 79, max: 81, ticks: [79, 80, 81] });
  assert.deepEqual(weightScale([82.3, 79.8, 75]), { min: 74, max: 84, ticks: [74, 76, 78, 80, 82, 84] });
});

test('E4, S15 au-delà du budget, la barre finit par ce qui est de trop ; les macros se partagent le reste, aucune ne disparaît', () => {
  const shares = { fat: 0.3, carbs: 0.4, protein: 0.2, rest: 0.1 };
  const said = (fit: number) => pieces(shares, fit).map(({ key, size }) => `${key} ${Number(size.toFixed(3))}`);
  assert.deepEqual(said(1), ['fat 0.3', 'carbs 0.4', 'protein 0.2', 'rest 0.1']);
  assert.deepEqual(said(1.5), said(1), 'sous le budget, rien ne change');
  assert.deepEqual(said(0.8), ['fat 0.24', 'carbs 0.32', 'protein 0.16', 'rest 0.08', 'over 0.2']);
  assert.equal(said(0.999).at(-1), 'over 0.001', 'une calorie de trop se voit');
  assert.deepEqual(pieces({ fat: 0.5, carbs: 0.5, protein: 0, rest: 0 }, 1).map(({ key }) => key), ['fat', 'carbs']);
});
