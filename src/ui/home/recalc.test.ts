import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPutOff } from './recalc.ts';

test('C22 « Plus tard » vaut pour cette pesée ; la suivante, même le même jour, repose la question', () => {
  const weighed = { day: '2026-12-24', kg: 74 };
  assert.equal(isPutOff(weighed, undefined), false);
  assert.equal(isPutOff(weighed, { day: '2026-12-24', kg: 74 }), true);
  assert.equal(isPutOff(weighed, { day: '2026-12-24', kg: 75.2 }), false);
  assert.equal(isPutOff(weighed, { day: '2026-12-20', kg: 74 }), false);
});
