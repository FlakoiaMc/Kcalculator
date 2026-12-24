import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DayFact } from '../../core/progress.ts';
import { averageText, eatenText, shortDay, skippedText, spanDays } from './words.ts';

const plain = (text: string) => text.replace(/[\u202f\u00a0]/g, ' ');
const mean = (days: number, skipped: number) => ({ days, skipped, kcal: 2100, protein: 0, carbs: 0, fat: 0 });
const fact = (part: Partial<DayFact>) => ({ day: '2026-12-23', entries: 1, pending: 0, kcal_unknown: 0, kcal: 2000, ...part }) as DayFact;

test('S3 la moyenne dit ses jours et ceux laissés de côté', () => {
  assert.equal(plain(averageText(mean(2, 5))), '2 100 kcal sur 2 jours ; 5 jours laissés de côté');
  assert.equal(plain(averageText(mean(1, 1))), '2 100 kcal sur 1 jour ; 1 jour laissé de côté');
  assert.equal(plain(averageText(mean(7, 0))), '2 100 kcal sur 7 jours');
  assert.equal(plain(skippedText(7)), '7 jours laissés de côté');
});

test('S4 le mangé d’un jour : connu, incomplet, en attente ou vide, jamais zéro pour l’inconnu', () => {
  assert.equal(plain(eatenText(fact({}))), '2 000 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 900, kcal_unknown: 1 }))), 'au moins 900 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 900, pending: 1 }))), 'au moins 900 kcal');
  assert.equal(plain(eatenText(fact({ kcal: 0, pending: 1 }))), '? kcal');
  assert.equal(plain(eatenText(undefined)), 'rien noté');
});

test('S3 la période : les derniers jours finis, sans aujourd’hui, passage d’année compris', () => {
  const days = spanDays(7, '2027-01-03');
  assert.deepEqual([days.length, days[0], days[6]], [7, '2026-12-27', '2027-01-02']);
  assert.equal(plain(shortDay('2026-12-01', '2026-12-24')), '1er déc.');
  assert.equal(plain(shortDay('2025-05-12', '2026-12-24')), '12 mai 2025');
});
