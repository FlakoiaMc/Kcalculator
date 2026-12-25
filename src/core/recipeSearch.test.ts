import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cpuMs } from '../../scripts/cpu.ts';
import { CATEGORIES, KINDS, type Category, type Dish, type DishLine } from './dish.ts';
import {
  activeFilters, applyFilters, blocking, cardOf, NO_FILTERS, prepareCards, searchRecipes, shownCategories, sortCards, withoutFilter,
  type CategoryNames, type FilterContext, type Filters, type RecipeCard,
} from './recipeSearch.ts';

const NAMES: CategoryNames = {
  protein: 'Protéiné', fiber: 'Riche en fibres', light: 'Léger', vegetarian: 'Végétarien', fish: 'Poisson',
  mediterranean: 'Méditerranéen', low_fodmap: 'Low FODMAP', in_season: 'De saison', quick: '15 min au plus', dessert: 'Dessert',
};
const card = (title: string, more: Partial<RecipeCard> = {}): RecipeCard => ({
  ...{ ref: `recipe:${title}`, title, kcal: 400, protein: 20, grams: 350, minutes: 30, kind: 'plat' },
  ...{ categories: [], ingredients: [], bases: [], changes: [], ...more },
});
const made = (title: string, ...ingredients: string[]) => card(title, { ingredients });
const titles = (cards: readonly RecipeCard[]) => cards.map(({ title }) => title);
const find = (query: string, cards: readonly RecipeCard[]) => titles(searchRecipes(query, prepareCards(cards, NAMES)));

test('R19 la recherche porte sur le titre d’abord, puis les ingrédients, puis les catégories', () => {
  const cards = [
    card('Saumon à l’aneth', { categories: ['fish', 'protein'], ingredients: ['Saumon', 'Aneth'] }),
    made('Ratatouille', 'Aubergine', 'Courgette'),
    made('Pad thaï', 'Nouille de riz', 'Sauce de poisson'),
    made('Bouillabaisse', 'Tomate', 'Poisson blanc'),
    made('Soupe de poisson', 'Rouget'),
  ];
  assert.deepEqual(find('poisson', cards), ['Soupe de poisson', 'Bouillabaisse', 'Pad thaï', 'Saumon à l’aneth']);
  assert.deepEqual(find('proteine', cards), ['Saumon à l’aneth'], 'sans accents');
});

test('R19 l’ingrédient cherché passe avant celui qui n’en a que le mot', () => {
  const cards = [
    made('Gratin dauphinois', 'Pomme de terre', 'Crème'),
    made('Crumble', 'Farine', 'Beurre', 'Cannelle en poudre', 'Pomme'),
    made('Tarte aux pommes', 'Pâte', 'Pomme'),
  ];
  assert.deepEqual(find('pomme', cards), ['Tarte aux pommes', 'Crumble', 'Gratin dauphinois']);
  assert.deepEqual(find('pommes de terre', cards), ['Gratin dauphinois']);
  assert.deepEqual(find('patate', cards), ['Gratin dauphinois'], 'un mot du quotidien, comme pour un aliment (A8)');
});

test('R19 les mots cherchés peuvent se partager entre titre, ingrédients et catégories', () => {
  const cards = [
    made('Tajine aux olives', 'Poulet', 'Citron confit', 'Olive'),
    made('Poulet rôti', 'Poulet', 'Beurre'),
    card('Bouillon du soir', { ingredients: ['Poulet', 'Carotte'], categories: ['light'] }),
  ];
  assert.deepEqual(find('poulet citron', cards), ['Tajine aux olives']);
  assert.deepEqual(find('tajine poulet', cards), ['Tajine aux olives']);
  assert.deepEqual(find('poulet léger', cards), ['Bouillon du soir']);
});

test('R19 un ingrédient se cherche aussi par sa base : des spaghettis sont des pâtes', () => {
  const cards = [
    card('Spaghetti carbonara', { ingredients: ['Spaghettis', 'Lardons'], bases: ['pâtes', 'lardon'] }),
    card('Pâté chinois', { ingredients: ['Bœuf haché', 'Maïs'], bases: ['bœuf', 'maïs'] }),
    card('Fettuccine Alfredo', { ingredients: ['Fettuccine', 'Crème'], bases: ['pâtes', null] }),
  ];
  assert.deepEqual(find('pâtes carbonara', cards), ['Spaghetti carbonara']);
  for (const title of ['Fettuccine Alfredo', 'Spaghetti carbonara']) assert.ok(find('pâtes', cards).includes(title), title);
});

test('R19 elle part à deux lettres ; avant, elle rend tout, dans l’ordre reçu', () => {
  const cards = [made('Riz au lait', 'Riz', 'Lait'), made('Curry', 'Poulet', 'Riz'), made('Omelette', 'Œuf')];
  for (const query of ['', ' ', 'r', '?!']) assert.deepEqual(find(query, cards), titles(cards), JSON.stringify(query));
  assert.deepEqual(find('ri', cards), ['Riz au lait', 'Curry']);
  assert.deepEqual(find('œu', cards), ['Omelette']);
});

test('R19 une faute de frappe se tolère, si rien ne répond sans elle', () => {
  const cards = [
    made('Moussaka', 'Aubergine', 'Bœuf haché, 15 %'),
    made('Poire pochée', 'Poire', 'Vanille'),
    made('Steak au poivre', 'Bœuf', 'Poivre'),
  ];
  assert.deepEqual(find('mousaka', cards), ['Moussaka']);
  assert.deepEqual(find('aubergne', cards), ['Moussaka']);
  assert.deepEqual(find('poire', cards), ['Poire pochée'], 'et pas toutes les recettes qui ont du poivre');
});

test('R19 à défaut de tous les mots, les plats qui en ont le plus ; aucun mot, rien', () => {
  const cards = [
    made('Poulet basquaise', 'Poulet', 'Poivron'),
    made('Osso buco', 'Veau', 'Tomate'),
    made('Fricassée', 'Champignon', 'Poulet', 'Crème'),
  ];
  assert.deepEqual(find('blanquette de veau', cards), ['Osso buco']);
  assert.deepEqual(find('poulet champignon estragon', cards), ['Fricassée']);
  assert.deepEqual(find('zorglub', cards), []);
});

test('R19 moins de 100 ms à chaque frappe sur 800 recettes', () => {
  const { aliments } = JSON.parse(
    readFileSync(new URL('../../doc/specs/reference/base/cas_recherche.json', import.meta.url), 'utf8'),
  ) as { aliments: { libelle: string }[] };
  const label = (i: number) => aliments[i % aliments.length]!.libelle;
  const cards = Array.from({ length: 800 }, (_, i) =>
    card(`${label(i * 7)} et ${label(i * 31)}`, {
      ingredients: Array.from({ length: 12 }, (_, k) => label(i * 13 + k * 17)),
      categories: CATEGORIES.filter((_, k) => (i + k) % 3 === 0),
    }),
  );
  const index = prepareCards(cards, NAMES);
  for (const query of ['po', 'poulet', 'pouet', 'poulet citron riz tomate', 'blanquette de veau', 'zorglub', 'léger']) {
    const ms = cpuMs(() => searchRecipes(query, index));
    assert.ok(ms < 100, `« ${query} » : ${ms.toFixed(0)} ms`);
  }
});

const HOME: FilterContext = { remaining: 920, stock: { fridge: new Set(['poulet']), cupboard: new Set(['riz']) } };
const filters = (some: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...some });

test('R20 chaque filtre garde ce qui lui convient ; un inconnu n’y passe pas', () => {
  const cards = [
    card('A', { categories: ['low_fodmap', 'protein'], minutes: 15, kcal: 920.4, kind: 'soupe', bases: ['poulet', 'riz'] }),
    card('B', { categories: ['protein', 'in_season'], minutes: 16, kcal: 921, kind: 'dessert', bases: ['a', 'b', 'poulet'] }),
    card('C', { categories: [], minutes: null, kcal: null, kind: null, bases: ['a', 'b', null] }),
  ];
  const kept = (some: Partial<Filters>, context = HOME) => titles(applyFilters(cards, filters(some), context)).join('');
  assert.equal(kept({}), 'ABC');
  assert.equal(kept({ categories: ['low_fodmap'] }), 'A');
  assert.equal(kept({ categories: ['protein'] }), 'AB');
  assert.equal(kept({ categories: ['in_season'] }), 'B');
  assert.equal(kept({ minutes: 15 }), 'A');
  assert.equal(kept({ minutes: 25 }), 'AB');
  assert.equal(kept({ fits: true }), 'A', '920,4 s’affiche 920 : il tient dans 920');
  assert.equal(kept({ feasible: true }), 'AB');
  assert.equal(kept({ kinds: ['plat', 'soupe'] }), 'A');
});

test('R20 les filtres s’ajoutent', () => {
  const cards = [
    card('A', { categories: ['protein', 'light'], minutes: 10 }),
    card('B', { categories: ['protein', 'light'], minutes: 40 }),
    card('C', { categories: ['protein'], minutes: 10 }),
  ];
  assert.deepEqual(titles(applyFilters(cards, filters({ categories: ['protein', 'light'], minutes: 25 }), HOME)), ['A']);
});

test('R20 sans cible, « Tient dans ce qu’il me reste » ne retient rien ; budget dépassé, rien ne tient', () => {
  const cards = [card('A', { kcal: 300 }), card('B', { kcal: null })];
  assert.equal(applyFilters(cards, filters({ fits: true }), { ...HOME, remaining: null }).length, 2);
  assert.equal(applyFilters(cards, filters({ fits: true }), { ...HOME, remaining: -120 }).length, 0);
});

test('R20 à zéro, l’appli nomme le filtre qui bloque le plus : « Sans “15 min” : 8 recettes »', () => {
  const cards = [
    ...Array.from({ length: 8 }, (_, i) => card(`Longue ${i}`, { categories: ['protein'], minutes: 40 })),
    ...Array.from({ length: 3 }, (_, i) => card(`Autre ${i}`, { minutes: 10 })),
    ...Array.from({ length: 9 }, (_, i) => card(`Ni l’un ni l’autre ${i}`, { minutes: 40 })),
  ];
  const asked = filters({ categories: ['protein'], minutes: 15 });
  assert.deepEqual(blocking(cards, asked, HOME), { filter: 'minutes', count: 8 });
  assert.equal(applyFilters(cards, withoutFilter(asked, 'minutes'), HOME).length, 8);
});

test('R20 rien à proposer : il y a des résultats, ou aucun filtre ne bloque à lui seul', () => {
  const [both, none] = [card('A', { categories: ['protein'], minutes: 10 }), card('B', { minutes: 40 })];
  const asked = filters({ categories: ['protein'], minutes: 15 });
  assert.equal(blocking([both, none], asked, HOME), null);
  assert.equal(blocking([none], asked, HOME), null);
  assert.equal(blocking([], asked, HOME), null);
  assert.equal(blocking([], NO_FILTERS, HOME), null);
});

test('R20 à égalité, « Low FODMAP strict » n’est pas celui qu’on propose d’enlever', () => {
  const cards = [card('A', { categories: ['low_fodmap'], minutes: 40 }), card('B', { minutes: 10 })];
  for (const categories of [['low_fodmap'], ['in_season', 'low_fodmap']] as Category[][]) {
    const all = cards.map((one) => ({ ...one, categories: [...one.categories, 'in_season' as const] }));
    assert.deepEqual(blocking(all, filters({ categories, minutes: 15 }), HOME), { filter: 'minutes', count: 1 });
  }
});

/** Toujours les mêmes tirages. */
function draw(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fffffff;
    return (state >>> 8) % below;
  };
}

test('R20 le compte annoncé est celui qu’on obtient en enlevant le filtre, et aucun autre n’en rend plus', () => {
  const next = draw(7);
  let blocked = 0;
  for (let turn = 0; turn < 300; turn++) {
    const cards = Array.from({ length: 12 }, (_, i) =>
      card(`${i}`, {
        ...{ kcal: next(5) ? next(1500) : null, minutes: next(5) ? next(60) : null, kind: KINDS[next(KINDS.length)]! },
        ...{ categories: CATEGORIES.filter(() => next(3) === 0), bases: ['poulet', 'a', 'b', 'c'].filter(() => next(2)) },
      }),
    );
    const asked = filters({
      ...{ categories: CATEGORIES.filter(() => next(5) === 0), minutes: next(2) ? 15 : null, fits: !next(3), feasible: !next(3) },
      kinds: next(3) ? [] : ['plat', 'soupe'],
    });
    const found = blocking(cards, asked, HOME);
    const without = activeFilters(asked).map((key) => applyFilters(cards, withoutFilter(asked, key), HOME).length);
    const most = applyFilters(cards, asked, HOME).length ? 0 : Math.max(0, ...without);
    assert.equal(found?.count ?? 0, most);
    if (found) assert.equal(applyFilters(cards, withoutFilter(asked, found.filter), HOME).length, found.count);
    blocked += Number(!!found);
  }
  assert.ok(blocked > 50, `${blocked} cas bloqués seulement : le tirage n'éprouve rien`);
});

test('R20 « Low FODMAP strict » garde aussi les versions adaptées, après les autres ; sans lui, elles ne se montrent pas (R17)', () => {
  const changes = [{ from: 'Ail', to: null }];
  const cards = [
    card('Pâtes à l’ail'),
    card('Pâtes sans ail', { changes, kcal: 200, categories: ['protein'] }),
    card('Riz, poulet', { categories: ['low_fodmap', 'protein'], kcal: 500 }),
  ];
  const strict = filters({ categories: ['low_fodmap'] });
  assert.deepEqual(titles(applyFilters(cards, NO_FILTERS, HOME)), ['Pâtes à l’ail', 'Riz, poulet']);
  const kept = applyFilters(cards, strict, HOME);
  assert.deepEqual(titles(sortCards(kept, 'relevance')), ['Riz, poulet', 'Pâtes sans ail']);
  assert.deepEqual(titles(sortCards(kept, 'kcal')), ['Riz, poulet', 'Pâtes sans ail'], 'même plus légère');
  assert.deepEqual(kept.map((one) => shownCategories(one, ['low_fodmap'])), [['adapted', 'protein'], ['low_fodmap', 'protein']]);
  // Une version adaptée ne revient que si le filtre bloquant n'est pas « Low FODMAP strict ».
  const adapted = [card('Pâtes sans ail', { changes, minutes: 40 })];
  assert.deepEqual(blocking(adapted, { ...strict, minutes: 15 }, HOME), { filter: 'minutes', count: 1 });
  assert.equal(blocking(adapted, { ...strict, minutes: 15, fits: true }, { ...HOME, remaining: 100 }), null);
});

test('R20 les filtres actifs se comptent et s’enlèvent un à un, jusqu’au dernier', () => {
  let asked = filters({ categories: ['low_fodmap', 'protein'], minutes: 40, fits: true, feasible: true, kinds: ['plat'] });
  assert.deepEqual(activeFilters(asked), ['low_fodmap', 'protein', 'minutes', 'fits', 'feasible', 'kinds']);
  for (const key of activeFilters(asked)) asked = withoutFilter(asked, key);
  assert.deepEqual(asked, NO_FILTERS);
});

test('R21 les résultats se trient par pertinence, calories, protéines ou temps ; un inconnu va en dernier', () => {
  const cards = [
    card('A', { kcal: 600, protein: null, minutes: 25 }),
    card('B', { kcal: null, protein: 12, minutes: 10 }),
    card('C', { kcal: 310, protein: 40, minutes: null }),
    card('D', { kcal: 310, protein: 12, minutes: 40 }),
  ];
  const order = (by: Parameters<typeof sortCards>[1]) => titles(sortCards(cards, by)).join('');
  assert.equal(order('relevance'), 'ABCD');
  assert.equal(order('kcal'), 'CDAB', 'les plus légères d’abord ; à égalité, la pertinence');
  assert.equal(order('protein'), 'CBDA', 'les plus riches d’abord');
  assert.equal(order('minutes'), 'BADC', 'les plus rapides d’abord');
  assert.deepEqual(titles(cards), ['A', 'B', 'C', 'D'], 'la liste reçue ne bouge pas');
});

test('R21 deux catégories au plus, celle du filtre d’abord', () => {
  const salmon = card('Saumon, quinoa', { categories: ['fish', 'low_fodmap', 'protein', 'in_season'] });
  assert.deepEqual(shownCategories(salmon, []), ['protein', 'fish'], 'sans filtre, l’ordre du PRD');
  assert.deepEqual(shownCategories(salmon, ['low_fodmap']), ['low_fodmap', 'protein']);
  assert.deepEqual(shownCategories(salmon, ['in_season', 'low_fodmap', 'fish']), ['in_season', 'low_fodmap']);
  assert.deepEqual(shownCategories(salmon, ['dessert']), ['protein', 'fish'], 'une catégorie qu’il n’a pas ne se montre jamais');
  assert.deepEqual(shownCategories(card('Riz'), ['protein']), []);
});

test('R21 la carte d’un plat dit une part entière : une seule ligne inconnue, et le total l’est aussi', () => {
  const line = (name: string, base: string | null, kcal: number | null, grams: number | null): DishLine => ({
    ...{ name, raw: grams, grams, family: null, amounts: { kcal, protein: 10, carbs: 0, fat: 0, fiber: 0, sugars: 0, salt: 0 } },
    ingredient: base === null ? null : {
      ...{ key: base, name, base, raw: '1', served: '1', ml: null, piece: null, measures: {}, cupboard: false, season: null, fodmap: null },
    },
  });
  const dish: Dish = { title: 'Bol', minutes: 20, kind: 'plat', lines: [line('Cuisse de poulet', 'poulet', 200, 120), line('Truc', null, 50, 30)] };
  assert.deepEqual(cardOf('mealdb:1', dish, ['protein']), {
    ...{ ref: 'mealdb:1', title: 'Bol', kcal: 250, protein: 20, grams: 150, minutes: 20, kind: 'plat', categories: ['protein'] },
    ...{ ingredients: ['Cuisse de poulet', 'Truc'], bases: ['poulet', null], changes: [] },
  });
  const unsure = cardOf('recipe:1', { ...dish, lines: [...dish.lines, line('Mystère', null, null, null)] }, []);
  assert.deepEqual([unsure.kcal, unsure.protein, unsure.grams], [null, 30, null]);
});
