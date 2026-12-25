import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gramsOf, partCounter, PER_100, per100, rebalance, servedGrams, servingUnit, sumGrams } from './portion.ts';
import { lineAmounts, totals } from './nutrition.ts';
import type { Basis, FoodUnit, Quantity, UnitKind, Values } from './types.ts';

type Line = Values & Quantity & { id: number; basis: Basis };
const line = (id: number, kcal: number, grams: number): Line => ({
  ...{ id, kcal, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null },
  ...{ quantity: grams, unit_label: 'g', unit_amount: 1, basis: 'g' },
});
/** La moussaka des maquettes (decor.json) : 300 g, 343 kcal. Calories pour 100 g de ses fiches Ciqual. */
const [AUBERGINE, BEEF] = [1, 2];
const MOUSSAKA = [
  line(AUBERGINE, 27.1, 72), line(BEEF, 239, 72), line(3, 81, 57), line(4, 19.8, 51),
  line(5, 103, 30), line(6, 140, 9), line(7, 411, 6), line(8, 899, 3),
];
const change = (grams: ReadonlyMap<number, number>) => MOUSSAKA.map((one) => ({ ...one, quantity: grams.get(one.id) ?? one.quantity }));
const kcal = (lines: readonly Line[]) => Math.round(totals(lines).kcal);

test('J3 le poids d’une part est la somme de ses lignes ; 1 ml vaut 1 g ; à la pièce, elle n’en a pas', () => {
  assert.equal(sumGrams(MOUSSAKA), 300);
  assert.equal(gramsOf({ quantity: 2, unit_label: 'œuf', unit_amount: 50, basis: 'g' }), 100);
  assert.equal(gramsOf({ quantity: 20, unit_label: 'cl', unit_amount: 10, basis: 'ml' }), 200);
  assert.equal(sumGrams([...MOUSSAKA, { ...line(9, 100, 1), basis: 'piece' }]), null);
  assert.equal(sumGrams([]), null);
});

test('J36 dans ma part, bœuf de 72 à 102 g : la part passe à 330 g, 415 kcal', () => {
  const lines = change(new Map([[BEEF, 102]]));
  assert.equal(sumGrams(lines), 330);
  assert.equal(kcal(lines), 415);
});

test('J36 pour 100 g, bœuf de 24 à 34 g : la part reste à 300 g, bœuf 102 g, aubergine 63 g, 392 kcal', () => {
  const lines = change(rebalance(MOUSSAKA, 300, BEEF, 34));
  assert.equal(Math.round(sumGrams(lines)!), 300);
  assert.deepEqual([AUBERGINE, BEEF].map((id) => Math.round(gramsOf(lines.find((one) => one.id === id)!)!)), [63, 102]);
  assert.equal(kcal(lines), 392);
});

test('J36 au plus 100 g : les autres gardent un reste, la base refuse zéro', () => {
  const grams = rebalance(MOUSSAKA, 300, BEEF, 100);
  assert.ok(grams.get(BEEF)! > 299 && grams.get(BEEF)! < 300);
  assert.ok([...grams.values()].every((x) => x > 0));
  assert.equal(Math.round([...grams.values()].reduce((a, b) => a + b, 0)), 300);
});

test('J37 une part pesée cuite : 100 g de cette part, et la somme des lignes ne bouge pas', () => {
  // 400 g d'ingrédients font 250 g cuits : 40 g pour 100 g de plat, c'est 100 g d'ingrédient.
  const lines = [line(1, 100, 80), line(2, 100, 320)];
  const grams = rebalance(lines, 250, 1, 40);
  assert.deepEqual([...grams], [[1, 100], [2, 300]]);
});

test('J3 ma part en grammes : par pas de 10, un à un jusqu’à 20, de 0,05 à 50 parts', () => {
  const { min, max, step } = partCounter(300, 1);
  assert.deepEqual([min, max].map(Math.round), [15, 15_000]);
  assert.deepEqual([step(300, 1), step(300, -1), step(20, -1), step(15, -1)], [310, 290, 19, null]);
  assert.equal(partCounter(600, 2).min, 15); // deux parts de 300 g
});

test('J36 une ligne lue pour 100 g : son poids et ce qu’elle apporte, sans rien de connu inventé', () => {
  const beef = MOUSSAKA.find(({ id }) => id === BEEF)!;
  const read = per100({ ...beef, amounts: lineAmounts(beef) }, 300);
  assert.equal(read.quantity, 24);
  assert.equal(Math.round(read.amounts.kcal!), 57);
  assert.equal(read.amounts.salt, null);
  // Comptée en mesures, elle se lit en grammes.
  const eggs = { ...line(9, 140, 2), unit_label: 'œuf', unit_amount: 50 };
  const { quantity, unit_label, unit_amount } = per100({ ...eggs, amounts: lineAmounts(eggs) }, 200);
  assert.deepEqual([quantity, unit_label, unit_amount], [50, 'g', 1]);
});

test('J36 pour 100 g, au plus 100 g, au pas de J12', () => {
  assert.equal(PER_100.max, 100);
  assert.deepEqual([PER_100.step(24, 1), PER_100.step(95, 1), PER_100.step(9, -1), PER_100.step(1, -1)], [34, null, 8, null]);
});

test('J4 une part : la portion de l’emballage, sinon son paquet jusqu’à 500 g, sinon la pièce ; à défaut, des grammes', () => {
  const unit = (label: string, amount: number, kind: UnitKind = 'autre'): FoodUnit => ({ label, amount, kind, position: 0, origin: 'package' });
  const [part, pack, big, piece] = [unit('part (300 g)', 300), unit('paquet (450 g)', 450), unit('paquet (1 000 g)', 1000), unit('quiche', 120, 'piece')];
  const label = (units: FoodUnit[]) => servingUnit(units)?.label ?? null;
  assert.equal(label([pack, part]), 'part (300 g)');
  assert.equal(label([big, pack]), 'paquet (450 g)');
  assert.equal(label([big, piece]), 'quiche');
  assert.equal(label([big]), null);
  assert.equal(label([]), null);
});

test('J37 une part pèse ses lignes, moins ce que la cuisson a fait perdre ; plus assez de lignes, leur somme', () => {
  assert.equal(servedGrams(MOUSSAKA, 50), 250);
  assert.equal(servedGrams(MOUSSAKA, -150), 450); // du riz a bu de l'eau
  assert.equal(servedGrams(MOUSSAKA, 300), 300);
  assert.equal(servedGrams([], 50), null);
});
