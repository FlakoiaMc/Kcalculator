import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';
import type { AiFridge } from '../core/ai.ts';
import { prepare, type Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { foodItems } from '../db/foods.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { applyReference, readReference, type Reference } from '../db/reference.ts';
import { readState } from '../db/state.ts';
import { addPhoto, changeFood, FRIDGE_SCAN, retryPhoto, scanView, setPhoto, startScan, stockItems, type FridgeScan } from '../db/stock.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { connect } from '../ui/live.ts';
import { AiError, type AiReason } from './client.ts';
import { stocked, stockedFood, workFridge, type Tools } from './fridge.ts';

const tables = JSON.parse(readFileSync(new URL('../../public/recettes.json', import.meta.url), 'utf8')) as RecipeTables;
const BOX = { x1: 100, y1: 100, x2: 300, y2: 300 };
const seen = (nom: string, more: Partial<AiFridge['aliments'][number]> = {}): AiFridge['aliments'][number] => ({
  ...{ nom, termes: [], alternatives: [], marque: '', photo: 1, boite: BOX },
  ...more,
});
const answer = (...aliments: AiFridge['aliments']): AiFridge => ({ statut: 'ok', message: '', aliments });
const failure = (reason: AiReason) => new AiError(reason, `raison ${reason}`);
const DAY = '2026-12-25';
const photo = (file: string) => ({ file, width: 1000, height: 1300 });

let reference: Reference;
let foods: Prepared<FoodItem>[];
before(async () => {
  const file = openNode('public/ciqual.sqlite');
  reference = await readReference(file);
  await file.close();
});

let db: Db;
let sent: number[];
let reply: (index: number) => unknown;
let tools: Tools;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  await applyReference(db, reference);
  foods ??= (await foodItems(db)).map((item) => prepare(item)); // les mêmes numéros à chaque fois
  connect(db);
  sent = [];
  tools = {
    ask: async (usage, { photos = [], ...rest }) => {
      assert.deepEqual([usage, rest], ['fridge', {}]);
      sent.push(photos.length);
      const json = await reply(sent.length - 1);
      if (json instanceof Error) throw json;
      return { json, model: 'essai' };
    },
    loadPhoto: async (name) => (name === 'perdue.jpg' ? undefined : new Blob([name])),
    foods: async () => foods,
    tables: async () => tables,
  };
});
const scan = async () => (await readState<FridgeScan>(db, FRIDGE_SCAN))!;
const states = async () => (await scan()).photos.map(({ state }) => state);
const list = async () => new Map((await stockItems(db, 'fridge')).map((item) => [item.name, item]));

test('F2 R23 chaque aliment prend sa base et les calories de sa fiche crue ; sans fiche, « ? »', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  // Le frigo de la maquette, puis ce que la recherche donne d'abord cuit, puis ce qu'aucune fiche ne nomme.
  const said = ['épinard', 'chou rouge', 'poivron rouge', 'tomate', 'laitue', 'orange', 'citron', 'pomme', 'œuf', 'blanc de poulet', 'riz', 'zorglub'];
  reply = () => answer(...said.map((nom) => seen(nom)));
  await workFridge(tools);
  const found = [...(await list()).values()].map(({ name, key, kcal }) => `${name} : ${key}, ${kcal === null ? '?' : Math.round(kcal)}`);
  assert.deepEqual(new Set(found), new Set([
    ...['Épinard : épinard, 33', 'Chou rouge : chou rouge, 26', 'Poivron rouge : poivron, 34', 'Tomate : tomate, 19', 'Laitue : laitue, 15'],
    ...['Orange : orange, 42', 'Citron : citron, 24', 'Pomme : pomme, 54', 'Œuf : œuf, 140', 'Blanc de poulet : poulet, 110', 'Riz : riz, 350'],
    'Zorglub : zorglub, ?',
  ]));
});

test('R23 le nom d’une carte, celui de Ciqual et les noms plus larges de Claude mènent à la même base que les recettes', async () => {
  const base = async (...texts: [string, ...string[]]) => (await stocked(db, tables, texts[0], null, texts)).key;
  assert.deepEqual(await Promise.all([base('Bœuf haché'), base('chocolat'), base('crème fraîche', 'crème'), base('chou-fleur')]), ['bœuf', 'chocolat', 'crème', 'chou fleur']);
  const idOf = async (code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id;
  assert.deepEqual(await stocked(db, tables, 'Epinard', await idOf('20059')), { key: 'épinard', name: 'Épinard', food_id: await idOf('20059') });
  // Son code est celui d'une « sauce à la crème », faute de mieux dans la table : ses mots passent devant.
  assert.equal((await stocked(db, tables, 'crème fraîche', await idOf('19402'), ['crème fraîche', 'crème'])).key, 'crème');
  assert.deepEqual(await stocked(db, null, 'épinard', null), { key: 'epinard', name: 'Épinard', food_id: null }, 'sans la table, son nom');
});

test('F2 R23 sous un autre mot, un aliment sert aux recettes sans prendre les calories d’un voisin', async () => {
  const idOf = async (code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id;
  assert.deepEqual(await stocked(db, tables, 'entrecôte', null), { key: 'bœuf', name: 'Entrecôte', food_id: null });
  assert.deepEqual(await stocked(db, tables, 'salade verte', null), { key: 'laitue', name: 'Salade verte', food_id: null });
  const { raw } = tables.ingredients.find(({ key }) => key === 'salmon')!;
  assert.deepEqual(await stocked(db, tables, 'pavés de saumon', null), { key: 'saumon', name: 'Pavés de saumon', food_id: await idOf(raw) });
});

test('I20 un cadre hors de l’image se borne ; vide ou retourné, il s’ignore, et l’aliment reste dans la liste', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = () =>
    answer(
      seen('tomate', { boite: { x1: -20, y1: 1200, x2: 400, y2: 1500 } }),
      seen('œuf', { boite: { x1: 300, y1: 300, x2: 300, y2: 400 } }),
      seen('citron', { boite: { x1: 300, y1: 300, x2: 100, y2: 100 } }),
    );
  await workFridge(tools);
  assert.deepEqual((await scan()).seen.map(({ box }) => box), [{ x1: 0, y1: 1200, x2: 400, y2: 1300 }, null, null]);
  assert.equal((await list()).size, 3);
});

test('F1 chaque photo part seule, et une photo déjà lue ne repart pas (F8)', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = (index) => answer(seen(index ? 'citron' : 'tomate'));
  await workFridge(tools);
  await addPhoto(db, photo('b.jpg'));
  await workFridge(tools);
  await workFridge(tools);
  assert.deepEqual([sent, [...(await list()).keys()], await states()], [[1, 1], ['Citron', 'Tomate'], ['done', 'done']]);
});

test('F8 réseau perdu : la photo attend, puis reprend à son retour', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = () => failure('offline');
  assert.equal(await workFridge(tools), true);
  assert.deepEqual([await states(), (await scan()).photos[0]!.message], [['waiting'], 'raison offline']);
  reply = () => answer(seen('tomate'));
  assert.equal(await workFridge(tools), false);
  assert.deepEqual([await states(), sent.length], [['done'], 2]);
});

test('F8 la réponse, payée, se range avant de chercher les aliments ; l’appli fermée là ne la redemande pas', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = () => answer(...['tomate', 'citron', 'pomme'].map((nom) => seen(nom)));
  const reading = workFridge(tools);
  let [now] = (await scan()).photos;
  while (now!.state !== 'done' && !now!.answer) [now] = (await scan()).photos;
  assert.deepEqual([now!.state, (now!.answer as AiFridge).aliments.length], ['running', 3]);
  await reading;
  assert.equal((await scan()).photos[0]!.answer, undefined, 'lue, elle ne sert plus');

  await startScan(db, DAY, photo('b.jpg'));
  await setPhoto(db, 'b.jpg', { state: 'running', answer: answer(seen('orange')) }); // ce que laisse l'appli fermée
  await workFridge(tools);
  assert.deepEqual([sent.length, [...(await list()).keys()]], [1, ['Orange']]);
});

test('F2 rien reconnu : le message de Claude, sinon celui de l’appli ; la photo ne repart pas seule', async () => {
  for (const [statut, message, shown] of [
    ['aucun_aliment', 'Je ne vois que des chaussures.', 'Je ne vois que des chaussures.'],
    ['illisible', '', 'Rien reconnu sur cette photo.'],
    ['ok', '', 'Rien reconnu sur cette photo.'],
  ] as const) {
    await startScan(db, DAY, photo('a.jpg'));
    reply = () => ({ statut, message, aliments: [] });
    await workFridge(tools);
    const [only] = (await scan()).photos;
    assert.deepEqual([only!.state, only!.message, only!.again], ['failed', shown, undefined]);
  }
  await workFridge(tools);
  assert.equal(sent.length, 3);
});

test('I3 une réponse avec des calories est refusée ; Claude en panne le dit : la même photo repart quand on le demande', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = () => answer({ ...seen('tomate'), kcal: 18 } as never);
  await workFridge(tools);
  assert.deepEqual((await scan()).photos.map(({ state, message, again, answer }) => [state, message, again, answer]), [
    ['failed', "L'analyse n'a pas abouti.", true, undefined],
  ]);
  reply = () => failure('no_credit');
  await retryPhoto(db, 'a.jpg');
  await workFridge(tools);
  assert.equal((await scan()).photos[0]!.message, 'raison no_credit');
  reply = () => answer(seen('tomate'));
  await retryPhoto(db, 'a.jpg');
  await workFridge(tools);
  assert.deepEqual([await states(), sent.length], [['done'], 3]);
});

test('F8 la photo effacée de l’iPhone n’appelle pas Claude', async () => {
  await startScan(db, DAY, photo('perdue.jpg'));
  await workFridge(tools);
  assert.deepEqual([await states(), sent], [['failed'], []]);
});

test('F1 un nouveau scan pendant la lecture : l’ancienne réponse ne remplit rien, la nouvelle photo suit', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = async (index) => {
    if (index) return answer(seen('citron'));
    await startScan(db, DAY, photo('b.jpg'));
    void workFridge(tools);
    return answer(seen('tomate'));
  };
  await workFridge(tools);
  assert.deepEqual([sent.length, [...(await list()).keys()], await states()], [2, ['Citron'], ['done']]);
});

test('F4 I10 un aliment corrigé se retient : la photo suivante le retrouve seule', async () => {
  await startScan(db, DAY, photo('a.jpg'));
  reply = () => answer(seen('chou blanc'), seen('tomate'));
  await workFridge(tools);
  const fennel = (await db.get<{ id: number }>("SELECT id FROM food WHERE name LIKE 'Fenouil, cru%'"))!.id;
  const [cabbage] = (await scan()).seen;
  await changeFood(db, { place: 'fridge', key: cabbage!.key }, await stockedFood(db, tables, fennel));
  await startScan(db, DAY, photo('b.jpg'));
  await workFridge(tools);
  assert.deepEqual((await scanView(db))!.seen.map(({ key, name, said }) => [key, name, said]), [['fenouil', 'Fenouil', 'chou blanc'], ['tomate', 'Tomate', 'tomate']]);
});
