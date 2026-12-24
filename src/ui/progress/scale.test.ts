import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kcalScale, weightScale } from './scale.ts';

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
