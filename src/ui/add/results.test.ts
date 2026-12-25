import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepare } from '../../core/search.ts';
import type { FoodCard } from '../../db/foods.ts';
import type { Noted } from '../../db/recent.ts';
import { listOf, recentsOf, searchable, shortName, sortItems, type Recent } from './results.ts';

const food = (id: number, name: string, more: Partial<FoodCard> = {}) =>
  prepare<FoodCard>({
    ...{ id, name, label: name, source: 'personal', source_code: null, brand: null, basis: 'g', kcal: 1, is_favorite: 0 },
    ...{ quality_note: null, image_url: null, group: null, subgroup: null, ...more },
  });
const star = { is_favorite: 1 } as const;
const foods = Array.from({ length: 30 }, (_, i) => food(i + 1, `Huile ${String.fromCharCode(97 + i % 26)}${i}`));
const ids = (list: readonly FoodCard[]) => list.map(({ id }) => id);
/** « food 1 », « recipe 3 », « entry 7 mealdb:53006 », une étoile au bout. */
const noted = (...keys: string[]): Noted[] =>
  keys.map((key) => {
    const [kind, id, ref = null] = key.replace('*', '').split(' ');
    return { kind: kind as Noted['kind'], id: Number(id), ref: kind === 'recipe' ? `recipe:${id}` : ref, starred: key.endsWith('*') ? 1 : 0 };
  });
const says = (rows: readonly Recent[]) => rows.map((row) => (row.kind === 'food' ? `food ${row.food.id}` : row.kind === 'entry' ? `entry ${row.id}` : row.ref));

test('A9 la recherche part à deux lettres', () => {
  assert.equal(searchable('h'), false);
  assert.equal(searchable(" d' "), false);
  assert.equal(searchable('hu'), true);
  assert.deepEqual(sortItems('h', foods, [1]), { used: [], others: [], dishesFirst: false });
});

test('A9 vingt résultats au plus, déjà utilisés compris', () => {
  const { used, others } = sortItems('huile', foods, [30, 29]);
  assert.deepEqual(ids(used), [30, 29]);
  assert.equal(others.length, 18);
  assert.ok(!ids(others).includes(30));
});

test('A10 trois déjà utilisés au plus parmi les réponses, le plus récent d’abord, même au-delà du vingtième', () => {
  const index = [...foods, food(99, 'Riz blanc')];
  const { used, others } = sortItems('huile', index, [99, 30, 2, 28, 5]);
  assert.deepEqual(ids(used), [30, 2, 28]);
  assert.ok(ids(others).includes(5));
});

test('R6 pendant une recherche : les favoris d’abord parmi les trois', () => {
  const index = [...foods, food(40, 'Huile de noix', star), food(41, 'Riz', star)];
  assert.deepEqual(ids(sortItems('huile', index, [3, 2, 1]).used), [40, 3, 2]);
});

test('A18 les recettes d’abord si la meilleure fiche est un plat composé, ou si aucune ne répond à tous les mots', () => {
  const index = [food(1, 'Moussaka, préemballée', { group: '01' }), food(2, 'Riz blanc, cuit', { group: '03' }), food(3, 'Riz cantonais', { group: '01' }), food(4, 'Sésame', { group: '04' })];
  const first = (query: string) => sortItems(query, index, []).dishesFirst;
  assert.equal(first('moussaka'), true);
  assert.equal(first('riz'), false);
  assert.equal(first('riz cantonais'), true);
  assert.equal(first('shakshouka'), true);
  assert.equal(first('poulet au sésame'), true); // une graine ne répond qu'à un mot
});

test('A10 champ vide : les vingt derniers, un plat au milieu des aliments, sans les fiches disparues', () => {
  const rows = recentsOf(noted('entry 7 mealdb:53006', 'food 500', 'recipe 3', ...foods.map(({ item }) => `food ${item.id}`)), foods, new Set(), [{ ref: 'recipe:3', title: 'Chili' }]);
  assert.equal(rows.length, 20);
  assert.deepEqual(says(rows).slice(0, 4), ['entry 7', 'recipe:3', 'food 1', 'food 2']);
});

test('A10 R4 quand on ne choisit que des aliments, ni recettes, ni plats', () => {
  assert.deepEqual(says(recentsOf(noted('entry 7 recipe:3*', 'recipe 4*', 'food 1'), foods, new Set(['recipe:3', 'recipe:4']), null)), ['food 1']);
});

test('R6 champ vide : les favoris, notés puis jamais notés, par nom, puis les derniers utilisés', () => {
  const index = [...foods, food(40, 'Riz', star), food(41, 'Banane', star)];
  const mine = [{ ref: 'recipe:1', title: 'Chili' }, { ref: 'recipe:2', title: 'Soupe' }];
  const rows = recentsOf(noted('food 1', 'food 41', 'entry 9 mealdb:53006*', 'food 2', 'entry 8 recipe:2*'), index, new Set(['recipe:1', 'recipe:2', 'mealdb:53006']), mine);
  assert.deepEqual(says(rows), ['food 41', 'entry 9', 'entry 8', 'recipe:1', 'food 40', 'food 1', 'food 2']);
});

test('R6 A14 favoris et mes aliments : le dernier noté d’abord, puis par nom, sans limite', () => {
  const index = [...foods, food(50, 'Abricot', { ...star, source: 'ciqual' }), food(40, 'Zeste', star)];
  assert.deepEqual(ids(listOf('favorites', index, [40, 7])), [40, 50]);
  const mine = ids(listOf('own', index, [40, 7]));
  assert.equal(mine.length, 31);
  assert.deepEqual(mine.slice(0, 2), [40, 7]);
});

test('A11 le nom court s’arrête à la première virgule, pas à celle d’un nombre', () => {
  assert.deepEqual(shortName('Riz blanc, cuit, sans sel ajouté'), ['Riz blanc', 'cuit, sans sel ajouté']);
  assert.deepEqual(shortName('Lait 1,5 % de MG, UHT'), ['Lait 1,5 % de MG', 'UHT']);
  assert.deepEqual(shortName('Granola'), ['Granola', '']);
  assert.deepEqual(shortName('Pain blanc (par ex. : baguette, boule…)'), ['Pain blanc (par ex. : baguette, boule…)', ''], 'ni à celle d’une parenthèse');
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
