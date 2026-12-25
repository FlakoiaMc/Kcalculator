import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ingredient, Kind } from '../../src/core/dish.ts';
import { readMeals, type Foods, type Recipe } from '../../src/recipes/library.ts';
import type { RecipeTables } from '../../src/recipes/tables.ts';
import { checkIngredients, checkRecipes, lotOf, outOfBounds, unknownIngredients, usesOf } from './controle.ts';

const meal = (id: string, ...lines: [string, string][]) => ({
  idMeal: id, strMeal: `Dish ${id}`, strInstructions: '',
  ...Object.fromEntries(lines.flatMap(([name, measure], i) => [[`strIngredient${i + 1}`, name], [`strMeasure${i + 1}`, measure]])),
});
const meals = readMeals({ meals: [meal('1', ['Beef', '500g'], ['Onion', '1 bunch']), meal('2', ['Beef', '2 cups'], ['Beef', '500g']), meal('3', ['Salt', 'Pinch'])] });
const line = (key: string, some: Partial<Ingredient> = {}): Ingredient => ({
  key, name: key, base: key, raw: key, served: key, ml: null, piece: null, measures: {}, cupboard: false, season: null, fodmap: null, ...some,
});
const fiche = (kcal: number | null, protein: number | null = 1) => ({ name: 'Fiche', family: null, kcal, protein, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 });
const foods: Foods = new Map([['beef', fiche(200)], ['cuit', fiche(20)], ['salt', fiche(0)], ['vide', fiche(null)], ['onion', fiche(40, null)]]);
const tables = (ingredients: Ingredient[], ...recipes: RecipeTables['recipes']): RecipeTables =>
  ({ ingredients, recipes, seasons: { Oignon: [1] }, fodmap: [{ name: 'oignon', status: 'non', cap: null }], swaps: [] });

/** Les milliers s'écrivent avec une espace fine. */
const spaced = (text: string | null) => text?.replaceAll('\u202f', ' ') ?? null;

test('R9 un lot : cent noms, dans l’ordre alphabétique', () => {
  const names = Array.from({ length: 250 }, (_, i) => `n${String(999 - i)}`);
  assert.deepEqual([lotOf(names, 1).length, lotOf(names, 1)[0], lotOf(names, 3).length, lotOf(names, 3).at(-1)], [100, 'n750', 50, 'n999']);
  assert.throws(() => lotOf(names, 4), /lot 4 : il y en a 3/);
  assert.throws(() => lotOf(names, NaN));
});

test('R9 ce que la bibliothèque demande d’un ingrédient : ses recettes et ses quantités', () => {
  const beef = usesOf(meals).get('beef')!;
  assert.deepEqual([beef.recipes, [...beef.measures]], [2, [['500g', 2], ['2 cups', 1]]]);
});

test('R9 un ingrédient absent, du plus fréquent au plus rare', () => {
  assert.deepEqual(checkIngredients(usesOf(meals), tables([]), foods), [
    { times: 2, text: 'beef : absent de ingredients.csv' },
    { times: 1, text: 'onion : absent de ingredients.csv' },
    { times: 1, text: 'salt : absent de ingredients.csv' },
  ]);
});

test('R9 une ligne se contrôle : quantités, codes, calories, saison, low FODMAP, nom inconnu du site', () => {
  const faults = (...lines: Ingredient[]) =>
    [...checkIngredients(usesOf(meals), tables(lines), foods), ...unknownIngredients(usesOf(meals), tables(lines))].map(({ text }) => text).filter((text) => !text.endsWith('absent de ingredients.csv'));
  assert.deepEqual(faults(line('beef'), line('salt')), ['beef : « 2 cups » ne se lit pas, il manque ml']);
  assert.deepEqual(faults(line('onion', { season: 'Oignon', fodmap: 'oignon', measures: { bunch: 100 } })), []);
  assert.deepEqual(faults(line('onion', { season: 'Ognon', fodmap: 'ognon', measures: { bunch: 100 } })), [
    'onion : fodmap « ognon » absent de fodmap.csv', 'onion : saison « Ognon » absente de saisons.json',
  ]);
  const beef = (raw: string, served: string) => faults(line('beef', { ml: 1, raw, served }));
  assert.deepEqual(beef('99', 'beef'), ['beef : cru 99 n’est pas dans Ciqual']);
  assert.deepEqual(beef('beef', 'vide'), ['beef : servi vide « Fiche » n’a pas de calories']);
  assert.match(beef('beef', 'cuit')[0]!, /^beef : 1 g cru ferait 10 g servis/);
  assert.match(beef('salt', 'beef')[0]!, /^beef : 1 g cru ferait 0 g servi/);
  assert.deepEqual(faults(line('beeff')), ['beeff : aucun ingrédient de TheMealDB ne porte ce nom']);
});

test('R9 une part tient entre 80 et 1 300 kcal, et entre 0,3 et 6 kcal par gramme', () => {
  const part = (kcal: number, grams: number, kind: Kind = 'plat') => spaced(outOfBounds({ kind, grams, totals: { kcal } } as Recipe));
  assert.deepEqual([part(80, 100), part(1300, 400), part(90, 300), part(600, 100)], [null, null, null, null]);
  assert.match(part(79, 100)!, /79 kcal/);
  assert.match(part(1301, 500)!, /1 301 kcal/);
  assert.match(part(100, 400)!, /0,25 kcal par gramme/);
  assert.match(part(700, 100)!, /7 kcal par gramme/);
  // Une cuillère de sauce et un verre d'eau citronnée n'ont pas à nourrir : seul le plafond leur reste.
  assert.deepEqual([part(20, 15, 'sauce'), part(140, 20, 'sauce'), part(10, 300, 'boisson')], [null, null, null]);
  assert.match(part(1400, 300, 'boisson')!, /1 400 kcal/);
});

test('R9 une recette absente se compte à part ; une part hors bornes et un ingrédient manquant se disent', () => {
  const rows = [
    { id: '1', title: 'Un', portions: 1, minutes: 30, kind: 'plat' }, { id: '2', title: 'Deux', portions: 1, minutes: 30, kind: 'plat' },
    { id: '9', title: 'Neuf', portions: 1, minutes: 30, kind: 'plat' },
  ] as const;
  const { shown, absent, waiting, faults } = checkRecipes(meals, tables([line('beef', { ml: 1 })], ...rows), foods);
  assert.deepEqual([shown.map(({ ref }) => ref), absent.map(({ id }) => id)], [['mealdb:2'], ['3']]);
  assert.deepEqual(waiting, [{ times: 1, text: 'onion : 1 recette attend cet ingrédient' }]);
  assert.deepEqual(faults.map(({ text }) => spaced(text)), [
    '2 Deux : une part de 1 960 kcal, au plus 1 300', '9 Neuf : aucune recette de TheMealDB ne porte ce numéro',
  ]);
});

test('R16 R17 les étapes demandent un ail, un oignon, une échalote ou un poireau que la liste oublie : une recette admise se refuse', () => {
  const rules: RecipeTables['fodmap'] = [{ name: 'bœuf', status: 'oui', cap: null }, { name: 'lait', status: 'non', cap: null }, { name: 'ail', status: 'non', cap: null }];
  const lines = [
    line('beef', { fodmap: 'bœuf', ml: 1 }), line('milk', { raw: 'beef', served: 'beef', fodmap: 'lait' }),
    ...['garlic', 'onion', 'spring onions', 'challots', 'leek'].map((key) => line(key, { raw: 'onion', served: 'onion', fodmap: 'ail' })),
  ];
  const own: RecipeTables = {
    ...{ ingredients: lines, seasons: {}, fodmap: rules, recipes: [{ id: '1', title: 'Un', portions: 1, minutes: 30, kind: 'plat' }] },
    swaps: [{ from: ['ail'], by: null, code: null, grams: null, condition: null }, { from: ['lait'], by: 'lait sans lactose', code: null, grams: null, condition: null }],
  };
  /** Les étapes sont inventées : aucun texte de TheMealDB n'entre ici. */
  const said = (steps: string, listed: string[] = [], tables = own) => {
    const one = { ...meal('1', ['Beef', '100g'], ...listed.map((name): [string, string] => [name, '10g'])), strInstructions: steps };
    return checkRecipes(readMeals({ meals: [one] }), tables, foods).faults.map(({ text }) => text);
  };
  const missing = (...names: string[]) => [`1 Un : les étapes demandent ${names.join(', ')}, que la liste d’ingrédients oublie`];

  assert.deepEqual(said('Brown the beef.'), []);
  assert.deepEqual(said('Chop an ONION.'), missing('oignon'));
  assert.deepEqual(said('Two garlic cloves, then shallots and a leek.'), missing('ail', 'échalote', 'poireau'));
  assert.deepEqual([said('Top with scallions.'), said('Top with a spring onion.')], [missing('oignon nouveau'), missing('oignon nouveau')]);
  // Adaptée, elle ne vaut pas mieux : l'échange du lait ne retire pas l'oignon des étapes.
  assert.deepEqual(said('Add milk and onions.', ['Milk']), missing('oignon'));
  // Nommé, il se voit et se retire, sous tous ses noms ; un mot qui le contient n'en est pas un.
  for (const [steps, name] of [['Crush the garlic.', 'Garlic'], ['Dice the onions.', 'Onion'], ['Slice the scallions.', 'Spring Onions'], ['Sweat the shallots.', 'Challots'], ['Wash the leeks.', 'Leek']] as const)
    assert.deepEqual(said(steps, [name]), [], name);
  assert.deepEqual(said('Stir until sleek.'), []);
  // Refusée de toute façon, elle ne dit nulle part « Low FODMAP ».
  assert.deepEqual(said('Chop an onion.', ['Milk'], { ...own, swaps: [] }), []);
});
