import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { CIQUAL_VERSION } from '../db/ciqual-version.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { smallPack } from '../db/pack.fixture.ts';
import { PACK_VERSION } from '../db/pack-version.ts';
import { writeState } from '../db/state.ts';
import type { WebDatabase } from '../db/web.ts';
import { setDatabase } from './database.ts';
import { startFoods } from './foods.ts';
import { connect } from './live.ts';
import { openPack, packNow, startPack } from './pack.ts';

test('P11 une nouvelle version remplace l’ancienne, qui sert jusque-là ; un pack rangé mais abîmé est jeté', async () => {
  const window = new EventTarget();
  Object.assign(globalThis, { window });
  let stored: Response | undefined = new Response('ancienne 2', { headers: { version: 'ancienne', products: '2' } });
  const cache = {
    match: async () => stored?.clone(),
    put: async (_: string, response: Response) => void (stored = response),
    delete: async () => ((stored = undefined), true),
  };
  Object.assign(globalThis, { caches: { open: async () => cache } });
  let respond = () => new Response('', { status: 503 });
  mock.method(globalThis, 'fetch', async () => respond());
  const db = openNode();
  await openSchema(db);
  connect(db);
  await writeState(db, 'ciqual.version', CIQUAL_VERSION);
  let broken = false;
  const web: WebDatabase = {
    ...{ db, storage: 'opfs', exportBytes: () => Promise.reject(new Error('inutile')) },
    openBytes: async (bytes) => {
      if (broken) throw new Error('database disk image is malformed');
      const [version, count] = new TextDecoder().decode(bytes).split(' ');
      return smallPack(Array.from({ length: Number(count) }, () => ({ name: 'Produit' })), version!);
    },
  };
  setDatabase(web);
  await startFoods(web);
  const settle = async () => {
    for (let i = 0; i < 100; i++) await new Promise(setImmediate);
  };
  startPack();
  await settle();
  assert.deepEqual(packNow(), { state: 'ready', products: 2 }, 'l’ancienne sert encore');
  respond = () => new Response(`${PACK_VERSION} 5`);
  window.dispatchEvent(new Event('online'));
  await settle();
  assert.deepEqual([packNow(), stored!.headers.get('version')], [{ state: 'ready', products: 5 }, PACK_VERSION]);
  broken = true;
  assert.equal(await openPack(), null);
  assert.deepEqual([packNow().state, stored], ['waiting', undefined]);
});
