import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { activeFilters, NO_FILTERS, withoutFilter } from '../../core/recipeSearch.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { readState } from '../../db/state.ts';
import type { Db } from '../../db/db.ts';
import { FODMAP_STRICT } from '../library.ts';
import { connect } from '../live.ts';
import { back, goTab, openSheet, push, useNav } from '../nav.ts';
import { clearFilters, filtersNow, openResults, seeResults, setFilters, setQuery, setSort, useChoice } from './choice.ts';

let db: Db;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  connect(db);
  goTab('recipes');
  goTab('home'); // tout s'oublie : l'essai part de rien
  goTab('recipes');
});

/** L'écriture finie, ce que la base garde. */
const kept = async () => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  return readState<boolean>(db, FODMAP_STRICT);
};
const names = () => useNav.getState().layers.map((layer) => (layer.kind === 'screen' ? layer.screen.name : layer.sheet.name));

test('R20 « Low FODMAP strict » vaut tout de suite, sans attendre la base, et un autre filtre touché aussitôt ne le perd pas', async () => {
  setFilters({ ...filtersNow(), categories: ['low_fodmap'] });
  assert.deepEqual(activeFilters(filtersNow()), ['low_fodmap']);
  setFilters({ ...filtersNow(), minutes: 15 });
  assert.deepEqual(activeFilters(filtersNow()), ['low_fodmap', 'minutes']);
  assert.equal(await kept(), true);
  setFilters(withoutFilter(filtersNow(), 'low_fodmap'));
  assert.deepEqual(activeFilters(filtersNow()), ['minutes']);
  assert.equal(await kept(), false);
});

test('R20 l’envie « Low FODMAP » filtre sans allumer « Low FODMAP strict » pour toujours, et ne compte pas double avec lui', async () => {
  openResults({ categories: ['low_fodmap'] });
  setFilters({ ...filtersNow(), minutes: 25 });
  assert.deepEqual(activeFilters(filtersNow()), ['low_fodmap', 'minutes']);
  assert.equal(await kept(), undefined);
  setFilters(withoutFilter(filtersNow(), 'low_fodmap'));
  assert.deepEqual(activeFilters(filtersNow()), ['minutes']);
  assert.equal(await kept(), undefined);

  setFilters({ ...NO_FILTERS, categories: ['low_fodmap'] });
  openResults({ categories: ['low_fodmap'] });
  assert.deepEqual(activeFilters(filtersNow()), ['low_fodmap']);
  setFilters(NO_FILTERS);
  assert.deepEqual(activeFilters(filtersNow()), []);
  assert.equal(await kept(), false);
});

test('R20 la recherche, le tri et les filtres s’oublient en quittant l’onglet, pas en revenant des résultats', () => {
  openResults({ minutes: 40 }, 'poulet');
  setSort('kcal');
  back();
  assert.deepEqual([useChoice.getState().query, useChoice.getState().sort, filtersNow().minutes], ['poulet', 'kcal', 40]);
  goTab('recipes');
  assert.equal(useChoice.getState().query, 'poulet');
  goTab('analysis');
  goTab('recipes');
  assert.deepEqual([useChoice.getState().query, useChoice.getState().sort, filtersNow()], ['', 'relevance', NO_FILTERS]);
});

test('R19 le clavier s’ouvre depuis le champ de l’onglet, pas avec une envie, un aliment ou « Voir 12 recettes »', () => {
  const typing = () => useChoice.getState().typing;
  openResults();
  assert.equal(typing(), true);
  for (const open of [() => openResults({ categories: ['protein'] }), () => openResults({}, 'kiwi'), () => (openSheet({ name: 'filters' }), seeResults())]) {
    goTab('recipes');
    open();
    assert.equal(typing(), false);
  }
});

test('R20 « Voir 12 recettes » ouvre les résultats, ou y revient sans les empiler', () => {
  openSheet({ name: 'filters' });
  seeResults();
  assert.deepEqual(names(), ['results']);
  setQuery('poulet');
  openSheet({ name: 'filters' });
  seeResults();
  assert.deepEqual([names(), useChoice.getState().query], [['results'], 'poulet']);
  goTab('recipes');
  openSheet({ name: 'filters' });
  seeResults();
  assert.deepEqual([names(), useChoice.getState().query], [['results'], ''], 'de l’onglet, qui ne montre aucun texte, une recherche neuve');
  goTab('recipes');
  push({ name: 'feasible' });
  openSheet({ name: 'filters' });
  seeResults();
  assert.deepEqual(names(), ['feasible'], 'la même feuille, depuis le frigo (F7)');
});

test('R20 « Enlever les filtres » garde « Low FODMAP strict », sauf s’il reste seul', async () => {
  setFilters({ ...NO_FILTERS, categories: ['low_fodmap', 'protein'], minutes: 15 });
  clearFilters();
  assert.deepEqual(activeFilters(filtersNow()), ['low_fodmap']);
  clearFilters();
  assert.deepEqual(activeFilters(filtersNow()), []);
  assert.equal(await kept(), false);
});

test('R22 les résultats s’ouvrent dans l’onglet Recettes, d’où qu’on vienne', () => {
  goTab('home');
  setQuery('reste d’une autre fois');
  openResults({ fits: true, kinds: ['plat'] });
  assert.deepEqual([useNav.getState().tab, names(), useChoice.getState().query], ['recipes', ['results'], '']);
  assert.deepEqual(activeFilters(filtersNow()), ['fits', 'kinds']);
});
