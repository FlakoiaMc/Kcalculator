import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { search } from '../core/search.ts';
import type { FoodInput } from '../core/types.ts';
import { CIQUAL_VERSION } from '../db/ciqual-version.ts';
import type { Db } from '../db/db.ts';
import { createFood, deleteFood, updateFood } from '../db/foods.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { writeState } from '../db/state.ts';
import type { WebDatabase } from '../db/web.ts';
import { dismissError, useError } from './errors.ts';
import { foodsNote, foodsNow, startFoods, writeFoods } from './foods.ts';
import { connect } from './live.ts';

let db: Db;
beforeEach(async () => {
  dismissError();
  db = openNode();
  await openSchema(db);
  connect(db);
});

const input = (name: string): FoodInput => ({
  name, basis: 'g', unit: null, kcal: 350, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null,
});
const names = (query: string) => search(query, foodsNow() ?? []).map(({ item }) => item.name);
const unused = () => Promise.reject(new Error('inutile'));
const web = (): WebDatabase => ({ db, storage: 'opfs', openBytes: unused, exportBytes: unused });

test('A9 au lancement, l’index est prêt sans rien télécharger quand la base est à jour', async () => {
  await createFood(db, input('Quinoa maison'));
  await writeState(db, 'ciqual.version', CIQUAL_VERSION);
  await startFoods(web());
  assert.deepEqual(names('quinoa'), ['Quinoa maison']);
  assert.equal(useError.getState().text, undefined);
});

test('A12 un aliment créé se trouve dès la fin de writeFoods, un aliment supprimé ne se trouve plus', async () => {
  const id = await writeFoods((tx) => createFood(tx, input('Galette de sarrasin')));
  assert.deepEqual(names('sarrasin'), ['Galette de sarrasin']);
  await writeFoods((tx) => deleteFood(tx, id));
  assert.deepEqual(names('sarrasin'), []);
});

test('règle 6 avant l’arrivée de Ciqual, une fiche créée se trouve et la recherche dit toujours ce qui manque', async () => {
  await writeFoods((tx) => createFood(tx, input('Galette de sarrasin')));
  assert.deepEqual(names('sarrasin'), ['Galette de sarrasin']);
  assert.match(foodsNote(), /^La base d'aliments se prépare/);
  await writeState(db, 'ciqual.version', CIQUAL_VERSION);
  await startFoods(web());
  assert.equal(foodsNote(), '');
});

test('A9 deux écritures à la suite laissent l’index à jour', async () => {
  await Promise.all([
    writeFoods((tx) => createFood(tx, input('Galette de sarrasin'))),
    writeFoods((tx) => createFood(tx, input('Farine de sarrasin'))),
  ]);
  assert.equal(names('sarrasin').length, 2);
});

test('A8 seuls les libellés changés sont redécoupés, les valeurs suivent toujours', async () => {
  const id = await writeFoods((tx) => createFood(tx, input('Galette de sarrasin')));
  const before = foodsNow()![0]!;
  await writeFoods((tx) => updateFood(tx, id, { ...input('Galette de sarrasin'), kcal: 200 }));
  const after = foodsNow()![0]!;
  assert.equal(after.words, before.words);
  assert.equal(after.item.kcal, 200);
  await writeFoods((tx) => updateFood(tx, id, input('Crêpe de froment')));
  assert.deepEqual([names('sarrasin'), names('froment')], [[], ['Crêpe de froment']]);
});
