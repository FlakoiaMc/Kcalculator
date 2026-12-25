import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { addDays } from './day.ts';
import { type Marker, type MarkerKey, markers } from './diet.ts';
import type { Family } from './family.ts';
import { type Hint, type HintCard, hints, pick } from './hints.ts';

const WEEK = Array.from({ length: 7 }, (_, i) => addDays('2026-12-18', i));
const NINE = markers({ span: 7, days: WEEK, eaten: [] });
/** Les neuf repères, atteints sauf ceux-ci, manqués à cette valeur. */
const after = (missed: Partial<Record<MarkerKey, number>>): Marker[] =>
  NINE.map((one) => (missed[one.key] === undefined ? { ...one, reached: true } : { ...one, value: missed[one.key]!, reached: false }));
const plain = (text: string) => text.replace(/\s/g, ' ');
const ask = (missed: Partial<Record<MarkerKey, number>>, change: { budget?: number | null; strict?: boolean } = {}) =>
  hints(after(missed), { budget: 1800, strict: false, ...change });
const first = (missed: Partial<Record<MarkerKey, number>>, change?: { budget?: number | null; strict?: boolean }): Hint => ask(missed, change)[0]!;
const said = (missed: Partial<Record<MarkerKey, number>>) => ask(missed).map(({ text }) => plain(text));

const card = (grams: HintCard['grams'], change: Partial<HintCard> = {}): HintCard => ({ kind: 'plat', kcal: 500, categories: [], grams, ...change });
const curry = card({ legume: 150, vegetable: 100 });

test('S23 fruits 1,6 sur 2, légumes secs 1 sur 2 : légumes secs d’abord, puis fruits', () => {
  assert.deepEqual(said({ fruit: 1.6, legume: 1 }), ['Légumes secs : + 1 repas', 'Fruits : + 1 par jour']);
});

test('S23 des repas aux pistes : les repères manqués de la semaine, et rien d’autre', () => {
  const ate = (family: Family, grams: number, days = WEEK, kcal = 120) =>
    days.map((day) => ({ day, section: 'lunch' as const, family, grams, kcal, protein: 10, fat: 5 }));
  const eaten = [
    ...[ate('vegetable', 240), ate('fruit', 128), ate('legume', 100, WEEK.slice(0, 1)), ate('whole_grain', 80), ate('nut', 15)],
    ...[ate('fish', 120, WEEK.slice(0, 2)), ate('olive_oil', 10), ate('red_meat', 60)],
  ].flat();
  const found = hints(markers({ span: 7, days: WEEK, eaten }), { budget: 1961, strict: false });
  assert.deepEqual(found.map(({ text }) => plain(text)), ['Légumes secs : + 1 repas', 'Fruits : + 1 par jour']);
});

test('S23 deux pistes au plus, les repères manqués de plus loin, en part du repère', () => {
  const order = (missed: Partial<Record<MarkerKey, number>>) => ask(missed).map(({ key }) => key);
  // 0,6 du repère, 0,5, puis 0,33 ; 250 g de viande en trop pèsent 0,5, pas 250.
  assert.deepEqual(order({ vegetable: 2, legume: 1, nut: 1.2 }), ['nut', 'legume']);
  assert.deepEqual(order({ red_meat: 750, whole_grain: 0.4, fish: 1.4 }), ['whole_grain', 'red_meat']);
  assert.deepEqual(order({ cold_cuts: 450, legume: 0 }), ['cold_cuts', 'legume']);
  assert.deepEqual(order({ fish: 1, legume: 1, fruit: 1 }), ['fruit', 'legume']); // à égalité, l'ordre du tableau
});

test('S23 à qui ne mange ni viande ni poisson, le poisson ne se propose pas : la piste suivante prend sa place', () => {
  const missed = after({ fish: 0, legume: 1, fruit: 1.6 });
  const keys = (vegetarian: boolean) => hints(missed, { budget: 1800, strict: false, vegetarian }).map(({ key }) => key);
  assert.deepEqual(keys(false), ['fish', 'legume']);
  assert.deepEqual(keys(true), ['legume', 'fruit']);
});

test('S23 rien à dire, pas de piste : tout est atteint, ou ne se juge pas', () => {
  assert.deepEqual(ask({}), []);
  const unsure = NINE.map((one) => ({ ...one, reached: null }));
  assert.deepEqual(hints(unsure, { budget: 1800, strict: false }), []);
});

test('S23 ce qui changerait : de quoi atteindre le repère, en portions entières', () => {
  assert.deepEqual(said({ vegetable: 1.9, whole_grain: 0.9 }), ['Légumes : + 2 par jour', 'Céréales complètes : + 1 par jour']);
  assert.deepEqual(said({ nut: 0, fish: 0.9 }), ['Fruits à coque : + 3 poignées', 'Poisson : + 2 repas']);
  assert.deepEqual(said({ nut: 2.6 }), ['Fruits à coque : + 1 poignée']);
});

test('S23 jamais une piste qui fait sauter un repas ou manger moins : ce qui dépasse se remplace', () => {
  assert.deepEqual(said({ red_meat: 680, cold_cuts: 200 }), ['Viande rouge : 180 g à remplacer', 'Charcuterie : 50 g à remplacer']);
  assert.deepEqual(said({ olive_oil: 40 }), ["Huile d'olive : à la place d'une autre graisse"]); // ni une graisse de plus
  for (const { key, most, goal } of NINE) {
    const { text, brings, food } = first({ [key]: most ? 3 * goal : 0 });
    assert.doesNotMatch(text, /[-−]|moins|sans|sauter|éviter/, key);
    assert.ok(Object.keys(brings).length && food.grams > 0, key);
  }
});

test('S23 la recette apporte la famille qui manque, une portion au moins', () => {
  const legumes = first({ legume: 1 });
  assert.equal(pick([card({ vegetable: 300 }), card({ legume: 74 }), curry], legumes), curry);
  assert.equal(pick([card({ vegetable: 300 }), card({ legume: 74 })], legumes), null);
  assert.equal(pick([], legumes), null);
});

test('S23 d’un tiers du budget au plus ; des calories inconnues ne passent pas ; sans cible, pas de plafond', () => {
  const of = (kcal: number | null) => card({ legume: 150 }, { kcal });
  const fits = (kcal: number | null, budget: number | null) => pick([of(kcal)], first({ legume: 1 }, { budget })) !== null;
  assert.deepEqual([fits(600, 1800), fits(601, 1800), fits(null, 1800)], [true, false, false]);
  assert.deepEqual([fits(1200, null), fits(null, null)], [true, false]);
});

test('S23 de saison d’abord, sinon la première de la liste, et pas deux fois la même', () => {
  const legumes = first({ legume: 1 });
  const winter = card({ legume: 100 }, { categories: ['in_season'] });
  assert.equal(pick([curry, winter], legumes), winter);
  assert.equal(pick([curry, card({ legume: 90 })], legumes), curry);
  assert.equal(pick([curry, winter], legumes, winter), curry);
  assert.equal(pick([winter], legumes, winter), null);
});

test('S23 « Low FODMAP strict » allumé : seulement une recette qui l’est ; éteint : toutes', () => {
  const salad = card({ fish: 100 }, { categories: ['low_fodmap'] });
  const winter = card({ fish: 100 }, { categories: ['in_season'] });
  assert.equal(pick([winter, salad], first({ fish: 1 }, { strict: true })), salad);
  assert.equal(pick([winter], first({ fish: 1 }, { strict: true })), null);
  assert.equal(pick([winter, salad], first({ fish: 1 })), winter);
});

test('S23 pour un repère à ne pas dépasser : poisson, volaille ou légumes secs, sans viande rouge ni charcuterie', () => {
  for (const key of ['red_meat', 'cold_cuts'] as const) {
    const instead = first({ [key]: 900 });
    for (const good of [card({ fish: 50 }), card({ poultry: 50 }), curry]) assert.equal(pick([good], instead), good);
    const bad = [card({ vegetable: 400 }), card({ legume: 200, cold_cuts: 40 }), card({ poultry: 100, red_meat: 30 }), card({ egg: 120 })];
    assert.equal(pick(bad, instead), null);
  }
});

test('S23 la recette d’une piste ne dépasse pas davantage un autre repère', () => {
  const chili = card({ legume: 120, red_meat: 120 });
  assert.equal(pick([chili, curry], first({ legume: 0 })), chili);
  assert.equal(pick([chili, curry], first({ legume: 0, red_meat: 700 })), curry);
  const butter = card({ olive_oil: 10, other_fat: 20 });
  const greek = card({ olive_oil: 10 });
  assert.equal(pick([butter, greek], first({ olive_oil: 20 })), greek);
});

test('S23 R22 ni pain, ni sauce, ni boisson : ils se cherchent, ils ne se proposent pas', () => {
  const kinds = (['pain', 'sauce', 'boisson'] as const).map((kind) => card({ fruit: 200, legume: 200 }, { kind }));
  assert.equal(pick(kinds, first({ fruit: 1 })), null);
  assert.ok(pick([card({ fruit: 200 }, { kind: 'dessert' })], first({ fruit: 1 })));
  assert.ok(pick([card({ fruit: 200 }, { kind: null })], first({ fruit: 1 }))); // une des miennes
});

/** Le nom de l'aliment de repli dans fodmap.csv. */
const LISTED: Record<string, string> = {
  ...{ Carotte: 'carotte', Orange: 'orange', 'Pois chiches en boîte, rincés': 'pois chiche en boîte, rincé', Quinoa: 'quinoa', Noix: 'noix' },
  ...{ Sardines: 'sardine', "Huile d'olive": 'huile', Poulet: 'poulet' },
};

test('S23 sans recette possible, un aliment : admis par le low FODMAP strict quand il est allumé, plafond compris', () => {
  const rules = new Map(
    readFileSync('doc/specs/v2/reference/fodmap.csv', 'utf8')
      .split(/\r?\n/)
      .map((row) => row.split(';'))
      .map(([name = '', status, cap]) => [name, status === 'oui' ? Infinity : status === 'plafond' ? Number(cap) : 0]),
  );
  for (const { key, most, goal } of NINE) {
    const { name, grams } = first({ [key]: most ? 3 * goal : 0 }, { strict: true }).food;
    assert.ok(grams <= rules.get(LISTED[name]!)!, `${key} : ${name}, ${grams} g`);
  }
  assert.equal(first({ legume: 1 }).food.name, 'Lentilles');
});

test('S23 l’aliment proposé est un ingrédient de la bibliothèque : le toucher trouve des recettes', () => {
  const { ingredients } = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as { ingredients: { name: string }[] };
  const known = new Set(ingredients.map(({ name }) => name));
  for (const { key, most, goal } of NINE)
    for (const strict of [true, false]) {
      const { name } = first({ [key]: most ? 3 * goal : 0 }, { strict }).food;
      assert.ok(known.has(name.split(',')[0]!), `${key} : ${name}`);
    }
});

test('S23 l’aliment proposé a sa fiche dans la table Ciqual', () => {
  const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
  const sheet = (code: string) => (db.prepare('SELECT name FROM food WHERE code = ?').get(code)?.name as string | undefined) ?? '';
  const names = [true, false].flatMap((strict) =>
    NINE.map(({ key, most, goal }) => first({ [key]: most ? 3 * goal : 0 }, { strict }).food).map(({ name, code }) => [name, sheet(code)] as const),
  );
  for (const [name, found] of names) assert.ok(found.startsWith(name.split(' ')[0]!.replace(/s$/, '')), `${name} : ${found}`);
  db.close();
});
