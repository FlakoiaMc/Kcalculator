import assert from 'node:assert/strict';
import { test } from 'node:test';
import { echoesLeft, settled, typed } from './typing.ts';

const weight = { min: 0.01, max: 5000 };
const kcal = { min: 800, max: 10_000, integer: true };
const optional = { min: 0, max: 902, optional: true };

test('J12 la frappe accepte la virgule et le point, et ne rend rien tant que le nombre ne vaut rien', () => {
  assert.equal(typed('12,5', weight), 12.5);
  assert.equal(typed('12.5', weight), 12.5);
  assert.equal(typed(' 1 200 ', weight), 1200);
  for (const text of ['', ',', 'abc', '-3', '6000', '0']) assert.equal(typed(text, weight), undefined, text);
  assert.equal(typed('18', kcal), undefined, 'début de 1 800');
  assert.equal(typed('1800', kcal), 1800);
});

test('C3 un champ entier arrondit', () => {
  assert.equal(typed('1800,6', kcal), 1801);
  assert.equal(settled('1800,6', 2000, kcal), 1801);
});

test('A12 un champ facultatif vidé devient inconnu, jamais zéro', () => {
  assert.equal(typed('', optional), null);
  assert.equal(settled('', 52, optional), null);
  assert.equal(typed('0', optional), 0);
  assert.equal(settled('abc', 52, optional), 52);
});

test('J12 quitter le champ rend la dernière valeur valable s’il est vide ou illisible, zéro compris', () => {
  for (const text of ['', ' ', ',', 'abc', '0']) assert.equal(settled(text, 150, weight), 150, text);
});

test('J12 quitter le champ ramène aux bornes', () => {
  assert.equal(settled('6000', 150, weight), 5000);
  assert.equal(settled('500', 2000, kcal), 800);
  assert.equal(settled('80', 150, weight), 80);
});

test('J14 des touchers rapides : l’écho d’une valeur déjà dépassée ne la ramène pas', () => {
  // 150 → 160 → 170 touchés coup sur coup ; la base répond 160 puis 170.
  assert.deepEqual(echoesLeft([160, 170], 160), [170]);
  assert.deepEqual(echoesLeft([170], 170), []);
  assert.deepEqual(echoesLeft([160, 170], 170), [], 'une seule réponse pour les deux');
  assert.deepEqual(echoesLeft([160, 170], 99), [], 'un changement venu d’ailleurs l’emporte');
});
