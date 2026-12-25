import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { letterAnswer, LIBRARY_SIZE } from '../../e2e/bibliotheque.ts';
import type { Category } from '../core/dish.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { applyReference, readReference } from '../db/reference.ts';
import { writeState } from '../db/state.ts';
import { writeFoods } from './foods.ts';
import { FODMAP_CHOICES, libraryNow, loadLibrary, readLibrary } from './library.ts';
import { connect, refresh, write } from './live.ts';

/** La bibliothèque en mémoire (D16), quand la table d'aliments change sous elle (A7) : la première ouverture après une mise à jour. */
const reference = await readReference(openNode('public/ciqual.sqlite'));
const db = openNode();
await openSchema(db);
// Celle de la première version : les mêmes aliments, sans leur famille.
await applyReference(db, { ...reference, version: 'celle de la V1', foods: reference.foods.map((food) => ({ ...food, family: null })) });
connect(db);
await writeFoods(async () => {}); // l'index lu, comme au lancement

/** Vingt-cinq lettres sur l'iPhone ; la dernière arrive quand l'essai le dit. */
let release = () => {};
const arrival = new Promise<void>((resolve) => (release = resolve));
const answer = (address: string) => new Response(JSON.stringify(letterAnswer(address.at(-1)!)), { headers: { 'read-at': `${Date.now()}` } });
const cache = { match: async (address: string) => (address.endsWith('f=x') ? undefined : answer(address)), put: async () => {} };
Object.assign(globalThis, { caches: { open: async () => cache }, window: new EventTarget(), document: new EventTarget() });
mock.method(globalThis, 'fetch', async (address: string) => {
  if (address === 'recettes.json') return new Response(readFileSync('public/recettes.json'));
  await arrival;
  return answer(address);
});
/** À zéro, un calcul se fait d'un bloc ; à 30 ms par regard, il rend la main à chaque recette, comme sur un iPhone lent. */
let [clock, pace] = [0, 0];
mock.method(performance, 'now', () => (clock += pace));

const count = (category: Category) => libraryNow().dishes.filter(({ categories }) => categories.includes(category)).length;
const counts = () => [count('fish'), count('vegetarian'), count('low_fodmap')];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('A7 R8 R15 la table recopiée pendant que les lettres arrivent : à la dernière, chaque recette a ses catégories ; un choix fait pendant le calcul compte aussi', async () => {
  await readLibrary();
  assert.deepEqual([libraryNow().letters, ...counts()], [25, 0, 0, 2], 'celle d’avant sert en attendant : sans famille, ni poisson, ni végétarien');
  const { dishes } = libraryNow();
  const loading = loadLibrary();
  await applyReference(db, reference);
  refresh();
  await wait(100);
  assert.equal(libraryNow().dishes, dishes, 'rien ne se refait avant la dernière lettre');
  pace = 30;
  release();
  await wait(20); // le calcul est en route
  await write((tx) => writeState(tx, FODMAP_CHOICES, { riz: false }));
  await loading;
  for (let i = 0; i < 300 && counts().join() !== '4,9,1'; i++) await wait(10);
  assert.deepEqual([libraryNow().state, libraryNow().dishes.length, ...counts()], ['ready', LIBRARY_SIZE, 4, 9, 1]);
});

test('D16 A7 la table déjà à jour : relire les écrans ne recalcule rien', async () => {
  pace = 0;
  const { dishes } = libraryNow();
  refresh();
  await wait(200);
  assert.equal(libraryNow().dishes, dishes);
});
