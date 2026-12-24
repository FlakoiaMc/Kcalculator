import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { Db } from '../db/db.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { smallPack } from '../db/pack.fixture.ts';
import { PACK_VERSION } from '../db/pack-version.ts';
import { writeState } from '../db/state.ts';
import type { WebDatabase } from '../db/web.ts';
import { setDatabase } from './database.ts';
import { startFoods } from './foods.ts';
import { CIQUAL_VERSION } from '../db/ciqual-version.ts';
import { connect } from './live.ts';
import { openPack, packNow, startPack } from './pack.ts';

// Le navigateur, réduit à ce que le pack en demande.
const page = Object.assign(new EventTarget(), {});
Object.assign(globalThis, { window: page });
const connection = Object.assign(new EventTarget(), { saveData: false });
const device = { onLine: true, connection };
Object.defineProperty(globalThis, 'navigator', { value: device });
const stored = new Map<string, Response>();
const cache = {
  match: async (key: string) => stored.get(key)?.clone(),
  put: async (key: string, response: Response) => void stored.set(key, response),
  delete: async (key: string) => stored.delete(key),
};
const opened: string[] = [];
Object.assign(globalThis, { caches: { open: async (name: string) => (opened.push(name), cache) } });

let respond: () => Response;
let calls = 0;
mock.method(globalThis, 'fetch', async () => (calls++, respond()));
const file = (content: string) => () => new Response(content);

const db = openNode();
await openSchema(db);
connect(db);
/** Un fichier est ici un mot : « version nombre-de-produits », ou « abîmé ». */
let packs: Db[] = [];
const openBytes = async (bytes: Uint8Array): Promise<Db> => {
  const [version, count] = new TextDecoder().decode(bytes).split(' ');
  if (!count) throw new Error('file is not a database');
  const pack = await smallPack(Array.from({ length: Number(count) }, () => ({ name: 'Produit' })), version!);
  const close = pack.close.bind(pack);
  packs.push(pack);
  pack.close = () => ((packs = packs.filter((other) => other !== pack)), close());
  return pack;
};
const web: WebDatabase = { db, storage: 'opfs', openBytes, exportBytes: () => Promise.reject(new Error('inutile')) };
setDatabase(web);

const settle = async () => {
  for (let i = 0; i < 100; i++) await new Promise(setImmediate);
};
const online = async () => {
  page.dispatchEvent(new Event('online'));
  await settle();
};
const now = () => [packNow().state, packNow().products, calls];

test('P11 le pack se charge après Ciqual, jamais en données réduites, et se reprend s’il est coupé ou abîmé', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(await openPack(), null);
  device.connection.saveData = true;
  respond = file(`${PACK_VERSION} 3`);
  startPack();
  startPack();
  await settle();
  assert.deepEqual(now(), ['waiting', 0, 0], 'données réduites');
  device.connection.saveData = false;
  connection.dispatchEvent(new Event('change'));
  await settle();
  assert.deepEqual(now(), ['loading', 0, 0], 'Ciqual d’abord');

  respond = () => {
    throw new TypeError('Failed to fetch');
  };
  await writeState(db, 'ciqual.version', CIQUAL_VERSION);
  await startFoods(web);
  t.mock.timers.tick(1000);
  await settle();
  assert.deepEqual(now(), ['waiting', 0, 1], 'coupé');
  respond = () => new Response('', { status: 404 });
  await online();
  assert.deepEqual(now(), ['waiting', 0, 2], 'absent');
  for (const broken of ['abîmé', 'autre-version 3', `${PACK_VERSION} 0`]) {
    respond = file(broken);
    await online();
    assert.deepEqual([packNow().state, stored.size, packs.length], ['waiting', 0, 0], broken);
  }
  assert.equal(await openPack(), null);

  respond = file(`${PACK_VERSION} 3`);
  await online();
  assert.deepEqual(now(), ['ready', 3, 6]);
  assert.deepEqual([packs.length, new Set(opened)], [0, new Set(['kcal-pack'])], 'rangé, pas encore ouvert');
  await online();
  assert.equal(calls, 6, 'il ne se recharge pas');
});

test('P11 le pack s’ouvre au premier besoin, en un seul exemplaire', async () => {
  const [a, b] = await Promise.all([openPack(), openPack()]);
  assert.ok(a);
  assert.equal(a, b);
  assert.equal(await openPack(), a);
  assert.equal(packs.length, 1);
});
