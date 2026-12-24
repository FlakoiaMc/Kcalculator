import assert from 'node:assert/strict';
import { test } from 'node:test';
import { badgesOf, latest, missingTo, nextOf, streakDays, type Records } from './badges.ts';

const none: Records = {
  streak: { count: 0, days: [] },
  meals: { count: 0, days: [] },
  photos: { count: 0, days: [] },
  budget: { count: 0, days: [] },
  weighings: { count: 0, days: [] },
  recipes: { count: 0, days: [] },
  water: { count: 0, days: [] },
};

test('Jalons : 24 en sept familles, aucun d’atteint au départ', () => {
  const all = badgesOf(none);
  assert.equal(all.length, 24);
  assert.equal(all.filter(({ day }) => day).length, 0);
  assert.deepEqual(latest(all), []);
});

test('Jalons : le jour où une série atteint sa longueur, la première fois', () => {
  const days = ['2026-03-05', '2026-03-01', '2026-03-02', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31', '2026-03-28'];
  assert.deepEqual(streakDays(days, [2, 3, 4, 5]), ['2026-03-02', '2026-03-30', '2026-03-31', null]);
});

test('Jalons : les derniers atteints d’abord ; le même jour, le plus haut', () => {
  const all = badgesOf({
    ...none,
    meals: { count: 12, days: ['2026-12-01', '2026-12-04'] },
    weighings: { count: 1, days: ['2026-12-04'] },
  });
  assert.deepEqual(latest(all).map(({ family, step }) => [family, step]), [['meals', 10], ['weighings', 1], ['meals', 1]]);
});

test('Jalons : le prochain est le plus avancé, et une série rompue garde ses jalons', () => {
  const all = badgesOf({
    ...none,
    streak: { count: 1, days: ['2026-12-01', '2026-12-05'] },
    meals: { count: 45, days: ['2026-12-01', '2026-12-04'] },
    water: { count: 8.77, days: [] },
  });
  assert.equal(all.filter(({ family, day }) => family === 'streak' && day).length, 2);
  const next = nextOf(all)!;
  assert.deepEqual([next.family, next.step, missingTo(next)], ['meals', 50, 5]);
  // Au dixième, par excès : « encore 0 litre » n'existe pas.
  assert.equal(missingTo(all.find(({ family }) => family === 'water')!), 1.3);
  assert.equal(missingTo({ family: 'water', step: 10, count: 9.999, day: null }), 0.1);
});

test('Jalons : à avancement égal, le prochain est le plus petit', () => {
  const next = nextOf(badgesOf(none))!;
  assert.deepEqual([next.family, next.step], ['meals', 1]);
});

test('Jalons : plus de prochain quand tout est atteint', () => {
  const full = badgesOf(none).map((badge) => ({ ...badge, day: '2026-12-01' }));
  assert.equal(nextOf(full), null);
});
