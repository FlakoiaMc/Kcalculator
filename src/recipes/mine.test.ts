import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readFoods } from '../../scripts/recettes/ciqual.ts';
import type { Ingredient } from '../core/dish.ts';
import { checkFodmap } from '../core/fodmap.ts';
import type { MyRecipe } from '../db/dishes.ts';
import { dishOf } from './mine.ts';
import type { RecipeTables } from './tables.ts';

const RICE: Ingredient = { key: 'rice', name: 'Riz', base: 'riz', raw: '9100', served: '9104', ml: null, piece: null, measures: {}, cupboard: true, season: null, fodmap: 'riz' };
const TABLES: RecipeTables = { ingredients: [RICE], recipes: [], seasons: {}, fodmap: [], swaps: [] };
const line = (name: string, quantity: number, more: Partial<MyRecipe['lines'][number]> = {}): MyRecipe['lines'][number] => ({
  ...{ name, quantity, unit_label: 'g', unit_amount: 1, basis: 'g', code: null, image_url: null, family: null },
  ...{ kcal: 100, protein: 10, carbs: 0, fat: 0, fiber: null, sugars: null, salt: null },
  ...more,
});
const BOWL: MyRecipe = {
  ...{ id: 12, name: 'Bol', yield_portions: 2, cooked_weight: null, minutes: 20, photo_file: null, is_favorite: 0, source: null, source_ref: null },
  lines: [line('Riz blanc, cuit', 300, { code: '9104' }), line('Sauce maison', 40)],
};

test('R12 R23 une de mes recettes se lit pour une part ; la table reconnaît ses aliments par leur code Ciqual', () => {
  const dish = dishOf(BOWL, TABLES);
  assert.deepEqual([dish.title, dish.minutes, dish.kind, dish.grams, dish.totals.kcal], ['Bol', 20, null, 170, 170]);
  assert.deepEqual(dish.lines.map((l) => [l.name, l.ingredient?.base ?? null, l.grams]), [['Riz blanc, cuit', 'riz', 150], ['Sauce maison', null, 20]]);
});

test('R3 pesée cuite, sa part garde ce poids ; à la pièce, sans poids, il est inconnu', () => {
  assert.equal(dishOf({ ...BOWL, cooked_weight: 500 }, TABLES).grams, 250);
  assert.equal(dishOf({ ...BOWL, lines: [line('Barre', 2, { basis: 'piece' })] }, TABLES).grams, null);
});

test('R23 sans table, aucun aliment n’est reconnu, et la recette se lit quand même', () => {
  const dish = dishOf(BOWL, null);
  assert.ok(dish.lines.every(({ ingredient }) => ingredient === null));
  assert.equal(dish.totals.kcal, 170);
});

test('R16 R23 sur les 3 484 fiches de Ciqual, une de mes recettes faite d’un plat préparé ou d’un aliment en sauce n’est jamais « Low FODMAP »', () => {
  const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
  const foods = [...readFoods().values()];
  assert.equal(foods.length, 3484);
  const passes = (name: string, more: Partial<MyRecipe['lines'][number]>) => checkFodmap(dishOf({ ...BOWL, lines: [line(name, 100, more)] }, tables), tables.fodmap).ok;
  // Telle que Ciqual la donne ; puis scannée ou créée à la main, sous le même nom, sans code ni famille.
  const admitted = (some: typeof foods) => some.filter(({ name, code, family }) => passes(name, { code, family }) || passes(name, {})).map(({ name }) => name);

  const dishes = foods.filter(({ food_group, family }) => family === 'dish' || (food_group === '01' && family !== 'fish'));
  assert.ok(dishes.length > 400);
  assert.deepEqual(admitted(dishes), []);
  const cooked = /sauce(?! soja)|cuisin[ée]|farci|fourr[ée]|pan[ée]e?s?\b|beignet|marin[ée]|aromatis|goût|vin blanc|citronnade|barre|mousse/i;
  assert.deepEqual(admitted(foods).filter((name) => cooked.test(name)), ['Vin blanc sec', 'Vin cuisiné (alcool évaporé)', 'Sauce nuoc mâm ou sauce au poisson, préemballée']);
  // Ce qui est simple passe encore.
  const simple = ['Riz blanc, cuit, sans sel ajouté', 'Boeuf, entrecôte crue', 'Saumon fumé', 'Oeuf cru', 'Salade verte, crue, sans assaisonnement', 'Poulet, filet sans peau cru'];
  assert.equal(admitted(foods.filter(({ name }) => simple.includes(name))).length, simple.length);
});
