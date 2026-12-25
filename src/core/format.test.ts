import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmt, fmtGrams, fmtKcal, headline, plural } from './format.ts';

test('partie 16 un nombre s’écrit à la française : milliers, virgule, vrai signe moins', () => {
  assert.equal(fmt(1961), '1\u202f961');
  assert.equal(fmt(2255000), '2\u202f255\u202f000');
  assert.equal(fmt(999), '999');
  assert.equal(fmt(12.5, 1), '12,5');
  assert.equal(fmt(1234.56, 1), '1\u202f234,6');
  assert.equal(fmt(-120), '\u2212120');
  assert.equal(fmt(-1234.5, 1), '\u22121\u202f234,5');
});

test('J2 deux décimales au plus, sans zéro de fin', () => {
  assert.equal(fmt(1.5169, 2), '1,52');
  assert.equal(fmt(1.5, 2), '1,5');
  assert.equal(fmt(2, 2), '2');
  assert.equal(fmt(10, 2), '10');
  assert.equal(fmt(0.05, 2), '0,05');
  assert.equal(fmt(0.1 + 0.2, 2), '0,3');
  assert.equal(fmt(1.005, 2), '1,01');
  assert.equal(fmt(999.996, 2), '1\u202f000');
});

test('J2 un reste presque nul s’écrit 0, sans signe', () => {
  assert.equal(fmt(-0.4), '0');
  assert.equal(fmt(-0.004, 2), '0');
  assert.equal(fmt(-0), '0');
});

test('J19 une valeur inconnue s’écrit « ? », zéro reste zéro', () => {
  assert.equal(fmtKcal(null), '?\u00a0kcal');
  assert.equal(fmtGrams(null), '?\u00a0g');
  assert.equal(fmtKcal(0), '0\u00a0kcal');
  assert.equal(fmtGrams(0), '0\u00a0g');
});

test('J2 calories et grammes à l’unité, une décimale si on la demande', () => {
  assert.equal(fmtKcal(395.54), '396\u00a0kcal');
  assert.equal(fmtKcal(1961), '1\u202f961\u00a0kcal');
  assert.equal(fmtGrams(18.245), '18\u00a0g');
  assert.equal(fmtGrams(1.24, 1), '1,2\u00a0g');
});

test('partie 16 le pluriel commence à deux', () => {
  assert.deepEqual([0, 1, 1.99, 2, 120].map((x) => plural(x, 'gramme')), ['gramme', 'gramme', 'gramme', 'grammes', 'grammes']);
});

const show = (budget: number | null, eaten: number, unknown = 0, mode: 'remaining' | 'eaten' = 'remaining') => {
  const { prefix, number, suffix } = headline({ budget, eaten, unknown, mode });
  return [prefix, number, suffix].filter(Boolean).join(' ').replaceAll('\u202f', ' ');
};

test('J11 le grand chiffre dit le reste ou le mangé', () => {
  assert.equal(show(1961, 633.04), '1 328 kcal restantes');
  assert.equal(show(1961, 633.04, 0, 'eaten'), '633 kcal mangées');
  assert.equal(show(2000, 2000), '0 kcal restante');
});

test('J11 reste = budget − arrondi(mangé) : les deux nombres affichés font toujours le budget', () => {
  assert.equal(show(1961, 632.5, 0, 'eaten'), '633 kcal mangées');
  assert.equal(show(1961, 632.5), '1 328 kcal restantes');
  assert.equal(show(2000, 2000.4), '0 kcal restante');
});

test('J11 sans cible, le grand chiffre dit toujours le mangé', () => {
  assert.equal(show(null, 633.04), '633 kcal mangées');
  assert.equal(show(null, 0), '0 kcal mangée');
});

test('J19 avec une ligne « ? », le reste est « au plus », le mangé « au moins »', () => {
  assert.equal(show(2451, 555.54, 1), 'au plus 1 895 kcal restantes');
  assert.equal(show(2451, 555.54, 1, 'eaten'), 'au moins 556 kcal mangées');
  assert.equal(show(null, 555.54, 2), 'au moins 556 kcal mangées');
});

test('J19 budget dépassé : « de trop », et « au moins » s’il manque encore des calories', () => {
  assert.equal(show(2000, 2120.2), '120 kcal de trop');
  assert.equal(show(2000, 2120.2, 1), 'au moins 120 kcal de trop');
});

test('J19 rien de connu encore : le grand chiffre dit « ? », jamais « au moins 0 »', () => {
  assert.deepEqual(headline({ budget: null, eaten: 0, unknown: 1, mode: 'remaining' }), { prefix: '', number: '?', suffix: 'kcal mangées' });
  assert.deepEqual(headline({ budget: 1961, eaten: 0, unknown: 1, mode: 'eaten' }), { prefix: '', number: '?', suffix: 'kcal mangées' });
  assert.equal(headline({ budget: 1961, eaten: 0, unknown: 1, mode: 'remaining' }).prefix, 'au plus');
  assert.equal(headline({ budget: null, eaten: 0, unknown: 0, mode: 'eaten' }).number, '0');
});
