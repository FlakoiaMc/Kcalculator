import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepare } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import type { RecipeItem } from '../../db/recipes.ts';
import { keyOf, listOf, searchable, shortName, sortItems, type Item } from './results.ts';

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

test('R4 R6 A10 champ vide : favoris, recettes et mes aliments, le dernier noté d’abord, puis par nom, sans limite', () => {
  const ciqual = prepare<Item>({ ...(food(50, 'Abricot').item as FoodItem), source: 'ciqual', is_favorite: 1 });
  const index = [...foods, ciqual, food(40, 'Zeste', 1), recipe(1, 'Chili', 1), recipe(2, 'Aligot'), recipe(3, 'Soupe')];
  const recent = ['recipe 3', 'food 40', 'food 7'];
  assert.deepEqual(keys(listOf('favorites', index, recent)), ['food 40', 'food 50', 'recipe 1']);
  assert.deepEqual(keys(listOf('recipes', index, recent)), ['recipe 3', 'recipe 2', 'recipe 1']);
  const mine = keys(listOf('own', index, recent));
  assert.equal(mine.length, 31);
  assert.deepEqual(mine.slice(0, 2), ['food 40', 'food 7']);
});

test('A11 le nom court s’arrête à la première virgule, pas à celle d’un nombre', () => {
  assert.deepEqual(shortName('Riz blanc, cuit, sans sel ajouté'), ['Riz blanc', 'cuit, sans sel ajouté']);
  assert.deepEqual(shortName('Lait 1,5 % de MG, UHT'), ['Lait 1,5 % de MG', 'UHT']);
  assert.deepEqual(shortName('Granola'), ['Granola', '']);
});

test('A11 le nom montré ne répète pas l’état que dit son étiquette', () => {
  assert.deepEqual(shortName('Riz blanc, cuit, sans sel ajouté', 'cuit'), ['Riz blanc', 'sans sel ajouté']);
  assert.deepEqual(shortName('Riz blanc, précuit, cuit, sans sel ajouté', 'cuit'), ['Riz blanc', 'précuit, sans sel ajouté']);
  assert.deepEqual(shortName('Riz, mélange de variétés (blanc, complet, etc.), cru', 'cru'), ['Riz', 'mélange de variétés (blanc, complet, etc.)']);
  assert.deepEqual(shortName('Oeuf cru', 'cru'), ['Oeuf', '']);
  assert.deepEqual(shortName('Poulet, viande et peau crues', 'cru'), ['Poulet', 'viande et peau']);
  assert.deepEqual(shortName('Brocoli, cuit à la vapeur', 'cuit'), ['Brocoli', 'cuit à la vapeur']);
  assert.deepEqual(shortName('Cru', 'cru'), ['Cru', '']);
});

test('A11 le nom montré laisse de côté les mots de Ciqual', () => {
  assert.deepEqual(shortName('Tomate sans précision, crue (aliment moyen)', 'cru'), ['Tomate', '']);
  assert.deepEqual(shortName('Croissant, sans précision (aliment moyen)'), ['Croissant', '']);
  assert.deepEqual(shortName('Brie, sans précision sur le type de lait'), ['Brie', 'sans précision sur le type de lait']);
});
