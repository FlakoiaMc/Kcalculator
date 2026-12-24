import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFirst, noFood, weightToConfirm } from './review.ts';

const amounts = (kcal: (number | null)[]) => kcal.map((kcal, i) => ({ id: i + 1, amounts: { kcal } }));

test('I9 les deux lignes les plus caloriques se vérifient d’abord', () => {
  assert.deepEqual(checkFirst(amounts([140, 232, 23, 310])), [4, 2]);
  assert.deepEqual(checkFirst(amounts([140, null, 0, 0])), [1]); // l'inconnu ne se classe pas, zéro ne presse pas
});

test('I9 à deux lignes ou moins, aucune ne passe avant l’autre', () => {
  assert.deepEqual(checkFirst(amounts([140, 232])), []);
});

test('I8 un poids de l’IA hors de 1 à 2 000 g est à confirmer', () => {
  const line = (quantity: number, unit_amount = 1) => ({ quantity, unit_amount, basis: 'g', origin: 'seen' }) as const;
  assert.deepEqual([0.5, 1, 2000, 2001].map((x) => weightToConfirm(line(x))), [true, false, false, true]);
  assert.equal(weightToConfirm(line(3, 900)), true);
  assert.equal(weightToConfirm({ ...line(2500), origin: 'user' }), false);
  assert.equal(weightToConfirm({ ...line(0.5), basis: 'piece' }), false); // une demi-pièce n'est pas un poids
});

test('I11 sans aliment : ni fiche, ni code, ni valeurs ; une fiche supprimée laisse les siennes', () => {
  const none = { food_id: null, barcode: null, kcal: null, protein: null, carbs: null, fat: null };
  assert.equal(noFood(none), true);
  assert.equal(noFood({ ...none, food_id: 3 }), false);
  assert.equal(noFood({ ...none, barcode: '3017620422003' }), false);
  assert.equal(noFood({ ...none, kcal: 400 }), false);
});
