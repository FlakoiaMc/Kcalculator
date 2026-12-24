import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGate } from './gate.ts';

const A = '3017620422003';
const B = '20123451';

test('P1 un code encore dans le cadre ne compte à nouveau qu’après une seconde dehors', () => {
  const gate = createGate();
  assert.equal(gate.accepts(A, 0), true);
  assert.equal(gate.accepts(A, 900), false);
  assert.equal(gate.accepts(A, 1800), false); // vu à 900 : toujours là
  assert.equal(gate.accepts(A, 2800), true);
});

test('P1 un autre code compte tout de suite', () => {
  const gate = createGate();
  gate.accepts(A, 0);
  assert.equal(gate.accepts(B, 100), true);
  assert.equal(gate.accepts(A, 200), true);
});

test('P1 la caméra rouverte après la fiche ne relit pas le produit resté devant elle', () => {
  const gate = createGate();
  gate.accepts(A, 0);
  gate.resume(20_000);
  assert.equal(gate.accepts(A, 20_300), false);
  assert.equal(gate.accepts(A, 21_300), true);
});
