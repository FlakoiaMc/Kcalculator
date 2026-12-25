import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Dish, Seasons } from './dish.ts';
import { inSeason, seasonal } from './season.ts';

const SEASONS: Seasons = JSON.parse(readFileSync(new URL('../../doc/specs/v2/reference/saisons.json', import.meta.url), 'utf8')).mois;
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Un plat vu par la saison de ses ingrédients ; null : elle ne compte pas. undefined : la table ne connaît pas l'aliment. */
const plate = (...seasons: (string | null | undefined)[]): Dish => ({
  ...{ title: 'Essai', minutes: null, kind: 'plat' },
  lines: seasons.map((season) => ({
    ...{ name: season ?? 'Riz', raw: 100, grams: 100, family: 'vegetable' },
    ingredient:
      season === undefined
        ? null
        : { ...{ key: 'x', name: 'X', base: 'x', raw: '1', served: '1', ml: null, piece: null, measures: {}, cupboard: false, fodmap: null }, season },
    amounts: { kcal: 1, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 },
  })),
});
const monthsOf = (...seasons: (string | null | undefined)[]) => MONTHS.filter((month) => inSeason(plate(...seasons), month, SEASONS));

test('R18 les douze mois : un plat du mois en est, le même avec un aliment hors saison n’en est plus', () => {
  const year = [
    ...[['Mâche', 'Tomate'], ['Endive', 'Fraise'], ['Betterave', 'Courgette'], ['Asperge', 'Potiron'], ['Petit pois', 'Poire'], ['Cerise', 'Panais']],
    ...[['Abricot', 'Endive'], ['Mûre', 'Asperge'], ['Raisin', 'Cerise'], ['Coing', 'Melon'], ['Châtaigne', 'Pêche'], ['Kaki', 'Aubergine']],
  ] as [string, string][];
  for (const [i, [right, wrong]] of year.entries()) {
    assert.equal(inSeason(plate(right, null), i + 1, SEASONS), true, `${right}, mois ${i + 1}`);
    assert.equal(inSeason(plate(wrong), i + 1, SEASONS), false, `${wrong}, mois ${i + 1}`);
    assert.equal(inSeason(plate(right, wrong), i + 1, SEASONS), false, `${right} et ${wrong}, mois ${i + 1}`);
  }
});

test('R18 un plat est de saison quand tous ses fruits et légumes frais le sont', () => {
  assert.deepEqual(monthsOf('Tomate', 'Courgette', 'Aubergine'), [6, 7, 8, 9]);
  assert.deepEqual(monthsOf('Potiron', 'Carotte'), [1, 9, 10, 11, 12]);
  assert.deepEqual(monthsOf('Tomate', 'Poireau'), [9]);
  assert.deepEqual(monthsOf('Fraise', 'Potiron'), []);
});

test('R18 au-delà de neuf mois, un aliment ne suffit pas à lui seul ; à neuf, si', () => {
  assert.deepEqual(monthsOf('Champignon', 'Banane'), []);
  assert.deepEqual(monthsOf('Champignon', 'Asperge'), [4, 5, 6]);
  assert.deepEqual(monthsOf('Pomme'), [1, 2, 3, 4, 8, 9, 10, 11, 12]);
  const list: Seasons = { Neuf: [1, 2, 3, 4, 5, 6, 7, 8, 9], Dix: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
  assert.deepEqual([inSeason(plate('Neuf'), 9, list), inSeason(plate('Dix'), 9, list)], [true, false]);
  assert.equal(inSeason(plate('Dix', 'Neuf'), 11, list), false); // et hors saison, il compte comme les autres
});

test('R18 conserves, surgelés, secs, jus, herbes : sans saison dans la table, ils ne comptent pas, pas plus qu’un aliment inconnu', () => {
  assert.deepEqual(monthsOf(null, undefined), []);
  assert.deepEqual(monthsOf(null, undefined, 'Tomate'), [6, 7, 8, 9]);
  assert.deepEqual(monthsOf(), []);
});

test('R18 ail, oignon et agrumes ne comptent pas, même si la table leur donne une saison', () => {
  const ignored = ['Ail', 'Oignon', 'Citron', 'Clémentine', 'Mandarine', 'Orange', 'Pamplemousse'];
  for (const name of ignored) {
    assert.ok(SEASONS[name], name);
    assert.deepEqual(monthsOf(name), [], name);
  }
  assert.deepEqual(monthsOf('Tomate', ...ignored), [6, 7, 8, 9]);
});

test('R7 les fruits et légumes de chaque mois, ceux de plus de neuf mois en dernier', () => {
  const allYear = ['Ananas', 'Avocat', 'Banane', 'Champignon', 'Cresson', 'Fruit de la passion', 'Mangue'];
  for (const month of MONTHS) {
    const names = seasonal(month, SEASONS);
    assert.deepEqual(names.slice(-7), allYear, `mois ${month}`);
    assert.deepEqual([...names].sort(), Object.keys(SEASONS).filter((name) => SEASONS[name]!.includes(month)).sort(), `mois ${month}`);
  }
  assert.deepEqual(seasonal(4, SEASONS).slice(0, -7), [
    ...['Asperge', 'Endive', 'Fenouil', 'Navet', 'Oignon', 'Pamplemousse', 'Poireau', 'Pomme', 'Radis', 'Rhubarbe', 'Épinard'],
  ]);
  assert.deepEqual(MONTHS.map((month) => seasonal(month, SEASONS).length - 7), [29, 25, 19, 11, 13, 24, 25, 26, 34, 33, 33, 28]);
});
