import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whenText } from './recent.ts';

test('A10 un plat récent dit quand il a été noté', () => {
  const said = (day: string, meal: Parameters<typeof whenText>[1] = 'lunch') => whenText(day, meal, '2026-12-25');
  assert.equal(said('2026-12-25', 'breakfast'), 'Ce matin');
  assert.equal(said('2026-12-24'), 'Hier midi');
  assert.equal(said('2026-12-24', 'snack'), 'Hier midi');
  assert.equal(said('2026-12-19', 'dinner'), 'Samedi soir');
  assert.equal(said('2026-12-18'), '18 décembre');
  assert.equal(said('2025-12-01'), '1er décembre 2025');
  assert.equal(said('2026-12-26'), '26 décembre'); // copié d'avance
});
