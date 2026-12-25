import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Db } from './db.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { readState } from './state.ts';
import {
  addPhoto, changeFood, fillCupboards, FRIDGE_SCAN, nextPhoto, putBack, putInStock, saveSeen, scanView, setPhoto, startScan, stillGood, stockItems, stockNow,
  takeAway, type FridgeScan, type Seen, type StockItem,
} from './stock.ts';

const [MONDAY, SUNDAY] = ['2026-12-21', '2026-12-27'];
const photo = (file: string) => ({ file, width: 1000, height: 1300 });
const BOX = { x1: 10, y1: 10, x2: 200, y2: 200 };
const saw = (key: string, name = key, more: Partial<Seen> = {}): Omit<Seen, 'photo'> => ({
  ...{ key, name, food_id: null, box: BOX, said: name, brand: '', others: [] },
  ...more,
});
const row = (place: StockItem['place'], key: string): StockItem => ({ place, key, name: key, food_id: null, seen_on: place === 'fridge' ? MONDAY : null });

let db: Db;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (id, source, source_code, name, kcal) VALUES
    (1, 'ciqual', '20385', 'Tomate, crue', 18), (2, 'ciqual', '20172', 'Tomate cerise, crue', 29), (3, 'ciqual', '20059', 'Courgette, crue', 16)`);
});
const names = async (place: StockItem['place'] = 'fridge') => (await stockItems(db, place)).map(({ name }) => name);
const scan = async () => (await readState<FridgeScan>(db, FRIDGE_SCAN))!;

test('F5 les placards se remplissent une fois : une base une fois, sans sel, poivre ni eau ; vidés, ils le restent', async () => {
  const table = [
    ...['riz', 'riz', 'épices à chili', 'sel', 'poivre', 'eau'].map((base) => ({ base, cupboard: true })),
    { base: 'tomate', cupboard: false },
  ];
  await putInStock(db, [{ ...row('cupboard', 'riz'), name: 'Mon riz' }]);
  assert.equal(await fillCupboards(db, table), true);
  assert.deepEqual(await names('cupboard'), ['Épices à chili', 'Mon riz'].sort());
  for (const key of ['riz', 'épices à chili']) await takeAway(db, { place: 'cupboard', key });
  assert.equal(await fillCupboards(db, table), false);
  assert.deepEqual(await names('cupboard'), []);
});

test('F1 F4 la première réponse d’un scan remplace l’ancien frigo, pas les placards ; la suite complète la liste', async () => {
  await putInStock(db, [row('fridge', 'lait'), row('fridge', 'tomate'), row('cupboard', 'riz')]);
  await startScan(db, SUNDAY, photo('a.jpg'));
  await putInStock(db, [row('fridge', 'beurre')]); // ajouté à la main en attendant
  assert.deepEqual(await names(), ['beurre', 'lait', 'tomate'], 'tant que Claude n’a pas répondu, rien ne part');
  await saveSeen(db, 'a.jpg', [saw('tomate', 'Tomate', { food_id: 1 })]);
  assert.deepEqual(await names(), ['beurre', 'Tomate']);
  await addPhoto(db, photo('b.jpg'));
  await saveSeen(db, 'b.jpg', [saw('œuf', 'Œuf')]);
  assert.deepEqual((await names()).sort(), ['Tomate', 'beurre', 'Œuf']);
  assert.deepEqual([...(await stockNow(db)).cupboard], ['riz']);
  assert.deepEqual((await scan()).seen.map(({ key, photo }) => [key, photo]), [['tomate', 0], ['œuf', 1]]);
});

test('F4 un scan où rien n’est reconnu laisse le frigo tel qu’il était', async () => {
  await putInStock(db, [row('fridge', 'lait')]);
  await startScan(db, SUNDAY, photo('floue.jpg'));
  await setPhoto(db, 'floue.jpg', { state: 'failed', message: 'Trop sombre.' });
  assert.deepEqual(await names(), ['lait']);
  await addPhoto(db, photo('nette.jpg'), 0); // « Reprendre une photo »
  assert.deepEqual((await scan()).photos.map(({ file, state }) => [file, state]), [['nette.jpg', 'waiting']]);
  await saveSeen(db, 'nette.jpg', [saw('œuf', 'Œuf')]);
  assert.deepEqual(await names(), ['Œuf']);
});

test('F1 quatre photos au plus ; une réponse que plus personne n’attend ne change rien', async () => {
  await startScan(db, SUNDAY, photo('1.jpg'));
  for (const file of ['2.jpg', '3.jpg', '4.jpg', '5.jpg']) await addPhoto(db, photo(file));
  assert.equal((await scan()).photos.length, 4);
  await startScan(db, SUNDAY, photo('autre.jpg'));
  assert.equal(await saveSeen(db, '1.jpg', [saw('tomate')]), false);
  assert.deepEqual([await names(), (await scan()).seen], [[], []]);
});

test('F8 la photo laissée en route se relit, celle déjà lue non', async () => {
  await startScan(db, SUNDAY, photo('a.jpg'));
  await saveSeen(db, 'a.jpg', [saw('tomate')]);
  assert.equal(await nextPhoto(db), undefined);
  await addPhoto(db, photo('b.jpg'));
  await setPhoto(db, 'b.jpg', { state: 'running' });
  assert.equal((await nextPhoto(db))!.file, 'b.jpg');
});

test('F2 les calories viennent de la fiche ; sans fiche, inconnues', async () => {
  await startScan(db, SUNDAY, photo('a.jpg'));
  await saveSeen(db, 'a.jpg', [saw('tomate', 'Tomate', { food_id: 1 }), saw('kimchi', 'Kimchi')]);
  assert.deepEqual((await stockItems(db, 'fridge')).map(({ name, kcal, basis }) => [name, kcal, basis]), [['Kimchi', null, null], ['Tomate', 18, 'g']]);
  assert.deepEqual((await scanView(db))!.seen.map(({ name, kcal }) => [name, kcal]), [['Tomate', 18], ['Kimchi', null]]);
});

test('F4 deux variétés font une ligne, au nom de leur base ; retirer l’une laisse l’autre, « Annuler » rend tout', async () => {
  await startScan(db, SUNDAY, photo('a.jpg'));
  await saveSeen(db, 'a.jpg', [saw('tomate', 'Tomate cœur de bœuf', { food_id: 1 }), saw('tomate', 'Tomate cerise', { food_id: 2 }), saw('œuf', 'Œuf')]);
  assert.deepEqual(await names(), ['Tomate', 'Œuf']);
  const taken = (await takeAway(db, { place: 'fridge', key: 'tomate', rank: 0 }))!;
  assert.deepEqual([await names(), (await scan()).seen.length], [['Tomate cerise', 'Œuf'], 2]);
  await putBack(db, taken);
  assert.deepEqual([await names(), (await scan()).seen.length], [['Tomate', 'Œuf'], 3]);
  const all = (await takeAway(db, { place: 'fridge', key: 'tomate' }))!;
  assert.deepEqual([await names(), all.seen.length, (await scan()).seen.map(({ key }) => key)], [['Œuf'], 2, ['œuf']]);
  assert.equal(await takeAway(db, { place: 'fridge', key: 'tomate' }), undefined);
});

test('F4 I10 corriger change le cadre et la ligne, et retient ce que Claude avait dit', async () => {
  const courgette = { key: 'courgette', name: 'Courgette', food_id: 3 };
  await startScan(db, SUNDAY, photo('a.jpg'));
  await saveSeen(db, 'a.jpg', [saw('concombre', 'Concombre', { said: 'Concombre  lisse', brand: 'Bio' }), saw('œuf', 'Œuf')]);
  await changeFood(db, { place: 'fridge', key: 'concombre' }, courgette);
  assert.deepEqual(await names(), ['Courgette', 'Œuf']);
  assert.deepEqual((await scan()).seen.map(({ name, said }) => [name, said]), [['Courgette', 'Concombre  lisse'], ['Œuf', 'Œuf']]);
  assert.deepEqual(await db.all('SELECT * FROM food_match'), [{ name_key: 'concombre lisse', state: 'inconnu', brand: 'bio', food_id: 3 }]);
});

test('F4 un aliment ajouté à la main se corrige aussi, sans rien retenir', async () => {
  await putInStock(db, [row('fridge', 'lait')]);
  await changeFood(db, { place: 'fridge', key: 'lait' }, { key: 'courgette', name: 'Courgette', food_id: 3 });
  const [item] = await stockItems(db, 'fridge');
  assert.deepEqual([item!.name, item!.seen_on, await db.all('SELECT * FROM food_match')], ['Courgette', MONDAY, []]);
});

test('F4 « Toujours bon ? » : tout est vu à ce jour, les placards n’ont pas de date', async () => {
  await putInStock(db, [row('fridge', 'lait'), row('cupboard', 'riz')]);
  await stillGood(db, SUNDAY);
  assert.deepEqual([(await stockItems(db, 'fridge'))[0]!.seen_on, (await stockItems(db, 'cupboard'))[0]!.seen_on], [SUNDAY, null]);
});
