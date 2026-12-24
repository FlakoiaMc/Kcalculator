import assert from 'node:assert/strict';
import test from 'node:test';
import { fmtPace, nextPace, parsePace } from './pace.ts';

test('C12 allure : tapée avec ou sans deux-points, de 2:30 à 15:00', () => {
  assert.deepEqual(['5:30', '5,30', '530', '6', '1500'].map(parsePace), [5.5, 5.5, 5.5, 6, 15]);
  assert.deepEqual(['', '2:29', '15:01', '5:3', '5:75', 'vite'].map(parsePace), [null, null, null, null, null, null]);
  assert.deepEqual([5.5, 6, 16 / 3].map(fmtPace), ['5:30', '6:00', '5:20']);
});

test('C12 allure : par cinq secondes, sans sortir des bornes', () => {
  assert.equal(fmtPace(nextPace(6, 1)!), '6:05');
  assert.equal(fmtPace(nextPace(6, -1)!), '5:55');
  assert.equal(nextPace(2.5, -1), null);
  assert.equal(nextPace(15, 1), null);
});
