import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edit, EMPTY, problem } from './form.ts';

const CUT = { kcal: 1961, protein: 140, carbs: 213, fat: 61 };

test('C1 sans cible, les glucides se remplissent dès que les trois autres sont là, dans n’importe quel ordre', () => {
  const two = edit(edit(EMPTY, 'fat', 61), 'kcal', 1961);
  assert.deepEqual(two, { kcal: 1961, protein: null, carbs: null, fat: 61 });
  assert.deepEqual(edit(two, 'protein', 140), CUT);
});

test('C1 sans cible, les trois macros donnent les calories', () => {
  const two = edit(edit(EMPTY, 'carbs', 212), 'protein', 140);
  assert.deepEqual(edit(two, 'fat', 61), { kcal: 1957, protein: 140, carbs: 212, fat: 61 });
  assert.deepEqual(edit(edit(edit(EMPTY, 'protein', 140), 'fat', 61), 'carbs', 212), { ...CUT, kcal: 1957, carbs: 212 });
});

test('C1 calories et glucides d’abord : ce sont les glucides qui suivent', () => {
  const three = edit(edit(edit(EMPTY, 'kcal', 1961), 'carbs', 50), 'protein', 140);
  assert.deepEqual(edit(three, 'fat', 61), CUT);
});

test('C2 l’excès ne propose de retirer que ce que la cible contient', () => {
  const say = (kcal: number, protein: number, fat: number) => problem({ kcal, protein, fat, carbs: 0 });
  assert.equal(say(1961, 193, 144), '107 kcal de trop : retire 27 g de protéines ou 12 g de lipides.'.replace(/ (?=kcal|g )/g, '\u00a0'));
  assert.match(say(1000, 20, 114)!, /: retire 12\sg de lipides\.$/);
  assert.match(say(1000, 267, 11)!, /: retire 42\sg de protéines\.$/);
  assert.match(say(800, 400, 200)!, /^2\s600\skcal de trop : retire des protéines et des lipides\.$/);
});

test('C3 un nombre tapé ou calculé hors de ses bornes se dit ; une cible juste ou incomplète, rien', () => {
  assert.match(problem({ kcal: 620, protein: 100, carbs: 10, fat: 20 })!, /^620\skcal : il en faut entre 800 et 10\s000\.$/);
  assert.match(problem({ kcal: 8000, protein: 100, carbs: 1675, fat: 100 })!, /^1\s675\sg de glucides : 1\s000\sg au plus\.$/);
  assert.match(problem({ ...CUT, kcal: 18 })!, /^18\skcal : il en faut entre 800/);
  assert.match(problem({ ...CUT, protein: 1200 })!, /^1\s200\sg de protéines : 1\s000\sg au plus\.$/);
  assert.match(problem({ ...CUT, fat: 1001 })!, /de lipides : 1\s000\sg au plus\.$/);
  assert.equal(problem(CUT), null);
  assert.equal(problem(EMPTY), null);
});
