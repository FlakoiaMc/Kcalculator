import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDecimal, round, roundTo } from './numbers.ts';

test('J2 arrondi : le plus grand entier ≤ x + 0,5', () => {
  assert.equal(round(395.54), 396);
  assert.equal(round(232.5), 233);
  assert.equal(round(0.49), 0);
  assert.equal(round(2.4999), 2);
  assert.equal(round(-120.5), -120);
  assert.equal(round(-120.6), -121);
});

test('J2 un arrondi ne donne jamais « −0 »', () => {
  for (const x of [-0, -0.2, -0.5]) assert.ok(Object.is(round(x), 0), String(x));
});

test('J2 un total né d’additions flottantes garde son demi, quel que soit l’ordre des lignes', () => {
  // 50 g de carotte et 150 g de banane : 15,1 + 131,4 = 146,5 kcal, que l'ordinateur additionne en 146,49999999999997.
  const [carrot, banana] = [0.5 * 30.2, 1.5 * 87.6];
  assert.notEqual(carrot + banana, 146.5);
  assert.equal(round(carrot + banana), 147);
  assert.equal(round(banana + carrot), 147);
});

test('J2 le même arrondi vaut à deux décimales', () => {
  assert.equal(roundTo(1.5169, 2), 1.52);
  assert.equal(roundTo(1.005, 2), 1.01);
  assert.equal(roundTo(232.5, 0), 233);
});

test('J12 une saisie accepte la virgule, le point et les espaces d’iOS', () => {
  const cases: Record<string, number> = {
    '12,5': 12.5,
    '12.5': 12.5,
    '.5': 0.5,
    ',5': 0.5,
    '0': 0,
    '007': 7,
    '1 200,5': 1200.5,
    '1\u00a0200,5': 1200.5, // insécable
    '1\u202f200,5': 1200.5, // insécable fine : un nombre copié depuis l'appli
    ' 150 ': 150, // iOS ajoute une espace après une suggestion
    '12,': 12, // en cours de frappe
  };
  for (const [text, value] of Object.entries(cases)) assert.equal(parseDecimal(text), value, JSON.stringify(text));
});

test('J12 une saisie vide, négative ou qui n’est pas un nombre ne vaut rien, surtout pas zéro', () => {
  for (const text of ['', ' ', ',', '.', '-5', '−5', '+5', '1,2,3', '1.200,5', '1e3', '12 g', 'abc', '½'])
    assert.equal(parseDecimal(text), null, JSON.stringify(text));
});
