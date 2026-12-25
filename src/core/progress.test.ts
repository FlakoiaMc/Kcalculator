import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from './day.ts';
import { totals } from './nutrition.ts';
import { averages, bmi, dayStatus, type DayFact } from './progress.ts';

const TODAY = '2026-12-24';
const ago = (n: number) => addDays(TODAY, -n);
const fact = (day: string, kcal: number, change: Partial<DayFact> = {}): DayFact => ({
  ...{ ...totals([]), day, kcal, entries: 1, pending: 0 },
  ...change,
});

test('S3 2 000, 2 200 et « au moins 900 » donnent 2 100 sur deux jours', () => {
  const facts = [
    fact(ago(3), 900, { kcal_unknown: 1 }),
    fact(ago(2), 2200, { protein: 150, carbs: 220, fat: 80 }),
    fact(ago(1), 2000, { protein: 130, carbs: 200, fat: 70 }),
  ];
  assert.deepEqual(averages(facts, 7, TODAY), { days: 2, skipped: 5, kcal: 2100, protein: 140, carbs: 210, fat: 75 });
});

test('S3 ni aujourd’hui, ni un jour en attente, ni une macro inconnue, ni un jour sans repas', () => {
  const facts = [
    fact(TODAY, 400),
    fact(ago(1), 500, { pending: 1 }),
    fact(ago(2), 500, { protein_unknown: 1 }),
    fact(ago(3), 0, { entries: 0 }),
    fact(ago(4), 1800),
  ];
  const { days, skipped, kcal } = averages(facts, 7, TODAY)!;
  assert.deepEqual([days, skipped, kcal], [1, 6, 1800]);
});

test('S3 la période a exactement 7, 30 ou 90 jours ; sans jour qui compte, rien', () => {
  const facts = [7, 8, 30, 31, 90, 91].map((n) => fact(ago(n), 2000));
  const days = ([7, 30, 90] as const).map((span) => averages(facts, span, TODAY)!.days);
  assert.deepEqual(days, [1, 3, 5]);
  assert.equal(averages([fact(TODAY, 2000)], 7, TODAY), null);
});

test('J24 vert de 90 à 110 % du budget, bornes comprises ; orange au-dessus, gris en dessous', () => {
  const status = (kcal: number) => dayStatus(fact(TODAY, kcal), 2000);
  assert.deepEqual([1799.4, 1799.5, 2200.4, 2200.5].map(status), ['under', 'good', 'good', 'over']);
});

test('J24 rien noté : vide ; en attente, incomplet ou sans cible : gris', () => {
  assert.equal(dayStatus(undefined, 2000), 'empty');
  assert.equal(dayStatus(fact(TODAY, 0, { entries: 0 }), 2000), 'empty');
  assert.equal(dayStatus(fact(TODAY, 2000, { pending: 1 }), 2000), 'under');
  assert.equal(dayStatus(fact(TODAY, 2500, { kcal_unknown: 1 }), 2000), 'under');
  assert.equal(dayStatus(fact(TODAY, 2000), null), 'under');
});

test('S2 IMC : poids sur taille au carré, en mètres', () => {
  assert.equal(bmi(80, 180).toFixed(1), '24.7');
});
