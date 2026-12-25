import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_FILTERS, type FilterKey, type Filters } from '../../../core/recipeSearch.ts';
import { changesText, chipText, recipesText, withoutText } from './words.ts';

/** Les espaces insécables se lisent comme les autres. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');
const chip = (key: FilterKey, filters: Partial<Filters> = {}, remaining: number | null = 920) =>
  plain(chipText(key, { ...NO_FILTERS, ...filters }, remaining));

test('R20 la puce d’un filtre dit ce qu’il laisse passer', () => {
  assert.equal(chip('low_fodmap'), 'Low FODMAP');
  assert.equal(chip('minutes', { minutes: 40 }), '40 min au plus');
  assert.equal(chip('fits', { fits: true }), '920 kcal au plus');
  assert.equal(chip('fits', { fits: true }, 1240.4), '1 240 kcal au plus');
  assert.equal(chip('feasible', { feasible: true }), 'Faisable avec mon frigo');
  assert.equal(chip('kinds', { kinds: ['plat', 'soupe', 'salade', 'entrée'] }), 'Plat, soupe, salade…');
  assert.equal(chip('kinds', { kinds: ['petit-déjeuner'] }), 'Petit-déjeuner');
});

test('R20 budget dépassé, rien ne tient dans « 0 kcal au plus » ; sans cible, le filtre garde son nom', () => {
  assert.equal(chip('fits', { fits: true }, -120), '0 kcal au plus');
  assert.equal(chip('fits', { fits: true }, null), "Tient dans ce qu'il me reste");
});

test('R20 le filtre qui bloque se nomme : « Sans “15 min” : 8 recettes »', () => {
  const says = (filter: FilterKey, count: number) => plain(withoutText({ filter, count }, { ...NO_FILTERS, minutes: 15 }, 920));
  assert.equal(says('minutes', 8), 'Sans “15 min” : 8 recettes');
  assert.equal(says('fits', 1), 'Sans “920 kcal” : 1 recette');
  assert.equal(says('protein', 12), 'Sans “Protéiné” : 12 recettes');
});

test('R19 un compte se dit au pluriel dès deux', () => {
  assert.deepEqual([0, 1, 2, 1234].map(recipesText).map(plain), ['0 recette', '1 recette', '2 recettes', '1 234 recettes']);
});

test('R17 la carte d’une version low FODMAP dit ce qui change', () => {
  const says = (...changes: [from: string, to: string | null][]) => plain(changesText(changes.map(([from, to]) => ({ from, to }))));
  assert.equal(says(['Ail', null]), 'Sans ail');
  assert.equal(says(['Ail', null], ['Miel', "Sirop d'érable"]), "Sans ail ; sirop d'érable au lieu de miel");
  assert.equal(says(['Oignon', null], ['Lait demi-écrémé', 'Lait sans lactose'], ['Ail', null]), 'Sans oignon ni ail ; lait sans lactose', 'le même aliment n’a pas à se dire deux fois');
  assert.equal(says(['Chapelure', 'Pain sans gluten']), 'Pain sans gluten au lieu de chapelure');
  assert.equal(says(['Poivron rouge', 'Poivron vert']), 'Poivron vert au lieu de poivron rouge');
  assert.equal(says(['Sauce aliños, ail et oignon', null], ['Yaourt, brassé', 'Yaourt sans lactose']), 'Sans sauce aliños ; yaourt sans lactose', 'une précision après la virgule ne se lit pas ici');
  assert.equal(says(['Oignon nouveau', 'Ciboulette']), "Ciboulette au lieu d'oignon nouveau");
});
