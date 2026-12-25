import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Dish, DishLine } from './dish.ts';
import { prepare } from './search.ts';
import { feasible, foodOf, isFeasible, missing, type Stock } from './stock.ts';
import type { FoodItem } from './types.ts';

const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
/** Un aliment que la table connaît : son nom à l'écran, et sa base pour le frigo. */
const food = (name: string, base = name.toLowerCase()): DishLine => ({
  name,
  ingredient: {
    ...{ key: base, name, base, raw: '1', served: '1', ml: null, piece: null, measures: {} },
    ...{ cupboard: false, season: null, fodmap: null },
  },
  raw: 100,
  grams: 100,
  family: null,
  amounts: NOTHING,
});
const stranger = (name: string): DishLine => ({ ...food(name), ingredient: null });
const dish = (title: string, ...lines: DishLine[]): Dish => ({ title, minutes: 20, kind: 'plat', lines });
const have = (fridge: string[], cupboard: string[] = []): Stock => ({ fridge: new Set(fridge), cupboard: new Set(cupboard) });

const omelette = dish('Omelette aux épinards', food('Œuf'), food('Épinard'), food('Beurre'), food('Sel'), food('Poivre'));
const soup = dish('Soupe de tomate', food('Tomate'), food('Oignon'), food('Huile d’olive'), food('Eau'), food('Sel'));

test('F5 sel, poivre et eau ne manquent jamais, même frigo et placards vides', () => {
  assert.deepEqual(missing(omelette, have([])), ['Œuf', 'Épinard', 'Beurre']);
  assert.deepEqual(missing(soup, have([])), ['Tomate', 'Oignon', 'Huile d’olive']);
});

test('F5 un aliment des placards ne compte pas comme manquant : avec et sans placards', () => {
  assert.deepEqual(missing(soup, have(['tomate'])), ['Oignon', 'Huile d’olive']);
  assert.deepEqual(missing(soup, have(['tomate'], ['oignon', 'huile d’olive'])), []);
});

test('F6 une base ne compte qu’une fois, sous le premier nom que la recette lui donne', () => {
  const stew = dish('Poulet en deux façons', food('Cuisse de poulet', 'poulet'), food('Riz'), food('Blanc de poulet', 'poulet'));
  assert.deepEqual(missing(stew, have([])), ['Cuisse de poulet', 'Riz']);
  assert.deepEqual(missing(stew, have(['poulet'])), ['Riz']);
});

test('R23 un aliment sans ligne dans la table manque, même si le frigo a une base du même nom', () => {
  assert.deepEqual(missing(dish('Plat du web', stranger('tomate'), food('Riz')), have(['tomate', 'riz'])), ['tomate']);
});

test('F6 rien à acheter, puis une chose, puis deux ; à trois, la recette ne se montre pas', () => {
  const curry = dish('Curry', food('Pois chiche'), food('Lait de coco'), food('Curry'), food('Riz'));
  const bowl = dish('Bol poulet, œuf', food('Poulet'), food('Œuf'));
  const rows = feasible([curry, soup, bowl, omelette], have(['œuf', 'épinard', 'tomate'], ['beurre', 'huile d’olive', 'oignon']));
  assert.deepEqual(rows.map(({ item, missing }) => [item.title, missing.map(({ name }) => name)]), [
    ['Omelette aux épinards', []],
    ['Soupe de tomate', []],
    ['Bol poulet, œuf', ['Poulet']],
  ]);
  const two = feasible([curry, bowl], have(['riz', 'curry']));
  assert.deepEqual(two.map(({ item, missing }) => [item.title, missing.length]), [['Curry', 2], ['Bol poulet, œuf', 2]]);
});

test('F6 à égalité, la recette qui prend le plus d’aliments au frigo passe devant ; sinon, l’ordre reçu reste', () => {
  const [one, two, three] = [['a'], ['a', 'b'], ['a', 'b', 'c']].map((bases) => dish(bases.join(' '), ...bases.map((base) => food(base))));
  const same = dish('a encore', food('a'));
  const order = (stock: Stock) => feasible([one!, same, two!, three!], stock).map(({ item }) => item.title);
  assert.deepEqual(order(have(['a', 'b', 'c'])), ['a b c', 'a b', 'a', 'a encore']);
  assert.deepEqual(order(have(['a'], ['b', 'c'])), ['a', 'a encore', 'a b', 'a b c'], 'les placards ne donnent pas d’avance');
  assert.deepEqual(order(have(['b', 'c'])), ['a b c', 'a b', 'a', 'a encore'], 'une chose manque à toutes');
  assert.deepEqual(order(have(['b', 'c'], ['a'])), ['a b c', 'a b', 'a', 'a encore']);
  const rich = dish('presque', food('b'), food('c'), food('d'));
  assert.deepEqual(feasible([rich, one!], have(['b', 'c'], ['a'])).map(({ item }) => item.title), ['a', 'presque'], 'rien à acheter passe avant tout');
});

test('F6 une ligne dit d’où vient chaque aliment : le frigo, les placards, le marché', () => {
  const [row] = feasible([omelette], have(['œuf', 'beurre'], ['beurre']));
  const names = (lines: DishLine[]) => lines.map(({ name }) => name);
  assert.deepEqual(names(row!.fridge), ['Œuf', 'Beurre'], 'au frigo et au placard : le frigo compte');
  assert.deepEqual(names(row!.cupboard), ['Sel', 'Poivre']);
  assert.deepEqual(names(row!.missing), ['Épinard']);
});

test('F7 dans une version low FODMAP, c’est le remplaçant qui peut manquer, et ce qui est retiré ne manque plus', () => {
  const pasta = dish('Pâtes à l’ail', food('Pâtes'), food('Ail'), food('Huile d’olive'));
  const adapted = { ...pasta, lines: [food('Pâtes sans gluten'), food('Huile d’olive')] };
  const home = have(['pâtes'], ['huile d’olive']);
  assert.deepEqual(missing(pasta, home), ['Ail']);
  assert.deepEqual(missing(adapted, home), ['Pâtes sans gluten']);
  assert.deepEqual(feasible([pasta, adapted], have(['pâtes sans gluten'], ['huile d’olive'])).map(({ item }) => item), [adapted, pasta]);
});

test('F6 le filtre « Faisable avec mon frigo » compte comme la liste : deux choses au plus, un inconnu comme un manque', () => {
  const bases = ['poulet', 'poulet', 'riz', 'sel'];
  assert.equal(isFeasible(bases, have([])), true);
  assert.equal(isFeasible([...bases, 'curry'], have([])), false);
  assert.equal(isFeasible([...bases, 'curry'], have(['riz'])), true);
  assert.equal(isFeasible([...bases, null], have([])), false);
});

const { aliments } = JSON.parse(
  readFileSync(new URL('../../doc/specs/reference/base/cas_recherche.json', import.meta.url), 'utf8'),
) as { aliments: { libelle: string; groupe: string; sous_groupe: string | null }[] };
const foods = aliments.map(({ libelle, groupe, sous_groupe }, id) =>
  prepare<FoodItem>({
    ...{ id, name: libelle, label: libelle, group: groupe, subgroup: sous_groupe, kcal: id },
    ...{ source: 'ciqual', brand: null, basis: 'g', is_favorite: 0, quality_note: null },
  }),
);

test('F2 un aliment vu au frigo prend sa fiche, donc ses calories pour 100 g ; sans correspondance sûre, aucune', () => {
  const seen = (nom: string, more: Partial<Parameters<typeof foodOf>[0]> = {}) =>
    foodOf({ nom, termes: [], alternatives: [], marque: '', ...more }, foods, new Set())?.name ?? null;
  assert.match(seen('tomate')!, /^Tomate/);
  assert.match(seen('œuf')!, /^Oeuf/);
  assert.match(seen('tomate cerise allongée', { termes: ['tomate'] })!, /^Tomate/, 'un terme plus large sauve un nom trop précis');
  assert.equal(seen('zorglub'), null);
  assert.equal(seen('zorglub', { alternatives: ['tomate'] }), null, 'un doute se corrige à la main, il ne se devine pas');
});
