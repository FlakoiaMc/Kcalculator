import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mealAt, SECTION_LABELS, sectionOf, timeIn } from './meal.ts';

test('J6 la section se déduit de l’heure : Matin avant 11 h, Midi avant 17 h, Soir ensuite', () => {
  const cases = { '00:00': 'Matin', '10:59': 'Matin', '11:00': 'Midi', '16:10': 'Midi', '16:59': 'Midi', '17:00': 'Soir', '23:59': 'Soir' };
  for (const [time, section] of Object.entries(cases)) assert.equal(SECTION_LABELS[mealAt(time)], section, time);
});

test('J6 un ancien goûter s’affiche dans Midi', () => {
  assert.deepEqual((['breakfast', 'lunch', 'snack', 'dinner'] as const).map(sectionOf), ['breakfast', 'lunch', 'lunch', 'dinner']);
});

test('J31 l’heure est celle du moment dans la section, sinon 8 h, 12 h 30 ou 19 h 30', () => {
  assert.equal(timeIn('breakfast', '14:32'), '08:00'); // l'exemple du PRD
  assert.equal(timeIn('lunch', '14:32'), '14:32');
  assert.equal(timeIn('lunch', '08:10'), '12:30');
  assert.equal(timeIn('dinner', '14:32'), '19:30');
  assert.equal(timeIn('dinner', '21:05'), '21:05');
});
