import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Ingredient } from '../core/dish.ts';
import type { Family } from '../core/family.ts';
import { round } from '../core/numbers.ts';
import { NUTRIENTS } from '../core/types.ts';
import { cpuMs } from '../../scripts/cpu.ts';
import { readFoods } from '../../scripts/recettes/ciqual.ts';
import { buildRecipe, type Foods, ingredientOf, readMeals } from './library.ts';
import { readIngredients, readRecipes, type RecipeTables } from './tables.ts';

const data = (name: string) => readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8');
const tables: RecipeTables = {
  ingredients: readIngredients(data('ingredients.csv')),
  recipes: readRecipes(data('recettes.csv')),
  seasons: {}, fodmap: [], swaps: [],
};
const foods = readFoods();

/** Une réponse du site : vingt ingrédients, vides compris. Ni texte ni photo de TheMealDB ici. */
const answer = (id: string, lines: readonly (readonly [string, string])[], more: object = {}) => ({
  meals: [{
    idMeal: id, strMeal: 'Dish', strCategory: 'Beef', strArea: 'Greek', strInstructions: ' Cook.\r\nServe. ', strTags: null,
    strMealThumb: 'https://example.org/plat.jpg', strSource: 'https://example.org/recette',
    ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [
      [`strIngredient${i + 1}`, lines[i]?.[0] ?? (i % 2 ? '' : null)],
      [`strMeasure${i + 1}`, lines[i]?.[1] ?? ' '],
    ]).flat()),
    ...more,
  }],
});
const MOUSSAKA = [
  ['Beef', '500g'], ['Aubergine', '1 large'], ['Greek Yogurt', '150g'], ['Egg', '1 beaten'],
  ['Parmesan', '3 tbs'], ['Tomato', '400g'], ['Tomato Puree', '4 tbs'], ['Potatoes', '350g'],
] as const;
const mealOf = (...given: Parameters<typeof answer>) => readMeals(answer(...given))[0]!;
const buildAll = (lines: readonly (readonly [string, string])[], from = tables, using: Foods = foods) =>
  buildRecipe(mealOf('53006', lines), from, using);
const built = (...given: Parameters<typeof buildAll>) => {
  const { recipe, refusals } = buildAll(...given);
  assert.ok(recipe, JSON.stringify(refusals));
  return recipe;
};

test('R9 une réponse de TheMealDB se lit : ingrédients en minuscules, cases vides sautées, adresses sûres', () => {
  const [meal] = readMeals(answer('53006', [[' Beef ', ' 500g '], ['Egg', null as never]]));
  assert.deepEqual(meal, {
    id: '53006', title: 'Dish', category: 'Beef', area: 'Greek', steps: 'Cook.\r\nServe.',
    photo: 'https://example.org/plat.jpg', source: 'https://example.org/recette',
    ingredients: [{ key: 'beef', measure: '500g' }, { key: 'egg', measure: '' }],
  });
  // Une lettre sans recette ; un lien qui n'en est pas un ne s'ouvre pas.
  assert.deepEqual(readMeals({ meals: null }), []);
  const odd = mealOf('1', [], { strSource: 'javascript:alert(1)', strMealThumb: '' });
  assert.deepEqual([odd.source, odd.photo], [null, null]);
});

test('R9 une recette illisible se saute sans perdre les autres ; autre chose qu’une réponse se refuse', () => {
  const [good] = answer('53006', MOUSSAKA).meals;
  assert.equal(readMeals({ meals: [{ ...good, idMeal: null }, good, 'x', { ...good, strMeal: '' }] }).length, 1);
  assert.throws(() => readMeals({ error: 'busy' }));
  assert.throws(() => readMeals('<html>'));
});

test('R10 la moussaka 53006 : une part de 429 g et 463 kcal, dont 112 g de bœuf et 63 g d’aubergine', () => {
  const recipe = built(MOUSSAKA);
  assert.deepEqual(
    [recipe.ref, recipe.title, recipe.portions, recipe.minutes, recipe.kind, recipe.photo, recipe.source],
    ['mealdb:53006', 'Moussaka', 4, 30, 'plat', 'https://example.org/plat.jpg', 'https://example.org/recette'],
  );
  const { kcal, protein, carbs, fat } = recipe.totals;
  assert.deepEqual([recipe.grams, kcal, protein, carbs, fat].map(round), [429, 463, 34, 24, 24]);
  const grams = Object.fromEntries(recipe.lines.map(({ name, grams }) => [name, round(grams!)]));
  assert.deepEqual([grams.Bœuf, grams.Aubergine], [112, 63]);
  assert.deepEqual(recipe.lines.map(({ raw }) => round(raw! * 4)), [500, 300, 150, 50, 15, 400, 66, 350]);
});

test('R10 les calories d’une part sont celles des ingrédients crus, le poids celui de l’assiette', () => {
  const recipe = built(MOUSSAKA);
  const raw = recipe.lines.reduce((sum, { raw, ingredient }) => sum + (raw! * foods.get(ingredient!.raw)!.kcal!) / 100, 0);
  assert.ok(Math.abs(raw - recipe.totals.kcal) < 1e-9);
  assert.equal(recipe.grams, recipe.lines.reduce((sum, { grams }) => sum + grams!, 0));
});

const plain = (key: string, some: Partial<Ingredient> = {}): Ingredient => ({
  key, name: key, base: key, raw: key, served: key, ml: 1, piece: 100, measures: {}, cupboard: false, season: null, fodmap: null, ...some,
});
const food = (kcal: number | null, some = {}) => ({ name: 'x', family: null, kcal, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1, ...some });
const small = (...ingredients: Ingredient[]): RecipeTables => ({ ...tables, ingredients });

test('R10 un ingrédient cité deux fois fait une seule ligne', () => {
  const [line, ...others] = built([['Egg', '1'], ['Egg', '1 beaten']]).lines;
  assert.deepEqual([others.length, line!.raw], [0, 25]);
});

test('R10 sans calories avant ni après, le poids ne change pas ; l’eau et le sel n’en ont pas', () => {
  const using = new Map([['eau', food(0)], ['tasse', food(0)]]);
  const recipe = built([['water', '400ml']], small(plain('water', { raw: 'eau', served: 'tasse' })), using);
  assert.deepEqual([recipe.grams, recipe.totals.kcal], [100, 0]);
});

test('R10 une valeur que la fiche ne donne pas reste inconnue, et le total le sait (J19)', () => {
  const using = new Map([['a', food(100, { fiber: null })], ['b', food(100)]]);
  const recipe = built([['a', '400g'], ['b', '400g']], small(plain('a'), plain('b')), using);
  assert.equal(recipe.lines[0]!.amounts.fiber, null);
  assert.deepEqual([recipe.totals.fiber, recipe.totals.fiber_unknown, recipe.totals.salt_unknown], [1, 1, 0]);
});

test('R9 une recette refusée dit toutes ses raisons', () => {
  assert.deepEqual(buildRecipe(mealOf('1', MOUSSAKA), tables, foods), { recipe: null, refusals: [{ reason: 'unlisted' }] });
  const using = new Map([['b', food(null)], ['c', food(100)], ['d', food(0)]]);
  const table = small(plain('beef', { ml: null }), plain('b'), plain('c', { served: 'z' }), plain('c2', { raw: 'c', served: 'd' }));
  assert.deepEqual(buildAll([['Unicorn', '1'], ['Beef', '2 cups'], ['b', '1'], ['c', '1'], ['c2', '1']], table, using).refusals, [
    { reason: 'ingredient', key: 'unicorn' },
    { reason: 'measure', key: 'beef', measure: '2 cups', missing: 'ml' },
    { reason: 'values', key: 'b', code: 'b' },
    { reason: 'values', key: 'c', code: 'z' },
    { reason: 'values', key: 'c2', code: 'd' },
  ]);
  assert.equal(buildAll([]).recipe, null);
});

test('R23 un aliment d’ailleurs prend la ligne de son code, cru ou servi, sinon celle dont la base est son nom', () => {
  const keyOf = (code: string | null, name: string) => ingredientOf(tables, { code, name })?.key ?? null;
  assert.equal(keyOf('20053', 'Aubergine, crue'), 'aubergine');
  assert.equal(keyOf('20002', 'Aubergine, cuite'), 'aubergine');
  assert.equal(keyOf(null, 'Aubergines'), 'aubergine');
  assert.equal(keyOf('99999', 'Pommes de terre'), 'potatoes');
  assert.equal(keyOf(null, 'ŒUFS'), 'egg');
  // « Tomate, concentré » porte aussi le mot « tomate » : la base la plus précise l'emporte.
  assert.equal(keyOf(null, 'Tomate, concentré, en tube'), 'tomato puree');
  assert.equal(keyOf(null, 'Yaourt aux fruits'), null);
  assert.equal(keyOf(null, 'Zorglub'), null);
  // Plusieurs lignes ont cette base : la plus simple, pas la première venue.
  assert.deepEqual(['Tomates', 'Poivron', 'Bœuf'].map((name) => keyOf(null, name)), ['tomato', 'red pepper', 'beef']);
});

test('R23 un nom plus précis, un morceau ou un autre mot mène à la base des recettes', () => {
  const baseOf = (name: string) => ingredientOf(tables, { code: null, name })?.base ?? null;
  const expected: Record<string, string> = {
    ...{ 'Oignon jaune, cru': 'oignon', 'yaourt grec': 'yaourt', 'Yaourt à la grecque': 'yaourt', 'crème fraîche épaisse': 'crème', 'lait demi-écrémé': 'lait' },
    ...{ 'pommes de terre nouvelles': 'pomme de terre', 'carottes râpées': 'carotte', 'lentilles corail': 'lentille', 'beurre demi-sel': 'beurre' },
    ...{ 'pavé de saumon': 'saumon', 'filets de cabillaud': 'cabillaud', "pousses d'épinards": 'épinard', 'cuisses de poulet fermier': 'poulet' },
    ...{ 'Salade verte, crue, sans assaisonnement': 'laitue', mâche: 'laitue', 'steak haché': 'bœuf', 'viande hachée': 'bœuf', entrecôte: 'bœuf', chipolatas: 'saucisse' },
    ...{ 'pain de mie': 'pain', céleri: 'céleri branche', butternut: 'courge butternut', potimarron: 'potiron', gambas: 'crevette' },
  };
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((name) => [name, baseOf(name)])), expected);
});

test('R23 un mot qui change l’aliment ne mène nulle part : jamais un voisin', () => {
  const baseOf = (name: string) => ingredientOf(tables, { code: null, name })?.base ?? null;
  for (const name of ['crème dessert', 'pain au lait', 'jus de pomme', 'lait fermenté', 'lait sans lactose', 'yaourt aux fruits', 'poisson pané', 'beurre de cacao', 'boudin blanc', 'camembert'])
    assert.equal(baseOf(name), null, name);
  assert.deepEqual(['fromage blanc', 'chou rouge', 'haricots verts', 'lait de coco', 'noix de cajou', 'feuilles de brick'].map(baseOf), ['fromage blanc', 'chou rouge', 'haricot vert', 'lait de coco', 'noix de cajou', 'feuille de brick']);
});

test('R16 R23 un aliment composé n’est aucun de ses ingrédients, sous le nom d’un emballage ou sous le mien', () => {
  const baseOf = (name: string) => ingredientOf(tables, { code: null, name })?.base ?? null;
  const composed = [
    ...['Salade grecque', 'Salade à la grecque', 'Salade composée', 'Salade maison', 'Salade complète', 'Salade de riz', 'Pizza au jambon', 'Beurre blanc', 'Beurre à l’ail'],
    ...['Poulet à l’ancienne', 'Poulet maison', 'Aubergines à la grecque', 'Poulet mariné', 'Thon à la catalane', 'Tomates balsamiques', 'Blanc noisettes entières', 'Nature aux amandes'],
    // Ailleurs que chez Ciqual, ce qui suit la virgule compte autant.
    ...['Quinoa, poulet, avocat', 'Cabillaud, purée aux lentilles corail', 'Riz, haricots rouges et maïs', 'Poulet, sauce curry', 'Saumon (sauce à l’oseille)', 'Riz ou pâtes'],
  ];
  assert.deepEqual(composed.filter(baseOf), []);
  // Une précision, elle, n’y change rien.
  const plain = { 'Salade verte bio': 'laitue', 'Riz basmati, 1 kg': 'riz', 'Olives noires à la grecque': 'olive', 'Moutarde à l’ancienne': 'moutarde', 'Tomates cerises': 'tomate', 'Dés de jambon': 'jambon', 'Huile de colza': 'huile' };
  assert.deepEqual(Object.fromEntries(Object.keys(plain).map((name) => [name, baseOf(name)])), plain);
  // Un plat ne se reconnaît pas à son nom, sauf un bouillon.
  const dish = (name: string) => ingredientOf(tables, { code: null, name, family: 'dish' })?.base ?? null;
  assert.deepEqual(['Riz basmati', 'Émincés de poulet', 'Bouillon'].map(dish), [null, null, 'bouillon']);
});

test('R16 R23 une viande préparée n’est pas sa viande : le bouillon d’un blanc de poulet en tranches a souvent de l’oignon', () => {
  const baseOf = (name: string, family: Family | null = null) => ingredientOf(tables, { code: null, name, family })?.base ?? null;
  // Sa famille le dit, ou son nom d'emballage.
  assert.deepEqual(['Blanc de poulet', 'Rôti de porc', 'Blanc de dinde fumé'].map((name) => baseOf(name, 'cold_cuts')), [null, null, null]);
  assert.deepEqual(['Blanc de poulet doré au four', 'Blanc de dinde -25% de sel', 'Blanc de poulet 4 tranches', 'Blanc de poulet, doré au four (4 tranches)'].map((name) => baseOf(name)), [null, null, null, null]);
  // Une vraie charcuterie garde sa ligne, à vérifier sur l'emballage ; une viande nature, la sienne.
  assert.deepEqual([baseOf('Jambon cuit', 'cold_cuts'), baseOf('Lardons fumés', 'cold_cuts'), baseOf('Blanc de poulet', 'poultry'), baseOf('Steak haché 5%', 'red_meat')], ['jambon', 'lardon', 'poulet', 'bœuf']);
  assert.deepEqual([baseOf('Beurre demi-sel'), baseOf('Beurre 1/2 sel'), baseOf('Graines de lin doré')], ['beurre', 'beurre', 'graine de lin']);
});

test('R23 un nom de Ciqual, « aliment, précisions » : son autre nom et son ordre comptent, un pâté n’est pas des pâtes', () => {
  const baseOf = (name: string) => ingredientOf(tables, { code: '99999', name })?.base ?? null;
  const expected: Record<string, string | null> = {
    ...{ 'Boeuf, gîte à la noix cru': 'bœuf', 'Thon germon ou thon blanc, à l’huile d’olive, appertisé, égoutté': 'thon', 'Pois mange-tout ou pois gourmands, cuits': 'pois gourmand' },
    ...{ 'Tomate, double concentré, appertisé': 'concentré de tomate', 'Tomate, séchée, à l’huile': 'tomate séchée', 'Olive noire, à l’huile (à la grecque)': 'olive' },
    ...{ 'Pain (aliment moyen)': 'pain', 'Beurre à 60-62% MG, à teneur réduite en matière grasse, doux': 'beurre', 'Pâté ou terrine de campagne': null },
    ...{ 'Thon, à la catalane ou à l’escabèche (sauce tomate), appertisé': null, 'Maquereau, filet au vin blanc, appertisé, égoutté': null, 'Citronnade, boisson plate au citron, sucrée': null },
    ...{ 'Couscous à la viande ou au poulet, allégé en matière grasse, préemballé': null, 'Mousse au chocolat ou café, sur ganache, rayon frais': null },
  };
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((name) => [name, baseOf(name)])), expected);
});

test('R23 deux lignes au même code : celle dont la base nomme l’aliment', () => {
  const table = small(plain('ackee', { base: 'aki', raw: '13', served: '13' }), plain('avocado', { base: 'avocat', raw: '13', served: '13' }));
  assert.equal(ingredientOf(table, { code: '13', name: 'Avocat, pulpe, cru' })!.key, 'avocado');
  assert.equal(ingredientOf(table, { code: '13', name: 'Autre nom' })!.key, 'ackee');
});

test('D16 huit cents recettes de dix ingrédients, la taille de la vraie, se calculent en moins de 300 ms', () => {
  const codes = [...foods].filter(([, { kcal }]) => kcal).map(([code]) => code).slice(0, 946);
  const many: RecipeTables = {
    ...tables,
    ingredients: codes.map((code) => plain(`food ${code}`, { raw: code, served: code })),
    recipes: Array.from({ length: 800 }, (_, i) => ({ id: String(i), title: `Plat ${i}`, portions: 4, minutes: 30, kind: 'plat' })),
  };
  const texts = ['1 1/2 cups', '400g tin', '3 cloves chopped', '2-3 tbsp', 'To taste'];
  const letters = Array.from({ length: 800 }, (_, i) =>
    answer(String(i), Array.from({ length: 10 }, (_, j) => [`Food ${codes[(i * 10 + j) % codes.length]}`, texts[j % 5]!] as const)));
  const build = () => letters.flatMap((letter) => readMeals(letter)).flatMap((meal) => buildRecipe(meal, many, foods).recipe ?? []);
  const recipes = build();
  const spent = cpuMs(build, 3);
  assert.equal(recipes.length, 800);
  assert.ok(recipes.every(({ totals }) => NUTRIENTS.every((nutrient) => totals[nutrient] >= 0)));
  assert.ok(spent < 300, `${Math.round(spent)} ms`);
});
