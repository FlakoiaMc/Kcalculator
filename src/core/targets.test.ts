import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { carbsFor, excess, link, TARGET_LIMITS, withinBounds } from './targets.ts';
import type { Target } from './types.ts';

const BASE: Target = Object.freeze({ kcal: 2000, protein: 150, carbs: 193, fat: 70 });

test('C1 changer les calories, les protéines ou les lipides recalcule les glucides', () => {
  assert.deepEqual(link(BASE, 'kcal', 1800), { ...BASE, kcal: 1800, carbs: 143 });
  assert.deepEqual(link(BASE, 'protein', 160), { ...BASE, protein: 160, carbs: 183 });
  assert.deepEqual(link(BASE, 'fat', 60), { ...BASE, fat: 60, carbs: 215 });
});

test('C1 changer les glucides recalcule les calories', () => {
  assert.deepEqual(link(BASE, 'carbs', 200), { ...BASE, carbs: 200, kcal: 2030 });
  assert.deepEqual(link(BASE, 'carbs', 0), { ...BASE, carbs: 0, kcal: 1230 });
});

test('C1 retaper le même nombre de glucides ne déplace pas les calories', () => {
  assert.deepEqual(link(BASE, 'carbs', 193), BASE); // 4 × 150 + 9 × 70 + 4 × 193 = 2 002
});

test('C1 les quatre nombres se tiennent à 2 kcal près, comme la base l’exige', () => {
  for (let kcal = 1990; kcal <= 2010; kcal++) {
    const { protein, carbs, fat } = link(BASE, 'kcal', kcal);
    assert.ok(Math.abs(kcal - (4 * protein + 9 * fat + 4 * carbs)) <= 2, String(kcal));
  }
});

test('C1 protéines et lipides au-dessus des calories : les glucides s’arrêtent à zéro', () => {
  const over = link({ kcal: 1663, protein: 200, carbs: 13, fat: 90 }, 'protein', 240);
  assert.deepEqual(over, { kcal: 1663, protein: 240, carbs: 0, fat: 90 });
  assert.equal(excess(over)?.kcal, 107);
});

test('C3 un nombre à virgule tapé dans une cible devient entier', () => {
  assert.deepEqual(link(BASE, 'kcal', 1799.5), { ...BASE, kcal: 1800, carbs: 143 });
  assert.deepEqual(link(BASE, 'protein', 159.6), { ...BASE, protein: 160, carbs: 183 });
  assert.deepEqual(link(BASE, 'carbs', 200.4), { ...BASE, carbs: 200, kcal: 2030 });
});

test('C2 l’excès se dit en calories et en grammes, arrondis au-dessus', () => {
  assert.deepEqual(excess({ kcal: 1663, protein: 240, carbs: 0, fat: 90 }), { kcal: 107, protein: 27, fat: 12 });
  assert.deepEqual(excess({ kcal: 1229, protein: 150, carbs: 0, fat: 70 }), { kcal: 1, protein: 1, fat: 1 });
  assert.deepEqual(excess({ kcal: 1194, protein: 150, carbs: 0, fat: 70 }), { kcal: 36, protein: 9, fat: 4 });
});

test('C2 pas d’excès tant que protéines et lipides tiennent dans les calories', () => {
  assert.equal(excess(BASE), null);
  assert.equal(excess({ kcal: 1230, protein: 150, carbs: 0, fat: 70 }), null);
});

test('C3 800 à 10 000 kcal, 0 à 1 000 g par macro, nombres entiers', () => {
  const ok = (change: Partial<Target>) => withinBounds({ ...BASE, ...change });
  assert.deepEqual([799, 800, 10000, 10001].map((kcal) => ok({ kcal })), [false, true, true, false]);
  for (const macro of ['protein', 'carbs', 'fat'])
    assert.deepEqual([-1, 0, 1000, 1001].map((g) => ok({ [macro]: g })), [false, true, true, false], macro);
  assert.equal(ok({ kcal: 1999.5 }), false);
  assert.equal(ok({ fat: Number.NaN }), false);
});

test('C3 les champs de l’écran Cibles reçoivent ces mêmes bornes', () => {
  assert.deepEqual(TARGET_LIMITS.kcal, { min: 800, max: 10_000 });
  for (const macro of ['protein', 'carbs', 'fat'] as const) assert.deepEqual(TARGET_LIMITS[macro], { min: 0, max: 1000 });
});

test('C5 les glucides du jour prennent la différence', () => {
  assert.equal(carbsFor(1961, 192, 72), 136); // C19
  assert.equal(carbsFor(1718, 204, 77), 52); // C17
  assert.equal(carbsFor(2471, 192, 72), 264); // 510 kcal de plus, toutes en glucides
  assert.equal(carbsFor(2161, 192, 72), 186); // C21 : 200 kcal de report
});

test('C5 mêmes glucides que les dix cas de référence', () => {
  const golden = new URL('../../doc/specs/reference/moteur/golden.json', import.meta.url);
  const cases: { corrige: { cible: number; P: number; L: number; G: number } }[] = JSON.parse(readFileSync(golden, 'utf8')).cas;
  assert.equal(cases.length, 10);
  for (const { corrige } of cases) assert.equal(carbsFor(corrige.cible, corrige.P, corrige.L), corrige.G);
});
