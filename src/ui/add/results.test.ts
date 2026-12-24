import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepare } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import type { RecipeItem } from '../../db/recipes.ts';
import { keyOf, searchable, sortItems, type Item } from './results.ts';

const food = (id: number, name: string, is_favorite: 0 | 1 = 0) =>
  prepare<Item>({ id, name, label: name, source: 'personal', brand: null, basis: 'g', kcal: 1, is_favorite, quality_note: null, group: null, subgroup: null } satisfies FoodItem);
const recipe = (id: number, name: string, is_favorite: 0 | 1 = 0) =>
  prepare<Item>({ id, name, label: name, kcal: 600, kcal_unknown: 0, yield_portions: 4, cooked_weight: null, is_favorite, group: null, subgroup: null } satisfies RecipeItem);
const foods = Array.from({ length: 30 }, (_, i) => food(i + 1, `Huile ${String.fromCharCode(97 + i % 26)}${i}`));
const keys = (list: readonly Item[]) => list.map(keyOf);
const f = (...ids: number[]) => ids.map((id) => `food ${id}`);

test('A9 la recherche part à deux lettres', () => {
  assert.equal(searchable('h'), false);
  assert.equal(searchable(" d' "), false);
  assert.equal(searchable('hu'), true);
});

test('A9 vingt résultats au plus, déjà utilisés compris', () => {
  const { used, others } = sortItems('huile', foods, f(30, 29));
  assert.deepEqual(keys(used), f(30, 29));
  assert.equal(others.length, 18);
  assert.ok(!keys(others).includes('food 30'));
});

test('A10 trois déjà utilisés au plus parmi les réponses, le plus récent d’abord, même au-delà du vingtième', () => {
  const index = [...foods, food(99, 'Riz blanc')];
  const { used, others } = sortItems('huile', index, f(99, 30, 2, 28, 5));
  assert.deepEqual(keys(used), f(30, 2, 28));
  assert.ok(keys(others).includes('food 5'));
});

test('A10 champ vide : les vingt derniers, sans les fiches disparues', () => {
  const recent = [...f(500), ...keys(foods.map(({ item }) => item))];
  const { used, others } = sortItems('', foods, recent);
  assert.deepEqual(keys(used), recent.slice(1, 21));
  assert.deepEqual(others, []);
});

test('R4 une recette se cherche comme un aliment, même si son numéro est aussi celui d’un aliment', () => {
  const index = [food(1, 'Riz blanc'), recipe(1, 'Chili'), food(2, 'Chili en boîte')];
  assert.deepEqual(keys(sortItems('chili', index, []).others).toSorted(), ['food 2', 'recipe 1']);
  const { used, others } = sortItems('chili', index, ['recipe 1', 'food 1']);
  assert.deepEqual([keys(used), keys(others)], [['recipe 1'], ['food 2']]);
});

test('R6 champ vide : les favoris, puis les derniers utilisés, vingt en tout', () => {
  const index = [...foods, food(40, 'Riz', 1), food(41, 'Banane', 1), recipe(1, 'Chili', 1)];
  const { used } = sortItems('', index, [...f(1, 41), ...f(...foods.map(({ item }) => item.id).slice(1))]);
  // Parmi les favoris, le dernier noté d'abord ; ceux jamais notés suivent, par nom.
  assert.deepEqual(keys(used).slice(0, 5), ['food 41', 'recipe 1', 'food 40', 'food 1', 'food 2']);
  assert.equal(used.length, 20);
});

test('R6 pendant une recherche : les favoris d’abord parmi les trois', () => {
  const index = [...foods, food(40, 'Huile de noix', 1), food(41, 'Riz', 1)];
  assert.deepEqual(keys(sortItems('huile', index, f(3, 2, 1)).used), f(40, 3, 2));
});
