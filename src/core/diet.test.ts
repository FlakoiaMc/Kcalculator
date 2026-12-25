import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from './day.ts';
import { cursors, type Eaten, enough, markers, type MarkerKey, type Period, proteinOrigins, style, styleOf } from './diet.ts';
import type { Family } from './family.ts';
import type { Span } from './progress.ts';
import { SECTIONS } from './types.ts';

const daysOf = (n: number) => Array.from({ length: n }, (_, i) => addDays('2026-12-18', i));
const WEEK = daysOf(7);
const eat = (family: Family | null, part: Partial<Eaten> = {}): Eaten => ({
  ...{ day: WEEK[0]!, section: 'lunch', family, grams: 100, kcal: 100, protein: 0, fat: 0 },
  ...part,
});
const period = (eaten: readonly Eaten[], days: readonly string[] = WEEK, span: Span = 7): Period => ({ span, days, eaten });
/** Le même aliment à chacun de ces jours. */
const each = (days: readonly string[], family: Family | null, part: Partial<Eaten> = {}) => days.map((day) => eat(family, { ...part, day }));
/** Un repas de `grams` grammes, à ces rangs de la semaine. */
const meals = (family: Family, ranks: readonly number[], grams = 120) => ranks.map((i) => eat(family, { day: WEEK[i]!, grams, protein: 25 }));
const marker = (p: Period, key: MarkerKey) => markers(p).find((one) => one.key === key)!;
/** Sans espace insécable, pour comparer au texte du PRD. */
const plain = (text: string) => text.replace(/\s/g, ' ');

/* ------------------------------------------------------------------ S18 */

test('S18 trois jours complets sur 7 : « Encore 1 jour complet pour voir ton style. »', () => {
  const short = (n: number) => enough(period(each(daysOf(n), 'fruit'), daysOf(n)));
  assert.deepEqual(short(3), { ok: false, lacks: 'days', count: 1, text: 'Encore 1 jour complet pour voir ton style.' });
  assert.deepEqual(short(2), { ok: false, lacks: 'days', count: 2, text: 'Encore 2 jours complets pour voir ton style.' });
});

test('S18 il faut 4 jours complets sur 7, 15 sur 30, 45 sur 90', () => {
  for (const [span, needed] of [[7, 4], [30, 15], [90, 45]] as const) {
    const state = (n: number) => enough(period(each(daysOf(n), 'fruit'), daysOf(n), span));
    assert.deepEqual(state(needed), { ok: true });
    const short = state(needed - 1);
    assert.equal(!short.ok && short.count, 1, `${span} jours`);
  }
});

test('S18 48 % des calories dans des plats pas détaillés, ou sans famille : l’analyse dit combien', () => {
  const eaten = [eat('fruit', { kcal: 520 }), eat('dish', { kcal: 400 }), eat(null, { kcal: 80 })];
  const text = '48\u00a0% de tes calories viennent de plats pas détaillés.';
  assert.deepEqual(enough(period(eaten)), { ok: false, lacks: 'detail', count: 48, text });
});

test('S18 60 % de calories de famille connue suffisent, 59,9 % non ; une sauce est une famille connue', () => {
  const known = (kcal: number) => enough(period([eat('other', { kcal }), eat('dish', { kcal: 1000 - kcal })])).ok;
  assert.deepEqual([known(1000), known(600), known(599)], [true, true, false]);
});

test('S18 un jour incomplet ne compte pas, ni ce qui y a été mangé', () => {
  const days = daysOf(4);
  const eaten = [...each(days, 'fruit'), eat('dish', { day: WEEK[5]!, kcal: 9000 }), eat('fish', { day: WEEK[5]! })];
  assert.deepEqual(enough(period(eaten, days)), { ok: true });
  assert.equal(marker(period(eaten, days), 'fish').value, 0);
});

test('S18 rien que de l’eau pendant une semaine n’est pas assez', () => {
  const state = enough(period(each(WEEK, 'drink', { kcal: 0 })));
  assert.equal(!state.ok && state.count, 4);
});

/* ------------------------------------------------------------------ S19 */

test('S19 six origines : charcuterie avec la viande rouge, fromage avec les laitages, tofu et pain avec le végétal', () => {
  const eaten = [
    ...[eat('legume', { protein: 15 }), eat('refined_grain', { protein: 10 }), eat('plant_protein', { protein: 5 })],
    ...[eat('fish', { protein: 26 }), eat('poultry', { protein: 17 }), eat('dairy', { protein: 4 }), eat('cheese', { protein: 8 })],
    ...[eat('egg', { protein: 11 }), eat('red_meat', { protein: 3 }), eat('cold_cuts', { protein: 1 })],
  ];
  assert.deepEqual(proteinOrigins(period(eaten)), { plant: 30, fish: 26, poultry: 17, dairy: 12, egg: 11, red_meat: 4 });
});

test('S19 les parts entières font 100 : ce que l’arrondi perd va au plus fort reste', () => {
  const parts = (...grams: number[]) =>
    proteinOrigins(period((['legume', 'fish', 'poultry', 'dairy', 'egg', 'red_meat'] as const).map((family, i) => eat(family, { protein: grams[i]! }))));
  // 16,67 chacune, 96 une fois tronquées : à égalité, les quatre unités vont aux premières.
  assert.deepEqual(parts(1, 1, 1, 1, 1, 1), { plant: 17, fish: 17, poultry: 17, dairy: 17, egg: 16, red_meat: 16 });
  // Arrondies chacune de son côté, 33 + 33 + 33 feraient 99.
  assert.deepEqual(parts(33.4, 33.3, 33.3, 0, 0, 0), { plant: 34, fish: 33, poultry: 33, dairy: 0, egg: 0, red_meat: 0 });
  // Et celles-ci 101.
  assert.deepEqual(parts(49.5, 0, 0, 0, 0, 50.5), { plant: 50, fish: 0, poultry: 0, dairy: 0, egg: 0, red_meat: 50 });
  for (const grams of [[1, 2, 3, 4, 5, 6], [0.1, 0.2, 0.7, 13, 0, 99], [7, 0, 0, 0, 0, 0]])
    assert.equal(Object.values(parts(...grams)!).reduce((sum, x) => sum + x, 0), 100);
});

test('S19 un plat pas détaillé, un gâteau ou une sauce ne disent pas d’où viennent leurs protéines', () => {
  const vague = (['dish', 'sweet', 'other', null] as const).map((family) => eat(family, { protein: 30 }));
  assert.equal(proteinOrigins(period([eat('egg', { protein: 10 }), ...vague]))!.egg, 100);
  assert.equal(proteinOrigins(period(vague)), null);
});

/* ------------------------------------------------------------------ S20 */

test('S20 poisson 3 fois, viande 3 fois : au milieu ; 1,3 kcal par gramme : à 42 %', () => {
  const eaten = [...meals('fish', [0, 1, 2]), ...meals('poultry', [3, 4]), ...meals('red_meat', [5]), ...each(WEEK, 'potato', { grams: 1000 })];
  const [meat, , rich] = cursors(period(eaten.map((line) => ({ ...line, kcal: 1.3 * line.grams! }))), period([]));
  assert.deepEqual([meat.at, meat.text], [0.5, 'Poisson 3 fois, viande 3 fois']);
  assert.equal(Math.round(100 * rich.at!), 42);
  assert.equal(plain(rich.text), '1,3 kcal par gramme, 1 434 par jour');
});

test('S20 une fois : 50 g dans la même section, volaille, viande rouge et charcuterie ensemble', () => {
  const at = (...eaten: Eaten[]) => cursors(period([...eaten, ...meals('fish', [6])]), period([]))[0].at;
  assert.deepEqual([at(eat('poultry', { grams: 50 })), at(eat('poultry', { grams: 49 }))], [0.5, 0]);
  assert.equal(at(eat('poultry', { grams: 25 }), eat('cold_cuts', { grams: 25 })), 0.5);
  assert.equal(at(eat('poultry', { grams: 25 }), eat('cold_cuts', { grams: 25, section: 'dinner' })), 0);
  assert.equal(at(eat('red_meat', { grams: 400 })), 0.5); // une fois, quel que soit le poids
});

test('S20 une semaine incomplète : les fois se ramènent à sept jours, et la phrase le dit', () => {
  const days = daysOf(4);
  const [meat] = cursors(period([...each(days.slice(0, 1), 'fish'), ...each(days.slice(1), 'poultry')], days), period([]));
  assert.deepEqual([meat.at, meat.text], [0.75, 'Poisson 1,8 fois, viande 5,3 fois par semaine']);
});

test('S20 ni poisson ni viande : au milieu, et la phrase le dit', () => {
  const [meat] = cursors(period(each(WEEK, 'legume')), period([]));
  assert.deepEqual([meat.at, meat.text], [0.5, 'Ni poisson, ni viande']);
});

test('S20 végétal ou animal : la part des protéines animales, et l’écart avec la période d’avant', () => {
  const half = (plant: number) => period([...each(WEEK, 'legume', { protein: plant }), ...each(WEEK, 'egg', { protein: 100 - plant })]);
  const animal = (now: number, before: number) => cursors(half(now), half(before))[1];
  assert.deepEqual([animal(30, 22).at, animal(30, 22).before], [0.7, 0.78]);
  assert.deepEqual([22, 35, 30].map((before) => plain(animal(30, before).text)), [
    ...['30 % de protéines végétales, 8 de plus', '30 % de protéines végétales, 5 de moins', '30 % de protéines végétales'],
  ]);
});

test('S20 léger ou riche : de 0,8 à 2 kcal par gramme, sans boisson, ni ligne sans poids ou sans famille', () => {
  const rich = (kcal: number, ...more: Eaten[]) => cursors(period([eat('fruit', { kcal }), ...more]), period([]))[2].at!;
  assert.deepEqual([50, 80, 140, 200, 400].map((kcal) => Number(rich(kcal).toFixed(6))), [0, 0, 0.5, 1, 1]);
  const drinks = (['juice', 'soft_drink', 'alcohol', 'drink', null] as const).map((family) => eat(family, { grams: 500, kcal: 0 }));
  assert.equal(rich(200, ...drinks, eat('sweet', { grams: null, kcal: 300 })), 1);
});

test('S20 le point d’avant : seulement si cette période suffit (S18)', () => {
  const days = daysOf(4);
  const eaten = [...each(days, 'fish', { protein: 20 }), ...each(days, 'legume', { protein: 20 })];
  const before = (n: number) => cursors(period(eaten, days), period(eaten, daysOf(n))).map((one) => one.before);
  assert.deepEqual([before(3), before(4).map((x) => x !== null)], [[null, null, null], [true, true, true]]);
});

test('S20 rien de mesurable : « ? », jamais une position inventée (règle 3)', () => {
  const [, animal, rich] = cursors(period(each(WEEK, 'sweet', { grams: null })), period([]));
  assert.deepEqual([animal.at, rich.at], [null, null]);
  assert.deepEqual([animal.text, rich.text].map(plain), ['? % de protéines végétales', '? kcal par gramme, 100 par jour']);
});

/* ------------------------------------------------------------------ S21 */

test('S21 les deux exemples du PRD', () => {
  assert.deepEqual(styleOf({ reached: 7, fish: 26, meat: 21, density: 1.3 }), ['Méditerranéen', 'côté poisson']);
  assert.deepEqual(styleOf({ reached: 3, fish: 10, meat: 34, density: 1.5 }), ['Carné', 'riche']);
});

test('S21 la première partie, dans l’ordre du tableau, à ses bornes', () => {
  const first = (reached: number, fish: number, meat: number) => styleOf({ reached, fish, meat, density: null })[0];
  assert.deepEqual([first(6, 0, 40), first(5, 0, 40)], ['Méditerranéen', 'Carné']);
  assert.deepEqual([first(0, 0, 0), first(0, 0, 1), first(0, 1, 0)], ['Végétarien', 'Végétarien', 'Végétarien']);
  assert.deepEqual([first(0, 2, 0), first(0, 40, 1), first(0, 40, 2)], ['Pescétarien', 'Pescétarien', 'Flexitarien']);
  assert.deepEqual([15, 16, 29, 30].map((meat) => first(0, 0, meat)), ['Flexitarien', 'Varié', 'Varié', 'Carné']);
});

test('S21 la seconde partie : la première vraie, ou aucune', () => {
  const second = (reached: number, fish: number, meat: number, density: number | null) => styleOf({ reached, fish, meat, density })[1];
  assert.deepEqual([second(6, 0, 0, 1), second(6, 20, 1, 1)], ['végétarien', 'pescétarien']);
  assert.deepEqual([second(6, 20, 20, 1), second(6, 20, 21, 1)], ['côté poisson', 'léger']);
  assert.deepEqual([1.25, 1.26, 1.45, 1.46].map((density) => second(0, 5, 20, density)), ['léger', undefined, undefined, 'riche']);
  assert.equal(second(0, 0, 0, 1.3), undefined); // zéro partout n'est pas « Végétarien, côté poisson »
  assert.deepEqual(styleOf({ reached: 0, fish: 5, meat: 20, density: null }), ['Varié']);
});

test('S21 la viande du titre : volaille, viande rouge et charcuterie ensemble', () => {
  const eaten = [eat('poultry', { protein: 12 }), eat('red_meat', { protein: 9 }), eat('cold_cuts', { protein: 9 }), eat('legume', { protein: 70 })];
  assert.equal(style(period(eaten))[0], 'Carné');
});

test('S21 rien ne dit d’où viennent les protéines : « Varié », jamais « Végétarien » par défaut (règle 3)', () => {
  assert.deepEqual(style(period(each(WEEK, 'sweet', { grams: null, protein: 3 }))), ['Varié']);
});

/* ------------------------------------------------------------------ S22 */

test('S22 les neuf repères, dans l’ordre du tableau', () => {
  assert.deepEqual(markers(period(each(WEEK, 'fruit'))).map(({ label, goal, most }) => [label, goal, most]), [
    ...[['Légumes', 3, false], ['Fruits', 2, false], ['Légumes secs', 2, false], ['Céréales complètes', 1, false], ['Fruits à coque', 3, false]],
    ...[['Poisson', 2, false], ["Huile d'olive", 50, false], ['Viande rouge', 500, true], ['Charcuterie', 150, true]],
  ]);
});

test('S22 légumes secs, 1 fois en 4 jours comptés : 1,8 par semaine, pas atteint', () => {
  const days = daysOf(4);
  const { value, reached, text } = marker(period([...each(days, 'fruit'), eat('legume')], days), 'legume');
  assert.deepEqual([value, reached, text], [1.8, false, '1,8 par semaine, repère 2']);
});

test('S22 chaque repère à sa borne : atteint, puis manqué d’un cran', () => {
  const daily = (family: Family, grams: number, kcal = 100) => period(each(WEEK, family, { grams, kcal }));
  const weekly = (family: Family, grams: number, n: number) => period(meals(family, Array.from({ length: n }, (_, i) => i), grams));
  const fats = (olive: number) => period([eat('olive_oil', { fat: olive }), eat('other_fat', { fat: 100 - olive })]);
  const cases: [MarkerKey, Period, string, Period, string][] = [
    ['vegetable', daily('vegetable', 240), '3 par jour', daily('vegetable', 230), '2,9 par jour, repère 3'],
    ['fruit', daily('fruit', 160), '2 par jour', daily('fruit', 128), '1,6 par jour, repère 2'],
    ['legume', weekly('legume', 75, 2), '2 fois', weekly('legume', 74, 2), '0 fois, repère 2'],
    ['whole_grain', daily('whole_grain', 50, 120), '1 par jour', daily('whole_grain', 50, 108), '0,9 par jour, repère 1'],
    ['nut', weekly('nut', 30, 3), '3 poignées', weekly('nut', 15, 3), '1,5 poignée, repère 3'],
    ['fish', weekly('fish', 50, 2), '2 fois', weekly('fish', 49, 2), '0 fois, repère 2'],
    ['olive_oil', fats(50), '50 % des graisses', fats(49), '49 % des graisses, repère 50 %'],
    ['red_meat', weekly('red_meat', 100, 5), '500 g', weekly('red_meat', 100.2, 5), '501 g, repère 500 g'],
    ['cold_cuts', weekly('cold_cuts', 50, 3), '150 g', weekly('cold_cuts', 50.4, 3), '151 g, repère 150 g'],
  ];
  for (const [key, good, goodText, bad, badText] of cases) {
    assert.deepEqual([marker(good, key).reached, plain(marker(good, key).text)], [true, goodText]);
    assert.deepEqual([marker(bad, key).reached, plain(marker(bad, key).text)], [false, badText]);
  }
  assert.equal(marker(daily('whole_grain', 50, 126), 'whole_grain').value, 1.1);
});

test('S22 un repère se juge sur ce qui s’affiche : jamais « 3 par jour, repère 3 »', () => {
  const { value, reached, text } = marker(period(each(WEEK, 'vegetable', { grams: 239 })), 'vegetable');
  assert.deepEqual([value, reached, text], [3, true, '3 par jour']);
});

test('S22 un jus vaut une portion par jour au plus, même bu en une fois', () => {
  const fruit = (...eaten: Eaten[]) => marker(period(eaten), 'fruit').value;
  assert.deepEqual([fruit(...each(WEEK, 'juice', { grams: 500 })), fruit(...each(WEEK, 'juice', { grams: 40 }))], [1, 0.5]);
  assert.equal(fruit(eat('juice', { grams: 1750 })), 0.1); // une portion ce jour-là, pas 3,1 par jour
  assert.equal(fruit(...each(WEEK, 'juice', { grams: 250 }), ...each(WEEK, 'fruit', { grams: 80 })), 2);
});

test('S22 une fois par section : deux légumes secs s’y ajoutent, midi et soir font deux fois', () => {
  const times = (...eaten: Eaten[]) => marker(period(eaten), 'legume').value;
  assert.equal(times(eat('legume', { grams: 40 }), eat('legume', { grams: 35 })), 1);
  assert.equal(times(eat('legume', { grams: 40 }), eat('legume', { grams: 35, section: 'dinner' })), 0);
  assert.equal(times(eat('legume', { grams: 300 }), eat('legume', { grams: 80, section: 'dinner' })), 2);
});

test('S22 les seuils par semaine valent pour sept jours, sur 30 comme sur 90', () => {
  for (const [span, n] of [[30, 28], [90, 84]] as const) {
    const days = daysOf(n);
    const eaten = [...each(days.slice(0, (2 * n) / 7), 'fish'), ...each(days, 'red_meat', { grams: 500 / 7 }), ...each(days, 'fruit', { grams: 160 })];
    const three = (['fish', 'red_meat', 'fruit'] as const).map((key) => marker(period(eaten, days, span), key));
    assert.deepEqual(three.map(({ reached, text }) => [reached, plain(text)]), [[true, '2 par semaine'], [true, '500 g par semaine'], [true, '2 par jour']]);
  }
});

test('S22 la volaille n’est pas de la viande rouge, la charcuterie a son repère', () => {
  const p = period([...meals('poultry', [0, 1, 2, 3, 4, 5], 200), ...meals('cold_cuts', [0], 160), ...meals('red_meat', [1], 180)]);
  assert.deepEqual([marker(p, 'red_meat').value, marker(p, 'cold_cuts').value], [180, 160]);
});

test('S22 sans matière grasse ajoutée, l’huile d’olive ne se juge pas', () => {
  const { value, reached, text } = marker(period(each(WEEK, 'nut', { fat: 15 })), 'olive_oil');
  assert.deepEqual([value, reached, text], [null, null, 'pas de graisse ajoutée']);
  const butter = marker(period([eat('other_fat', { fat: 80 })]), 'olive_oil'); // du beurre, lui, se juge
  assert.deepEqual([butter.reached, plain(butter.text)], [false, '0 % des graisses, repère 50 %']);
});

test('S22 S17 une ligne sans famille, ou un plat pas détaillé, ne compte dans aucun repère', () => {
  const eaten = (['dish', null, 'other', 'sweet'] as const).flatMap((family) => each(WEEK, family, { fat: 10 }));
  assert.deepEqual(markers(period(eaten)).map(({ value }) => value), [0, 0, 0, 0, 0, 0, null, 0, 0]);
});

test('S22 un poids inconnu : « au moins », et seulement ce qui est sûr se juge (règle 3)', () => {
  const some = (family: MarkerKey, grams: number) => {
    const { reached, text } = marker(period([...meals(family, [0, 1], grams), eat(family, { grams: null })]), family);
    return [reached, plain(text)];
  };
  assert.deepEqual([some('fish', 100), some('fish', 0)], [[true, 'au moins 2 fois'], [null, '? fois, repère 2']]);
  assert.deepEqual([some('nut', 30), some('fruit', 280)], [[null, 'au moins 2 poignées, repère 3'], [null, 'au moins 1 par jour, repère 2']]);
  assert.deepEqual([some('red_meat', 100), some('red_meat', 300)], [[null, 'au moins 200 g, repère 500 g'], [false, 'au moins 600 g, repère 500 g']]);
  const pieces = period(each(WEEK, 'whole_grain', { grams: null, kcal: 120 }));
  assert.deepEqual([marker(pieces, 'whole_grain').reached, marker(pieces, 'whole_grain').text], [true, '1 par jour']); // ses calories suffisent
});

/* ------------------------------------------------------------------ Cinq semaines types */

/** Pour 100 g, d'après Ciqual 2025 : famille, kcal, protéines, lipides. */
const FOODS: Record<string, [Family, number, number, number]> = {
  'pain complet': ['whole_grain', 234, 8.7, 1.7],
  quinoa: ['whole_grain', 149, 4.7, 1.1],
  'riz complet': ['whole_grain', 187, 3.9, 1.8],
  baguette: ['refined_grain', 287, 9.4, 1.3],
  pâtes: ['refined_grain', 167, 6.1, 1.1],
  riz: ['refined_grain', 155, 3.2, 0.7],
  'pommes de terre': ['potato', 81, 1.8, 0.3],
  frites: ['potato', 280, 3.5, 13],
  lentilles: ['legume', 125, 10.1, 0.6],
  'pois chiches': ['legume', 148, 8.3, 3],
  tofu: ['plant_protein', 147, 13.4, 8.5],
  'haricots verts': ['vegetable', 29, 2, 0.2],
  épinards: ['vegetable', 20, 3.2, 0.1],
  carottes: ['vegetable', 33, 0.4, 0.2],
  tomates: ['vegetable', 19, 0.9, 0.3],
  salade: ['vegetable', 15, 1.3, 0.2],
  orange: ['fruit', 42, 0.8, 0],
  kiwi: ['fruit', 61, 0.9, 0.6],
  pomme: ['fruit', 54, 0.3, 0.3],
  'jus d’orange': ['juice', 45, 0.6, 0.1],
  noix: ['nut', 709, 13.3, 67.3],
  amandes: ['nut', 615, 18.8, 51.3],
  saumon: ['fish', 214, 22.1, 13.5],
  sardines: ['fish', 217, 23.3, 13.7],
  cabillaud: ['fish', 100, 23.3, 0.8],
  poulet: ['poultry', 141, 30.1, 2],
  bœuf: ['red_meat', 200, 26, 11],
  porc: ['red_meat', 206, 34.1, 7.5],
  jambon: ['cold_cuts', 113, 21, 2.8],
  saucisson: ['cold_cuts', 418, 24.2, 33.1],
  œufs: ['egg', 140, 12.6, 9.5],
  yaourt: ['dairy', 50, 3.8, 1.7],
  lait: ['dairy', 47, 3.5, 1.6],
  comté: ['cheese', 413, 27.8, 33.8],
  'huile d’olive': ['olive_oil', 899, 0.3, 99.9],
  beurre: ['other_fat', 753, 0.6, 83],
  crème: ['other_fat', 294, 2.5, 30],
  gâteau: ['sweet', 400, 5.5, 20],
  café: ['drink', 6, 0.3, 0],
  vin: ['alcohol', 76, 0.2, 0],
  cola: ['soft_drink', 40, 0, 0],
  pizza: ['dish', 234, 10, 8.9],
};

/** Un texte par jour, « matin | midi | soir », chaque aliment avec son poids servi. */
const written = (...days: string[]): Period => {
  const line = (day: string, section: Eaten['section'], item: string): Eaten => {
    const [, name = '', weight] = item.match(/^\s*(.+) (\d+)\s*$/)!;
    const [family, kcal, protein, fat] = FOODS[name]!;
    const grams = Number(weight);
    return { day, section, family, grams, kcal: (kcal * grams) / 100, protein: (protein * grams) / 100, fat: (fat * grams) / 100 };
  };
  const eaten = days.flatMap((text, i) => text.split('|').flatMap((meal, s) => meal.split(',').map((item) => line(WEEK[i]!, SECTIONS[s]!, item))));
  return period(eaten, WEEK.slice(0, days.length));
};

const reached = (p: Period) => markers(p).filter((one) => one.reached).map(({ key }) => key);
const texts = (p: Period, ...keys: MarkerKey[]) => keys.map((key) => plain(marker(p, key).text));

test('S21 S22 semaine type, méditerranéenne : sept repères, le poisson devant la viande', () => {
  const week = written(
    'pain complet 60, huile d’olive 5, orange 150, café 200 | saumon 130, quinoa 150, haricots verts 200, huile d’olive 10 | lentilles 150, carottes 100, salade 50, huile d’olive 10, yaourt 125',
    'pain complet 60, beurre 10, kiwi 80, café 200 | poulet 120, riz complet 150, tomates 200, huile d’olive 10 | œufs 110, épinards 200, pain complet 50, huile d’olive 10',
    'pain complet 60, beurre 10, orange 150, café 200 | sardines 100, pommes de terre 200, salade 80, huile d’olive 10, noix 30 | pâtes 200, tomates 150, comté 30, huile d’olive 10',
    'pain complet 60, beurre 10, café 200 | bœuf 100, haricots verts 200, riz complet 150, huile d’olive 10 | cabillaud 150, carottes 200, quinoa 120, huile d’olive 10, kiwi 80',
    'pain complet 60, beurre 10, orange 150, café 200 | jambon 40, lentilles 60, salade 80, tomates 150, huile d’olive 10 | œufs 110, épinards 200, pain complet 50, beurre 10, yaourt 125',
    'pain complet 60, beurre 10, café 200 | poulet 100, quinoa 150, haricots verts 200, huile d’olive 10, noix 30 | pâtes 200, tomates 200, comté 30, huile d’olive 10',
    'pain complet 60, beurre 10, orange 150, café 200 | saumon 120, riz complet 150, épinards 150, huile d’olive 10, amandes 30 | pommes de terre 200, œufs 110, salade 50, huile d’olive 10, pomme 150, vin 120',
  );
  assert.deepEqual(enough(week), { ok: true });
  assert.deepEqual(reached(week), ['vegetable', 'whole_grain', 'nut', 'fish', 'olive_oil', 'red_meat', 'cold_cuts']);
  assert.deepEqual(texts(week, 'fruit', 'legume'), ['1,6 par jour, repère 2', '1 fois, repère 2']);
  assert.deepEqual(style(week), ['Méditerranéen', 'côté poisson']);
});

test('S21 S22 semaine type, végétarienne, cinq jours comptés', () => {
  const week = written(
    'baguette 80, beurre 10, café 200 | pâtes 250, tomates 100, comté 30 | œufs 110, pommes de terre 200, salade 40, beurre 10',
    'baguette 80, beurre 10, café 200 | lentilles 150, riz 150, yaourt 125 | pâtes 200, crème 40, comté 40',
    'baguette 80, beurre 10, pomme 150 | tofu 120, riz 200, carottes 100 | œufs 110, baguette 60, salade 40, beurre 10',
    'baguette 80, beurre 10, café 200 | pâtes 250, tomates 100, comté 40 | pommes de terre 250, comté 50, salade 40',
    'baguette 80, beurre 10, orange 150 | tofu 120, riz 200, haricots verts 100 | pois chiches 60, pâtes 200, yaourt 125',
  );
  assert.deepEqual(reached(week), ['red_meat', 'cold_cuts']);
  assert.deepEqual(texts(week, 'legume'), ['1,4 par semaine, repère 2']);
  assert.equal(cursors(week, period([]))[0].text, 'Ni poisson, ni viande');
  assert.deepEqual(style(week), ['Végétarien', 'riche']);
});

test('S21 S22 semaine type, pescétarienne, quatre jours comptés', () => {
  const week = written(
    'baguette 60, beurre 10, café 200 | saumon 130, riz 200, haricots verts 120 | pâtes 200, tomates 100, comté 30',
    'baguette 60, beurre 10, orange 150 | œufs 110, pommes de terre 200, salade 40, beurre 10 | cabillaud 150, riz 150, crème 20',
    'baguette 60, beurre 10, café 200 | lentilles 120, carottes 100, yaourt 125 | pâtes 200, comté 30, salade 40',
    'baguette 60, beurre 10, pomme 150 | sardines 80, baguette 60, salade 60 | œufs 110, épinards 150, crème 20, riz 100',
  );
  assert.deepEqual(reached(week), ['fish', 'red_meat', 'cold_cuts']);
  assert.deepEqual(style(week), ['Pescétarien']); // « côté poisson » ne dirait rien de plus
});

test('S21 S22 semaine type, flexitarienne : un peu de viande, 15 % des protéines au plus', () => {
  const week = written(
    'baguette 60, beurre 10, café 200 | pâtes 200, tomates 100, comté 30 | lentilles 150, carottes 150, yaourt 125',
    'baguette 60, beurre 10, pomme 150 | poulet 80, riz 150, haricots verts 150, beurre 5 | œufs 110, salade 80, baguette 50',
    'baguette 60, beurre 10, café 200 | tofu 120, riz 150, carottes 150 | pommes de terre 250, comté 30, salade 80, yaourt 125',
    'baguette 60, beurre 10, orange 150 | pois chiches 150, tomates 200, salade 50 | pâtes 200, jambon 40, crème 20, yaourt 125',
    'baguette 60, beurre 10, café 200 | œufs 110, épinards 200, riz 100 | lentilles 150, carottes 150, yaourt 125',
  );
  const { poultry, red_meat } = proteinOrigins(week)!;
  assert.deepEqual([poultry, red_meat], [10, 3]);
  assert.deepEqual(style(week), ['Flexitarien', 'léger']);
});

test('S21 S22 semaine type, carnée : de la viande presque à chaque repas', () => {
  const week = written(
    'baguette 80, beurre 15, jus d’orange 200 | bœuf 180, frites 200, cola 330 | poulet 150, pâtes 200, crème 30',
    'baguette 80, beurre 15, café 200 | porc 160, riz 200, haricots verts 80 | saucisson 50, comté 40, baguette 80, vin 150',
    'gâteau 80, lait 250 | pizza 300, cola 330 | bœuf 150, frites 200, salade 40',
    'baguette 80, beurre 15, jus d’orange 200 | jambon 80, pâtes 250, crème 30, gâteau 100 | porc 180, pommes de terre 250, beurre 10',
    'baguette 80, beurre 15, café 200 | poulet 180, riz 200, tomates 100 | saucisson 60, baguette 100, comté 40, pomme 150',
  );
  assert.deepEqual(enough(week), { ok: true });
  assert.deepEqual(reached(week), []);
  assert.deepEqual(texts(week, 'red_meat', 'cold_cuts'), ['938 g par semaine, repère 500 g', '266 g par semaine, repère 150 g']);
  assert.deepEqual(style(week), ['Carné', 'riche']);
});
