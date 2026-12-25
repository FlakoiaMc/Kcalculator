import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signed } from '../../core/format.ts';
import type { DayFact } from '../../core/progress.ts';
import { byMonth, datesText, daysText, eatenText, macroIn, shortDay, skippedText, spanDays, stepText } from './words.ts';

const plain = (text: string) => text.replace(/[\u202f\u00a0]/g, ' ');
const fact = (part: Partial<DayFact>) => ({ day: '2026-12-23', entries: 1, pending: 0, kcal_unknown: 0, kcal: 2000, ...part }) as DayFact;

test('S3 la moyenne dit ses jours et ceux laissés de côté', () => {
  assert.deepEqual([1, 2].map((n) => plain(daysText(n))), ['1 jour', '2 jours']);
  assert.deepEqual([1, 7].map((n) => plain(skippedText(n))), ['1 jour laissé de côté', '7 jours laissés de côté']);
});

test('S4 le mangé d’un jour : connu, incomplet, en attente ou vide, jamais zéro pour l’inconnu', () => {
  assert.equal(plain(eatenText(fact({}))), '2 000 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 900, kcal_unknown: 1 }))), 'au moins 900 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 900, pending: 1 }))), 'au moins 900 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 0, pending: 1 }))), '? kcal');
  assert.equal(plain(eatenText(undefined)), 'rien noté');
});

test('règle 3, J19 les macros d’un jour suivent ses calories : « ? » si rien n’est connu, « au moins » si un repas attend', () => {
  const macros = (part: Partial<DayFact>) => plain(macroIn(fact({ protein: 50, protein_unknown: 0, ...part }), 'protein'));
  assert.equal(macros({}), '50 g');
  assert.equal(macros({ protein: 0 }), '0 g');
  assert.equal(macros({ pending: 1 }), 'au moins 50 g');
  assert.equal(macros({ protein_unknown: 1 }), 'au moins 50 g');
  assert.equal(macros({ protein: 0, pending: 1 }), '?');
  assert.equal(macros({ protein: 0, protein_unknown: 1 }), '?');
  assert.equal(macroIn(null, 'fat'), '?');
});

test('S3 la période : les derniers jours finis, sans aujourd’hui, passage d’année compris', () => {
  const days = spanDays(7, '2027-01-03');
  assert.deepEqual([days.length, days[0], days[6]], [7, '2026-12-27', '2027-01-02']);
  assert.equal(plain(shortDay('2026-12-01', '2026-12-24')), '1er déc.');
  assert.equal(plain(shortDay('2025-05-12', '2026-12-24')), '12 mai 2025');
});

test('S16 la période s’écrit en dates : le mois et l’année ne se répètent pas', () => {
  const said = (from: string, to: string, today = '2026-12-25') => plain(datesText(from, to, today));
  assert.equal(said('2026-12-18', '2026-12-24'), '18 au 24 décembre');
  assert.equal(said('2026-11-25', '2026-12-24'), '25 novembre au 24 décembre');
  assert.equal(said('2026-10-01', '2026-10-07', '2026-10-08'), '1er au 7 octobre');
  assert.equal(said('2026-12-29', '2027-01-04', '2027-01-05'), '29 décembre 2026 au 4 janvier');
  assert.equal(said('2026-12-25', '2026-12-31', '2027-01-01'), '25 au 31 décembre 2026');
});

test('S1 les pesées par mois, la plus récente d’abord, chacune face à la précédente', () => {
  const list = [
    { day: '2025-12-30', kg: 82 },
    { day: '2026-11-30', kg: 81 },
    { day: '2026-12-02', kg: 81.4 },
    { day: '2026-12-09', kg: 80.2 },
  ];
  const months = byMonth(list);
  assert.deepEqual(months.map(({ month }) => month), ['Décembre 2026', 'Novembre 2026', 'Décembre 2025']);
  assert.deepEqual(months[0]!.rows, [{ day: '2026-12-09', kg: 80.2, before: 81.4 }, { day: '2026-12-02', kg: 81.4, before: 81 }]);
  assert.equal(months[2]!.rows[0]!.before, null);
  assert.equal(plain(stepText(80.2, 81.4)), '−1,2 kg');
  assert.deepEqual([signed(0.4, 1), signed(0), signed(-120)], ['+0,4', '0', '−120']);
});
