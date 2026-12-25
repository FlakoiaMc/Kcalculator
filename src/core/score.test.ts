import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Budget } from './budget.ts';
import { totals } from './nutrition.ts';
import { dayScore, lowestPart, scoreGaps, type ScorePart } from './score.ts';
import type { Totals } from './types.ts';

const budget: Budget = { kcal: 2000, protein: 100, carbs: 260, fat: 62, base: 2000, report: 0 };
const full: Totals = { ...totals([]), kcal: 2000, protein: 100, carbs: 260, fat: 62, fiber: 30, sugars: 60, salt: 4 };
const points = (key: ScorePart['key'], change: Partial<Totals>) =>
  dayScore({ ...full, ...change }, budget, 0)!.parts.find((part) => part.key === key)!.points;

test('S10 Score : un jour à ses repères vaut 100, en cinq parts de 40, 25, 15, 10 et 10', () => {
  const { score, parts } = dayScore(full, budget, 0)!;
  assert.equal(score, 100);
  assert.deepEqual(parts.map(({ of }) => of), [40, 25, 15, 10, 10]);
  assert.equal(lowestPart(parts), null);
});

test('S10 Score : les calories, pleines de 90 à 110 %, puis en baisse régulière jusqu’à 50 et 150 %', () => {
  const eaten = [0, 1000, 1400, 1800, 2200, 2600, 3000, 5000];
  assert.deepEqual(eaten.map((kcal) => points('kcal', { kcal })), [0, 0, 20, 40, 40, 20, 0, 0]);
});

test('S10 Score : les protéines, pleines dès 90 % de la cible, et sans objet si elle vaut zéro', () => {
  assert.deepEqual([0, 45, 90, 180].map((protein) => points('protein', { protein })), [0, 13, 25, 25]);
  assert.equal(dayScore({ ...full, protein: 0 }, { ...budget, protein: 0 }, 0)!.score, 100);
});

test('S10 Score : fibres, sucres et sel, d’après leurs repères', () => {
  assert.deepEqual([0, 15, 30, 50].map((fiber) => points('fiber', { fiber })), [0, 8, 15, 15]);
  assert.deepEqual([0, 100, 150, 200, 300].map((sugars) => points('sugars', { sugars })), [10, 10, 5, 0, 0]);
  assert.deepEqual([0, 5, 7.5, 10, 12].map((salt) => points('salt', { salt })), [10, 10, 5, 0, 0]);
});

test('S10 Score : la somme des points affichés, et la part la plus basse', () => {
  const { score, parts } = dayScore({ ...full, kcal: 1450, fiber: 11, salt: 6.1 }, budget, 0)!;
  assert.equal(score, parts.reduce((sum, part) => sum + part.points, 0));
  const { key, amount, goal } = lowestPart(parts)!;
  assert.deepEqual({ key, amount, goal }, { key: 'fiber', amount: 11, goal: 30 });
});

test('S10 Score : règle 3, des fibres inconnues ne valent ni zéro ni quinze : leur part sort, et le score se ramène à 100', () => {
  const day = { ...full, kcal: 1800, protein: 90, fiber: 0, fiber_unknown: 1, sugars: 60, salt: 7.5 };
  const { score, parts } = dayScore(day, budget, 0)!;
  assert.equal(score, 94); // 40 + 25 + 10 + 5, sur 85
  assert.deepEqual(parts.filter(({ unknown }) => unknown).map(({ key, points }) => [key, points]), [['fiber', 0]]);
  assert.equal(lowestPart(parts)!.key, 'salt'); // une part inconnue n'est pas la plus basse
  assert.equal(dayScore({ ...day, sugars_unknown: 1, salt_unknown: 1 }, budget, 0)!.score, 100);
});

test('S10 Score : règle 3, rien de noté, sans cible, en attente, calories ou protéines inconnues, pas de score mais ce qui manque', () => {
  const unknown = { ...full, kcal_unknown: 1, protein_unknown: 2 };
  assert.equal(dayScore(null, budget, 0), null);
  assert.equal(dayScore(full, null, 0), null);
  assert.equal(dayScore(full, budget, 1), null);
  assert.equal(dayScore(unknown, budget, 0), null);
  assert.equal(dayScore({ ...full, carbs_unknown: 1 }, budget, 0)?.score, 100); // les glucides ne comptent pas
  assert.deepEqual(scoreGaps(full, budget, 0), []);
  assert.deepEqual(scoreGaps(null, null, 0), ['target', 'entry']);
  assert.deepEqual(scoreGaps(unknown, budget, 1), ['pending', 'kcal', 'protein']);
});
