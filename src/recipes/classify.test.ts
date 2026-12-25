import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { letterAnswer, LIBRARY_SIZE } from '../../e2e/bibliotheque.ts';
import type { SwapFood } from '../core/fodmap.ts';
import { classify, indexOf, type ClassifyContext } from './classify.ts';
import { buildRecipe, readMeals, type Recipe } from './library.ts';
import type { RecipeTables } from './tables.ts';

/** Les vraies tables et les vraies fiches Ciqual, sur la bibliothèque inventée des essais. */
const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
const foods = new Map(db.prepare('SELECT * FROM food').all().map((food) => [food.code as string, food as unknown as SwapFood]));
db.close();
const context: ClassifyContext = { tables, foods, month: 12, choices: {} };

const meals = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => readMeals(letterAnswer(letter)));
const recipes = new Map(meals.flatMap((meal) => {
  const { recipe } = buildRecipe(meal, tables, foods);
  return recipe ? [[meal.id, recipe] as [string, Recipe]] : [];
}));
const of = (id: string, more: Partial<ClassifyContext> = {}) => {
  const recipe = recipes.get(id)!;
  return classify(recipe.ref, recipe, { ...context, ...more });
};

test('R9 la bibliothèque des essais se lit en entier, avec les vraies tables', () => {
  assert.equal(meals.length, LIBRARY_SIZE);
  assert.deepEqual(meals.filter(({ id }) => !recipes.has(id)).map(({ id }) => id), []);
});

test('R15 R16 chaque recette porte ses catégories, dans l’ordre du tableau', () => {
  assert.deepEqual(of('52915').categories, ['vegetarian', 'low_fodmap', 'quick']); // omelette aux fines herbes
  assert.ok(of('52959').categories.includes('fish') && of('52959').categories.includes('mediterranean')); // saumon, fenouil, tomates
  assert.deepEqual(of('52893').categories, ['vegetarian', 'in_season', 'dessert']); // crumble aux pommes, en décembre
  assert.ok(!of('52893', { month: 7 }).categories.includes('in_season'));
  assert.ok(of('52815').categories.includes('fiber')); // lentilles
});

test('R17 une recette refusée dit sa version low FODMAP et sa carte ; adaptée, elle ne porte jamais « Low FODMAP »', () => {
  const plain = of('52915');
  assert.deepEqual([plain.check!.ok, plain.adapted], [true, null]);
  const salad = of('53011'); // quinoa et poulet, une gousse d'ail
  assert.equal(salad.check!.ok, false);
  assert.deepEqual(salad.adapted!.version.changes.map(({ from, to }) => [from, to]), [['Ail', null]]);
  assert.ok(!salad.adapted!.categories.includes('low_fodmap'));
  assert.deepEqual(salad.adapted!.card.changes.length, 1);
  assert.equal(of('52815').adapted, null); // les lentilles, elles, ne se remplacent pas
});

test('R16 « Modifier » : ce que l’utilisateur écarte refuse la recette', () => {
  assert.equal(of('52915', { choices: { œuf: false } }).check!.ok, false);
});

test('R19 les cartes à chercher : chaque recette, puis sa version adaptée', () => {
  const all = [...recipes.values()].map((recipe) => classify(recipe.ref, recipe, context));
  const { cards, index } = indexOf(all);
  assert.equal(cards.length, all.length + all.filter(({ adapted }) => adapted).length);
  assert.equal(index[0]!.length, cards.length);
});
