import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoriesOf, CATEGORY_LABELS } from './categories.ts';
import { CATEGORIES, type Category, type Dish, type DishLine } from './dish.ts';
import type { Family } from './family.ts';

/** Ciqual, pour 100 g servis : famille, calories, protéines, fibres. */
const FOODS: Record<string, readonly [family: Family, kcal: number, protein: number, fiber: number]> = {
  ...{ cabillaud: ['fish', 100, 23.3, 0], crevettes: ['fish', 91.3, 20.5, 0], moules: ['fish', 108, 17.2, 0], saumon: ['fish', 205, 23.2, 0] },
  ...{ poulet: ['poultry', 141, 30.1, 0], 'bœuf haché': ['red_meat', 239, 23.6, 0], lardons: ['cold_cuts', 324, 23.8, 0], œuf: ['egg', 134, 13.5, 0] },
  ...{ riz: ['refined_grain', 155, 3.15, 1.4], pâtes: ['refined_grain', 167, 6.1, 2.2], quinoa: ['whole_grain', 149, 4.66, 3.8] },
  ...{ lentilles: ['legume', 125, 10.1, 8.45], 'pois chiches': ['legume', 148, 8.31, 8.2], 'haricots rouges': ['legume', 116, 9.63, 11.6] },
  ...{ brocoli: ['vegetable', 21.8, 2.19, 3], courgette: ['vegetable', 15.5, 0.93, 1.5], épinards: ['vegetable', 19.6, 3.2, 2.7] },
  ...{ concombre: ['vegetable', 16.8, 0.65, 0.5], oignon: ['vegetable', 34.6, 1.3, 1.4], 'pomme de terre': ['potato', 81, 1.8, 1.8], fraises: ['fruit', 35.1, 0.63, 3.8] },
  ...{ feta: ['cheese', 284, 15.1, 0.2], mascarpone: ['dairy', 369, 6, 0], sucre: ['sweet', 399, 0, 0] },
  ...{ "huile d'olive": ['olive_oil', 899, 0, 0], beurre: ['other_fat', 753, 0.64, 0], crème: ['other_fat', 304, 2.2, 0] },
};
const SEASONS = { Épinard: [1, 2, 3, 4, 5, 9, 10, 11, 12], Courgette: [5, 6, 7, 8, 9, 10], Fraise: [5, 6, 7], Champignon: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
const SEASON_OF: Record<string, string> = { épinards: 'Épinard', courgette: 'Courgette', fraises: 'Fraise' };

type Change = Partial<Omit<DishLine, 'amounts'> & { season: string | null; key: string; base: string }> & { amounts?: Partial<DishLine['amounts']> };

function line(name: string, grams: number | null, { season = SEASON_OF[name] ?? null, key = 'x', base = name, amounts, ...change }: Change = {}): DishLine {
  const [family, kcal, protein, fiber] = FOODS[name] ?? ['other', 0, 0, 0];
  const of = (per100: number) => (per100 * (grams ?? 0)) / 100;
  return {
    ...{ name, raw: grams, grams, family },
    ingredient: { key, name, base, raw: '1', served: '1', ml: null, piece: null, measures: {}, cupboard: false, season, fodmap: null },
    amounts: { kcal: of(kcal), protein: of(protein), fiber: of(fiber), carbs: 0, fat: 0, sugars: 0, salt: 0, ...amounts },
    ...change,
  };
}
type Plate = readonly (DishLine | readonly [name: string, grams: number])[];
const dish = (plate: Plate, change: Partial<Dish> = {}): Dish => ({
  ...{ title: 'Essai', minutes: 40, kind: 'plat' },
  lines: plate.map((one) => ('amounts' in one ? one : line(one[0], one[1]))),
  ...change,
});
const context = { month: 12, seasons: SEASONS, lowFodmap: false };
const of = (plate: Plate, change?: Partial<Dish>) => categoriesOf(dish(plate, change), context);
const all = (category: Category, plates: readonly Plate[], expected: boolean) =>
  assert.deepEqual(plates.map((plate) => of(plate).includes(category)), plates.map(() => expected), category);

test('R15 dix catégories, nommées comme dans le tableau du PRD et dans son ordre', () => {
  assert.deepEqual(CATEGORIES.map((category) => CATEGORY_LABELS[category]), [
    ...['Protéiné', 'Riche en fibres', 'Léger', 'Végétarien', 'Poisson', 'Méditerranéen', 'Low FODMAP', 'De saison', '15 min au plus', 'Dessert'],
  ]);
});

const codfish: Plate = [['cabillaud', 150], ['lentilles', 100], ['épinards', 150], ["huile d'olive", 5]];

test('R15 un plat porte toutes ses catégories, dans l’ordre du tableau', () => {
  // 350 kcal pour 405 g, 50 g de protéines, 12,5 g de fibres, 250 g de légumes, des épinards en décembre.
  assert.deepEqual(categoriesOf(dish(codfish, { minutes: 15 }), { ...context, lowFodmap: true }), [
    ...['protein', 'fiber', 'light', 'fish', 'mediterranean', 'low_fodmap', 'in_season', 'quick'],
  ]);
  assert.deepEqual(of([['fraises', 150], ['mascarpone', 60], ['sucre', 10]], { kind: 'dessert', minutes: 10 }), ['vegetarian', 'quick', 'dessert']);
});

test('R15 Protéiné : 20 % des calories et 20 g au moins', () => {
  all('protein', [
    [['cabillaud', 150], ['riz', 120], ['courgette', 150]], // 40 g, 359 kcal : 45 %
    [['poulet', 120], ['quinoa', 150], ['brocoli', 100]], // 45 g, 415 kcal : 44 %
    [['œuf', 150], ['épinards', 100], ['beurre', 10]], // 23,5 g, 296 kcal : 32 %
  ], true);
  all('protein', [
    [['pâtes', 250], ['feta', 30]], // 19,8 g
    [['bœuf haché', 80], ['pâtes', 200], ['beurre', 30]], // 31 g, 751 kcal : 17 %
  ], false);
});

test('R15 Riche en fibres : 7,5 g au moins, et 1,5 g pour 100 kcal', () => {
  all('fiber', [
    [['lentilles', 200], ['oignon', 40], ["huile d'olive", 10]], // 17,5 g, 354 kcal
    [['pois chiches', 100], ['courgette', 150], ["huile d'olive", 10]], // 10,5 g, 261 kcal
    [['haricots rouges', 100], ['bœuf haché', 80], ['riz', 100]], // 13 g, 462 kcal
  ], true);
  all('fiber', [
    [['brocoli', 200], ['riz', 100]], // 7,4 g
    [['pâtes', 350]], // 7,7 g, mais 585 kcal : 1,3 g pour 100 kcal
  ], false);
});

test('R15 Léger : 1,25 kcal par gramme au plus, et 400 kcal au plus', () => {
  all('light', [
    [['cabillaud', 150], ['pomme de terre', 150], ['courgette', 200]], // 303 kcal, 500 g
    [['œuf', 100], ['épinards', 150]], // 163 kcal, 250 g
    [['concombre', 200], ['feta', 50], ["huile d'olive", 10]], // 266 kcal, 260 g
  ], true);
  all('light', [
    [['feta', 50]], // 142 kcal, mais 2,8 par gramme
    [['pomme de terre', 500]], // 0,8 par gramme, mais 405 kcal
  ], false);
});

test('R15 Végétarien : ni viande, ni charcuterie, ni poisson', () => {
  all('vegetarian', [
    [['lentilles', 200], ['oignon', 40], ["huile d'olive", 10]],
    [['œuf', 150], ['épinards', 100], ['beurre', 10]],
    [['pâtes', 200], ['mascarpone', 40], ['courgette', 100]],
  ], true);
  all('vegetarian', [[['poulet', 100]], [['bœuf haché', 5], ['pâtes', 200]], [['lentilles', 200], ['lardons', 10]], [['moules', 10], ['riz', 100]]], false);
});

test('R15 Végétarien : bouillon, gélatine, graisse ou sauce d’animal se lisent dans le nom, la base ou le nom anglais', () => {
  const rice = ['riz', 150] as const;
  const seasoned = (name: string, change?: Change) => [rice, line(name, 10, change)];
  all('vegetarian', [
    seasoned('Bouillon de légumes'),
    seasoned('Bouillon', { key: 'vegetable stock cube' }),
    seasoned('Bouillon de légumes', { family: 'dish' }), // Ciqual le range avec les soupes
    seasoned('Sauce soja'),
    seasoned('Levure chimique'),
    seasoned('Huile de tournesol', { family: 'other_fat' }),
    seasoned('Fondant au chocolat', { family: 'sweet' }),
    [rice, line('Pleurotes', 50, { family: 'vegetable', key: 'oyster mushrooms' })], // « oyster », l'huître
    [rice, line('Fonds d’artichaut', 50, { family: 'vegetable' })],
  ], true);
  all('vegetarian', [
    ...['Bouillon de volaille', 'Bouillon de bœuf', 'Fumet de poisson', 'Fond de veau', 'Bouillon de viande et légumes', 'Gélatine'].map((name) => seasoned(name)),
    seasoned('Bouillon cube'), // de quoi ? Un doute empêche la catégorie
    seasoned('Cube doré', { base: 'bouillon de bœuf' }),
    seasoned('Assaisonnement', { key: 'chicken bouillon powder' }),
    ...['gelatine leafs', 'fish sauce', 'worcestershire sauce', 'shrimp paste'].map((key) => seasoned('Épices', { key })),
    ...['Saindoux', "Graisse d'oie"].map((name) => seasoned(name, { family: 'other_fat' })),
    seasoned('Guimauve', { family: 'sweet', key: 'miniature marshmallows' }), // faite de gélatine
  ], false);
});

test('R15 Poisson : 50 g au moins de poisson ou de fruits de mer', () => {
  all('fish', [[['cabillaud', 150], ['riz', 100]], [['crevettes', 50], ['pâtes', 200]], [['saumon', 30], ['moules', 20], ['pomme de terre', 200]]], true);
  all('fish', [[['crevettes', 49.9], ['pâtes', 200]], [['poulet', 150]]], false);
});

test('R15 Méditerranéen : des légumes, l’huile d’olive pour seul gras, ni viande rouge, ni charcuterie, pas un dessert', () => {
  const plates: Plate[] = [
    [['cabillaud', 150], ['courgette', 200], ["huile d'olive", 10]],
    [['lentilles', 60], ['fraises', 15], ['œuf', 50]], // sans gras du tout ; légumes secs et fruits comptent ensemble
    [['poulet', 100], ['concombre', 100], ['feta', 30], ["huile d'olive", 10]],
  ];
  all('mediterranean', plates, true);
  all('mediterranean', [
    ...[['beurre', 1], ['crème', 10], ['bœuf haché', 20], ['lardons', 10]].map((more) => [...plates[0]!, more as [string, number]]),
    [['cabillaud', 150], ['pomme de terre', 300], ["huile d'olive", 10]], // la pomme de terre n'est pas un légume ici
  ], false);
  assert.equal(of(plates[0]!, { kind: 'dessert' }).includes('mediterranean'), false);
  assert.equal(of(plates[0]!, { kind: null }).includes('mediterranean'), true); // une de mes recettes, sans genre
});

test('R15 Low FODMAP, de saison, 15 min au plus, dessert', () => {
  const plate: Plate = [['courgette', 100], ['riz', 100]];
  assert.equal(of(plate).includes('low_fodmap'), false);
  assert.equal(categoriesOf(dish(plate), { ...context, lowFodmap: true }).includes('low_fodmap'), true);
  const months = (one: Plate) => [1, 6, 12].filter((month) => categoriesOf(dish(one), { ...context, month }).includes('in_season'));
  assert.deepEqual([months(plate), months([['épinards', 100]]), months([['fraises', 100], ['épinards', 50]])], [[6], [1, 12], []]);
  assert.deepEqual([0, 15, 16, null].map((minutes) => of(plate, { minutes }).includes('quick')), [true, true, false, false]);
  assert.deepEqual((['dessert', 'plat', 'pain', null] as const).map((kind) => of(plate, { kind }).includes('dessert')), [true, false, false, false]);
});

test('R15 les bornes exactes des seuils', () => {
  /** Une part d'un seul aliment, avec ces valeurs pour toute la part. */
  const has = (category: Category, grams: number, amounts: Partial<DishLine['amounts']>, family: Family = 'other') =>
    of([line('essai', grams, { family, amounts })]).includes(category);
  const protein = (kcal: number, g: number) => has('protein', 500, { kcal, protein: g });
  assert.deepEqual([protein(400, 20), protein(400.5, 20), protein(300, 19.9), protein(800, 40), protein(800, 39.9)], [true, false, false, true, false]);
  const fiber = (kcal: number, g: number) => has('fiber', 500, { kcal, fiber: g });
  assert.deepEqual([fiber(500, 7.5), fiber(501, 7.5), fiber(100, 7.4), fiber(1000, 15), fiber(1000, 14.9)], [true, false, false, true, false]);
  const light = (kcal: number, grams: number) => has('light', grams, { kcal });
  assert.deepEqual([light(400, 320), light(400, 319), light(400.5, 900), light(125, 100), light(126, 100)], [true, false, false, true, false]);
  assert.deepEqual([has('fish', 50, {}, 'fish'), has('fish', 49.9, {}, 'fish')], [true, false]);
  assert.deepEqual([has('mediterranean', 75, {}, 'fruit'), has('mediterranean', 74.9, {}, 'vegetable')], [true, false]);
  // Trois lignes qui font 20 g, 50 g et 400 kcal ; l'ordinateur trouve 19,999999999999996, 49,99999999999999 et 400,00000000000006.
  assert.ok(of([2.2, 16.9, 0.9].map((g) => line('essai', 100, { amounts: { kcal: 100, protein: g } }))).includes('protein'));
  assert.ok(of([0.8, 32.3, 16.9].map((grams) => line('essai', grams, { family: 'fish' }))).includes('fish'));
  assert.ok(of([0.1, 256.6, 143.3].map((kcal) => line('essai', 200, { amounts: { kcal } }))).includes('light'));
});

test('R15 règle 3 : une valeur inconnue empêche les catégories qui en dépendent, et elles seules', () => {
  const [fish, lentils, spinach, oil] = codfish.map((one) => line(...(one as [string, number])));
  const base: Category[] = ['protein', 'fiber', 'light', 'fish', 'mediterranean', 'in_season'];
  const lost = (...lines: DishLine[]) => base.filter((category) => !of(lines).includes(category));
  assert.deepEqual(lost(fish!, lentils!, spinach!, oil!), []);
  const without = (change: Partial<DishLine>) => lost(fish!, lentils!, { ...spinach!, ...change }, oil!);
  assert.deepEqual(without({ amounts: { ...spinach!.amounts, protein: null } }), ['protein']);
  assert.deepEqual(without({ amounts: { ...spinach!.amounts, fiber: null } }), ['fiber']);
  assert.deepEqual(without({ amounts: { ...spinach!.amounts, kcal: null } }), ['protein', 'fiber', 'light']);
  assert.deepEqual(without({ amounts: { ...spinach!.amounts, salt: null, sugars: null, carbs: null, fat: null } }), []);
  assert.deepEqual(without({ grams: null }), ['light', 'mediterranean']);
  assert.deepEqual(lost({ ...fish!, grams: null }, lentils!, spinach!, oil!), ['light', 'fish']);
  assert.deepEqual(without({ family: null }), ['mediterranean']); // de la viande rouge ? On n'en sait rien
  assert.deepEqual(without({ ingredient: null }), ['in_season']);

  const meatless = (family: Family | null) => of([['lentilles', 200], line('Plat du chef', 50, { family })]);
  assert.ok(meatless('vegetable').includes('vegetarian'));
  // Une famille inconnue ou un plat pas détaillé peuvent cacher de la viande.
  for (const family of [null, 'dish'] as const) assert.deepEqual(meatless(family), ['protein', 'fiber', 'light'], String(family));
  assert.deepEqual(of([]), []);
});
