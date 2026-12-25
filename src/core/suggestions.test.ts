import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from './day.ts';
import { KINDS, type Category, type Ingredient } from './dish.ts';
import { applyFilters, NO_FILTERS, type RecipeCard } from './recipeSearch.ts';
import { askedFor, filtersFor, kindsFor, moodPlates, MOODS, moodOf, suggest, usedFirst, type Moment } from './suggestions.ts';
import { SECTIONS } from './types.ts';

const card = (ref: string, more: Partial<RecipeCard> = {}): RecipeCard => ({
  ...{ ref, title: ref, kcal: 400, protein: 20, grams: 350, minutes: 30, kind: 'plat' },
  ...{ categories: [], ingredients: [], bases: [], changes: [], ...more },
});
/** Des numéros qui se suivent, comme ceux de la bibliothèque. */
const library = (count: number, more: (i: number) => Partial<RecipeCard> = () => ({})) =>
  Array.from({ length: count }, (_, i) => card(`mealdb:${52_764 + i}`, more(i)));
const refs = (cards: readonly RecipeCard[]) => cards.map(({ ref }) => ref);
const tonight: Moment = { day: '2026-12-25', section: 'dinner', remaining: 920 };
const days = (count: number) => Array.from({ length: count }, (_, i) => addDays(tonight.day, i));

test('R22 le genre suit la section : petit-déjeuner le matin ; plat, soupe, salade ou entrée ensuite', () => {
  assert.deepEqual(kindsFor('breakfast'), ['petit-déjeuner']);
  for (const section of ['lunch', 'dinner'] as const) assert.deepEqual(kindsFor(section), ['plat', 'soupe', 'salade', 'entrée']);
});

test('R22 « Recettes sous 920 kcal » filtre sur le reste du jour et sur le genre ; sans cible ou sans reste, sur le genre seul (J34)', () => {
  assert.deepEqual(filtersFor(tonight), { ...NO_FILTERS, fits: true, kinds: kindsFor('dinner') });
  for (const remaining of [null, 0, -120])
    assert.deepEqual(filtersFor({ ...tonight, remaining }), { ...NO_FILTERS, kinds: kindsFor('dinner') }, String(remaining));
  const cards = [card('plat'), card('lourd', { kcal: 921 }), card('dessert', { kind: 'dessert' }), card('inconnu', { kcal: null })];
  const context = { remaining: 920, stock: { fridge: new Set<string>(), cupboard: new Set<string>() } };
  assert.deepEqual(refs(applyFilters(cards, filtersFor(tonight), context)), ['plat']);
});

test('R22 pains, sauces et boissons ne se proposent jamais ; tout le reste, si', () => {
  const cards = KINDS.map((kind) => card(kind, { kind, categories: ['light'] })).concat(card('la mienne', { kind: null, categories: ['light'] }));
  for (const section of SECTIONS)
    for (const day of days(30)) {
      const offered = new Set(refs(suggest(cards, { ...tonight, day, section }, ['light'])));
      assert.deepEqual(cards.filter(({ ref }) => !offered.has(ref)).map(({ ref }) => ref), ['pain', 'sauce', 'boisson']);
    }
});

test('R22 ce qui convient au moment passe devant : le genre, et ce qui tient dans le reste du jour', () => {
  const cards = [
    card('dessert', { kind: 'dessert' }), card('lourd', { kcal: 1100 }), card('inconnu', { kcal: null }),
    card('soupe', { kind: 'soupe' }), card('matin', { kind: 'petit-déjeuner' }), card('plat', { kcal: 920 }),
  ];
  const front = (moment: Partial<Moment>, count: number) => refs(suggest(cards, { ...tonight, ...moment }).slice(0, count)).toSorted();
  for (const day of days(20)) {
    assert.deepEqual(front({ day }, 2), ['plat', 'soupe']);
    assert.deepEqual(front({ day, section: 'breakfast' }, 1), ['matin']);
    assert.deepEqual(front({ day, remaining: null }, 4), ['inconnu', 'lourd', 'plat', 'soupe'], 'sans cible, le genre seul');
    assert.deepEqual(front({ day, remaining: -50 }, 4), ['inconnu', 'lourd', 'plat', 'soupe'], 'budget dépassé, l’onglet propose toujours');
  }
  assert.equal(suggest(cards, tonight).length, cards.length, 'le reste suit : une rangée n’est pas vide le matin');
});

test('R22 l’ordre change chaque jour', () => {
  const cards = library(60);
  let before = refs(suggest(cards, { ...tonight, day: addDays(tonight.day, -1) }));
  for (const day of days(400)) {
    const now = refs(suggest(cards, { ...tonight, day }));
    assert.notEqual(now[0], before[0], day);
    const kept = now.slice(0, 5).filter((ref) => before.slice(0, 5).includes(ref));
    assert.ok(kept.length <= 1, `${day} : ${kept.length} des cinq premières étaient là la veille`);
    before = now;
  }
});

test('R22 l’ordre reste le même toute la journée, même si le reste baisse ou si une recette arrive', () => {
  const cards = library(80, (i) => ({ kcal: 200 + 10 * i }));
  const noon = refs(suggest(cards, { ...tonight, section: 'lunch' }));
  assert.deepEqual(refs(suggest(cards, { ...tonight, section: 'lunch' })), noon);
  assert.deepEqual(refs(suggest(cards.toReversed(), { ...tonight, section: 'lunch' })), noon, 'quel que soit l’ordre reçu');
  const fits = (left: number) => refs(suggest(cards, { ...tonight, remaining: left }).filter(({ kcal }) => kcal! <= left));
  const light = new Set(fits(500));
  assert.deepEqual(fits(920).filter((ref) => light.has(ref)), fits(500));
  const more = suggest([...cards, card('recipe:12'), card('mealdb:99999')], { ...tonight, section: 'lunch' });
  assert.deepEqual(refs(more).filter((ref) => noon.includes(ref)), noon);
});

test('R22 toutes les recettes finissent par passer : 300 plats, dix par jour, en moins de quatre mois', () => {
  const cards = library(300);
  const seen = new Set<string>();
  let day = tonight.day;
  let count = 0;
  for (; seen.size < cards.length && count < 365; count++, day = addDays(day, 1))
    for (const ref of refs(suggest(cards, { ...tonight, day }).slice(0, 10))) seen.add(ref);
  assert.equal(seen.size, 300);
  assert.ok(count <= 120, `${count} jours`);
});

test('R7 huit envies, et chaque jour la rangée de l’une d’elles, chacune son tour', () => {
  assert.equal(new Set(MOODS).size, 8);
  assert.deepEqual(new Set(days(8).map(moodOf)), new Set(MOODS));
  assert.equal(moodOf('2026-12-25'), 'protein', 'le jour des maquettes');
  assert.ok(MOODS.includes(moodOf('2020-02-29')), 'une horloge en retard ne casse rien');
});

test('R7 une rangée ne garde que son envie ; avec « Low FODMAP strict », les plats adaptés suivent les autres, avant les desserts (R17)', () => {
  const changes = [{ from: 'Ail', to: null }];
  const some: Partial<RecipeCard>[] = [
    { title: 'dessert adapté', categories: ['protein'], kind: 'dessert', changes },
    { title: 'dessert tel quel', categories: ['protein', 'low_fodmap'], kind: 'dessert' },
    { title: 'plat adapté', categories: ['protein'], changes },
    { title: 'plat tel quel', categories: ['protein', 'low_fodmap'] },
    { title: 'plat protéiné', categories: ['protein'] },
    { title: 'autre' },
  ];
  const cards = library(60, (i) => some[Math.floor(i / 10)]!);
  const row = (day: string, asked: Category[]) => [...new Set(suggest(cards, { ...tonight, day }, asked).map(({ title }) => title))];
  for (const day of days(20)) {
    assert.deepEqual(row(day, ['protein']).toSorted(), ['dessert tel quel', 'plat protéiné', 'plat tel quel']);
    const strict = suggest(cards, { ...tonight, day }, ['protein', 'low_fodmap']);
    const order = ['plat tel quel', 'plat adapté', 'dessert tel quel', 'dessert adapté'];
    assert.deepEqual(strict.map(({ title }) => title), order.flatMap((title) => Array(10).fill(title)), day);
  }
});

test('R7 chaque envie montre l’assiette d’une de ses recettes, pas celle d’une autre tuile tant qu’il y en a assez', () => {
  const cards = library(40, (i) => ({ categories: MOODS.filter((_, m) => m < 7 && (i + m) % 2 === 0) }));
  for (const day of days(20)) {
    const tiles = moodPlates(cards, { ...tonight, day }, false);
    assert.deepEqual(tiles.map(({ mood }) => mood), MOODS);
    for (const { mood, card } of tiles.slice(0, 7)) assert.ok(card!.categories.includes(mood), `${day}, ${mood}`);
    assert.equal(new Set(tiles.slice(0, 7).map(({ card }) => card!.ref)).size, 7, day);
    assert.equal(tiles[7]!.card, undefined, 'aucun dessert : la tuile reste, sans assiette');
  }
  const [only] = library(1, () => ({ categories: ['protein', 'light'] }));
  const shown = moodPlates([only!], tonight, false).filter(({ card }) => card).map(({ mood }) => mood);
  assert.deepEqual(shown, ['protein', 'light'], 'une seule recette sert aux deux');
});

test('R7 R20 « Low FODMAP strict » vaut pour les rangées et les tuiles : ce qui passe d’abord, puis les versions adaptées', () => {
  assert.deepEqual(askedFor('in_season', false), ['in_season']);
  assert.deepEqual(askedFor('in_season', true), ['low_fodmap', 'in_season']);
  assert.deepEqual(askedFor('low_fodmap', true), ['low_fodmap'], 'une seule fois : une carte ne le dit pas deux fois');
  const changes = [{ from: 'Ail', to: null }];
  const cards = [
    card('refusée', { categories: ['protein'] }),
    card('adaptée', { categories: ['protein', 'light'], changes }),
    card('telle quelle', { categories: ['protein', 'low_fodmap'] }),
  ];
  const plates = (strict: boolean) => Object.fromEntries(moodPlates(cards, tonight, strict).map(({ mood, card }) => [mood, card?.ref]));
  assert.equal(plates(true).protein, 'telle quelle');
  assert.equal(plates(true).light, 'adaptée');
  assert.equal(plates(false).light, undefined, 'sans le filtre, une version adaptée ne se montre pas (R17)');
});

test('R7 les fruits et légumes du mois : d’abord ceux qu’une recette proposée emploie, sans en perdre un', () => {
  const dish = (...seasons: (string | null)[]) => ({
    lines: seasons.map((season) => ({
      ...{ name: '', raw: 1, grams: 1, family: null, ingredient: season === '?' ? null : ({ season } as Ingredient) },
      amounts: { kcal: 1, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 },
    })),
  });
  const month = ['Ail', 'Carambole', 'Carotte', 'Kiwi', 'Poireau', 'Banane'];
  assert.deepEqual(usedFirst(month, [dish('Banane', null), dish('?', 'Poireau', 'Tomate')]), ['Poireau', 'Banane', 'Ail', 'Carambole', 'Carotte', 'Kiwi']);
  assert.deepEqual(usedFirst(month, []), month);
});
