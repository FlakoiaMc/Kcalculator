import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, mock, test } from 'node:test';
import { createFood } from '../db/foods.ts';
import type { Db } from '../db/db.ts';
import { createEntry, dayView } from '../db/journal.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { smallPack } from '../db/pack.fixture.ts';
import { addPending, pendingCodes } from '../db/products.ts';
import type { WebDatabase } from '../db/web.ts';
import { setDatabase } from '../ui/database.ts';
import { foodsNow } from '../ui/foods.ts';
import { connect } from '../ui/live.ts';
import { toast, undoToast, useToast } from '../ui/toast.ts';
import { OffError } from './client.ts';
import { completePending, lookup } from './lookup.ts';

const answer = readFileSync(new URL('fixtures/biscuit.json', import.meta.url), 'utf8');
const DAY = '2026-12-24';
let db: Db;
let calls: string[];
let respond: (code: string) => Response;
let now = Date.now();
mock.method(Date, 'now', () => now);
mock.method(globalThis, 'fetch', async (url: string) => {
  const code = url.match(/product\/(\d+)/)![1]!;
  calls.push(code);
  return respond(code);
});
const offline = () => {
  throw new TypeError('Failed to fetch');
};
const unknown = () => new Response('', { status: 404 });

beforeEach(async () => {
  undoToast();
  db = openNode();
  await openSchema(db);
  connect(db);
  calls = [];
  now += 61_000;
  respond = () => new Response(answer);
});
// Un code n'est cherché qu'une fois par lancement : à chaque essai les siens.
let next = 3_000_000_000_000;
const newCode = () => String(next++);
const wait = async (code: string) => addPending(db, await createEntry(db, { day: DAY, time: '12:00' }), code);
const unknownLines = async () => (await dayView(db, DAY)).total!.kcal_unknown;

test('P3 dans l’ordre : aliment personnel, produit déjà lu, Open Food Facts ; un produit lu se cherche sans réseau', async () => {
  const code = newCode();
  const read = await lookup(code);
  assert.ok(read.found === 'food');
  assert.deepEqual(foodsNow()!.map(({ item }) => item.label), ['Sésame, Gerblé']);
  respond = offline;
  assert.deepEqual(await lookup(code), read);
  const mine = await createFood(db, {
    ...{ name: 'À moi', basis: 'g', unit: null, kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, sugars: null, salt: null },
  });
  await db.run('UPDATE food SET source_code = ? WHERE id = ?', [code, mine]);
  assert.deepEqual(await lookup(code), { found: 'food', foodId: mine });
  assert.deepEqual(calls, [code]);
});

test('P2 un code de magasin ne part pas, sauf s’il est déjà connu', async () => {
  assert.deepEqual(await lookup('2123456012345'), { found: 'store' });
  assert.deepEqual(calls, []);
});

test('P3 inconnu, hors ligne ou en panne, trop de recherches', async () => {
  respond = unknown;
  const missing = newCode();
  assert.deepEqual(await lookup(missing), { found: 'unknown' });
  await wait(missing); // « Plus tard » (P7)
  await completePending();
  assert.deepEqual(calls, [missing]);
  respond = offline;
  assert.deepEqual(await lookup(newCode()), { found: 'offline' });
  respond = () => new Response('', { status: 500 });
  assert.deepEqual(await lookup(newCode()), { found: 'offline' });
  respond = () => new Response('', { status: 429, headers: { 'retry-after': '20' } });
  await assert.rejects(lookup(newCode()), (error) => error instanceof OffError && error.retryIn === 20);
});

test('P8 un produit retrouvé à la main remplit aussi les lignes qui l’attendaient', async () => {
  const code = newCode();
  await wait(code);
  await lookup(code);
  assert.equal(await unknownLines(), 0);
});

test('P8 la file remplit les lignes et l’annonce une fois', async () => {
  const codes = [newCode(), newCode()];
  for (const code of [...codes, codes[0]!]) await wait(code);
  await completePending();
  assert.deepEqual(calls, codes);
  assert.equal(await unknownLines(), 0);
  assert.equal(useToast.getState().current?.text, '2 produits complétés');
});

test('P8 la file n’efface pas une annonce qu’on peut encore annuler', async () => {
  await wait(newCode());
  toast('Entrée supprimée.', async () => {});
  await completePending();
  assert.equal(useToast.getState().current?.text, 'Entrée supprimée.');
  undoToast();
  assert.equal(useToast.getState().current?.text, '1 produit complété');
});

test('P8 un code inconnu ou en panne n’est cherché qu’une fois par lancement, sans rien dire', async () => {
  const [missing, broken] = [newCode(), newCode()];
  await wait(missing);
  await wait(broken);
  respond = (code) => (code === missing ? unknown() : new Response('', { status: 500 }));
  await completePending();
  await completePending();
  assert.deepEqual(calls, [missing, broken]);
  assert.equal(useToast.getState().current, undefined);
  // Créé entre-temps d'après l'emballage (P7), il se remplit sans appel.
  await db.run("INSERT INTO food (source, source_code, name, kcal) VALUES ('personal', ?, 'Créé', 100)", [missing]);
  await completePending();
  assert.deepEqual([calls.length, await pendingCodes(db)], [2, [broken]]);
});

test('P8 sans réseau, la file s’arrête au premier code et reprend au retour', async () => {
  const codes = [newCode(), newCode()];
  for (const code of codes) await wait(code);
  respond = offline;
  await completePending();
  assert.deepEqual([calls, await unknownLines()], [[codes[0]], 2]);
  respond = () => new Response(answer);
  await completePending();
  assert.deepEqual([calls.length, await unknownLines()], [3, 0]);
});

test('P8 le réseau revenu pendant un passage qui échoue relance la file', async () => {
  await wait(newCode());
  respond = () => {
    respond = () => new Response(answer);
    void completePending();
    return offline();
  };
  await completePending();
  assert.equal(await unknownLines(), 0);
});

test('P8 la file laisse des lectures au scanner et finit la minute suivante', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const codes = Array.from({ length: 12 }, newCode);
  for (const code of codes) await wait(code);
  const done = completePending();
  await completePending(); // un second réveil ne double rien
  const settle = async () => {
    for (let i = 0; i < 200; i++) await new Promise(setImmediate);
  };
  await settle();
  assert.equal(calls.length, 10);
  now += 60_000;
  t.mock.timers.tick(60_000);
  await settle();
  await done;
  assert.deepEqual(calls, codes);
});

// En dernier : une fois ouvert, le pack le reste.
test('P3 P11 le pack passe après food et avant le réseau, file comprise ; un produit utilisé se recopie dans food', async () => {
  const [scanned, waiting, elsewhere] = [newCode(), newCode(), newCode()];
  const values = { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, serving: 15, image: 'front_fr.4' };
  const pack = await smallPack([scanned, waiting].map((code) => ({ code, name: 'Pâte du pack', brand: 'Marque', ...values })), 'essai');
  const files = { match: async () => new Response('pack') };
  Object.assign(globalThis, { caches: { open: async () => files } });
  setDatabase({ openBytes: async () => pack } as unknown as WebDatabase);
  respond = offline;

  assert.deepEqual(await lookup('2123456012345'), { found: 'store' });
  const read = await lookup(scanned);
  assert.ok(read.found === 'food');
  assert.deepEqual(foodsNow()!.map(({ item }) => [item.label, item.kcal]), [['Pâte du pack, Marque', 539]]);
  assert.deepEqual(await db.all('SELECT label, amount FROM food_unit'), [{ label: 'part (15 g)', amount: 15 }]);
  await db.run('UPDATE food SET kcal = 1');
  assert.deepEqual(await lookup(scanned), read);
  assert.equal(foodsNow()!.length, 1, 'déjà dans food : le pack ne la relit pas');

  await wait(waiting);
  await completePending();
  assert.equal(await unknownLines(), 0);
  assert.deepEqual(calls, []);
  respond = () => new Response(answer);
  assert.equal((await lookup(elsewhere)).found, 'food');
  assert.deepEqual(calls, [elsewhere]);

  await pack.close(); // un pack devenu illisible laisse la place au réseau
  assert.equal((await lookup(newCode())).found, 'food');
});
