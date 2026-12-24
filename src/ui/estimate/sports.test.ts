import assert from 'node:assert/strict';
import test from 'node:test';
import { findSports } from './sports.ts';

const labels = (query: string, except?: string[]) => findSports(query, except).map(({ label }) => label);

test('C12 les sports se cherchent sans accents ni casse, par nom ou par famille', () => {
  assert.equal(labels('VELO').length, 7);
  assert.deepEqual(labels('course'), ['Course à pied', 'Vélo course (>26 km/h)']);
  assert.deepEqual(labels('footing'), ['Course à pied']);
  assert.deepEqual(labels('muscu mod'), ['Musculation modérée']);
  assert.ok(labels('combat').includes('MMA'));
  assert.deepEqual([labels(''), labels('zzz')], [[], []]);
});

test('C12 un sport déjà dans la semaine ne se propose plus', () => {
  assert.deepEqual(labels('course', ['run']), ['Vélo course (>26 km/h)']);
});
