import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MEAL_LABELS, mealAt } from './meal.ts';

test('J6 le repas se déduit de l’heure : avant 11 h, avant 15 h, avant 18 h, ensuite', () => {
  const cases = {
    '00:00': 'breakfast',
    '10:59': 'breakfast',
    '11:00': 'lunch',
    '14:59': 'lunch',
    '15:00': 'snack',
    '17:59': 'snack',
    '18:00': 'dinner',
    '23:59': 'dinner',
  };
  for (const [time, meal] of Object.entries(cases)) assert.equal(mealAt(time), meal, time);
});

test('J6 chaque repas a son nom français', () => {
  assert.equal(MEAL_LABELS[mealAt('08:00')], 'Petit-déjeuner');
  assert.equal(MEAL_LABELS[mealAt('12:30')], 'Déjeuner');
  assert.equal(MEAL_LABELS[mealAt('16:30')], 'Goûter');
  assert.equal(MEAL_LABELS[mealAt('20:00')], 'Dîner');
});
