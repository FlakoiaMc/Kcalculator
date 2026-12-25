import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kcalLimits, portionsFor } from './entryKcal.ts';
import { fmt } from './format.ts';
import { fmtQuantity } from './measure.ts';
import type { Basis, Quantity, Values } from './types.ts';

const line = (kcal: number | null, quantity: number, unit_label = 'g', unit_amount = 1): Values & Quantity & { basis: Basis } => ({
  ...{ kcal, protein: 1, carbs: 1, fat: 1, fiber: null, sugars: null, salt: null },
  ...{ quantity, unit_label, unit_amount, basis: 'g' },
});
/** 2 œufs, 150 g de riz cuit, 1 tomate : 395,54 kcal. */
const MEAL = [line(140, 2, 'œuf sans coquille', 50), line(155, 150), line(19.2, 1, 'tomate', 120)];

test('J20 les portions deviennent voulues ÷ somme des lignes : 600 pour 395,54 font 1,52', () => {
  const portions = portionsFor(MEAL, 600)!;
  assert.equal(fmt(portions, 4), '1,5169');
  assert.equal(fmt(portions, 2), '1,52');
});

test('J20 à une seule ligne, sa quantité suit : 200 voulues de riz cuit font 129 g', () => {
  const rice = line(155, 100);
  const quantity = rice.quantity * portionsFor([rice], 200)!;
  assert.equal(fmtQuantity({ ...rice, quantity }, 'g'), '129\u00a0g');
});

test('J20 somme nulle ou inconnue, même en partie : rien à calculer', () => {
  for (const lines of [[], [line(null, 100)], [line(0, 250)], [line(155, 100), line(null, 100)]]) {
    assert.equal(portionsFor(lines, 200), null);
    assert.equal(kcalLimits(lines), null);
  }
});

test('J20 les portions restent de 0,05 à 50 (J3), une ligne seule dans ses propres bornes (J12)', () => {
  assert.equal(portionsFor(MEAL, 1), 0.05);
  assert.equal(portionsFor(MEAL, 1e6), 50);
  const { min, max } = kcalLimits([line(100, 200), line(100, 200)])!;
  assert.deepEqual([min, max], [20, 20_000]);
  assert.equal(200 * portionsFor([line(100, 200)], 1e6)!, 5000);
  assert.equal(kcalLimits([line(140, 2, 'œuf', 50)])!.max, 7000); // 100 mesures
});

test('J20 J3 depuis une part de 2, les calories voulues changent les portions en proportion', () => {
  const twice = MEAL.map((one) => ({ ...one, quantity: 2 * one.quantity })); // ce que montre l'écran : 791 kcal
  assert.equal(fmt(portionsFor(twice, 600, 2)!, 2), '1,52');
  assert.equal(portionsFor(twice, 1, 2), 0.05);
  assert.equal(Math.round(kcalLimits(twice, 2)!.max), Math.round(50 * 395.54));
});
