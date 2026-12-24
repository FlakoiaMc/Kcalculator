import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepare } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import { searchable, sortFoods } from './results.ts';

const item = (id: number, name: string) =>
  prepare({ id, name, label: name, source: 'personal', brand: null, basis: 'g', kcal: 1, is_favorite: 0, quality_note: null, group: null, subgroup: null } satisfies FoodItem);
const foods = Array.from({ length: 30 }, (_, i) => item(i + 1, `Huile ${String.fromCharCode(97 + i % 26)}${i}`));
const ids = (list: readonly FoodItem[]) => list.map(({ id }) => id);

test('A9 la recherche part à deux lettres', () => {
  assert.equal(searchable('h'), false);
  assert.equal(searchable(" d' "), false);
  assert.equal(searchable('hu'), true);
});

test('A9 vingt résultats au plus, déjà utilisés compris', () => {
  const { used, others } = sortFoods('huile', foods, [30, 29]);
  assert.deepEqual(ids(used), [30, 29]);
  assert.equal(others.length, 18);
  assert.ok(!ids(others).includes(30));
});

test('A10 trois déjà utilisés au plus parmi les réponses, le plus récent d’abord, même au-delà du vingtième', () => {
  const index = [...foods, item(99, 'Riz blanc')];
  const { used, others } = sortFoods('huile', index, [99, 30, 2, 28, 5]);
  assert.deepEqual(ids(used), [30, 2, 28]);
  assert.ok(ids(others).includes(5));
});

test('A10 champ vide : les vingt derniers, sans les fiches disparues', () => {
  const recent = [500, ...foods.map(({ item }) => item.id)];
  const { used, others } = sortFoods('', foods, recent);
  assert.deepEqual(ids(used), recent.slice(1, 21));
  assert.deepEqual(others, []);
});
