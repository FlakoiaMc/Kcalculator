import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { load } from './sources.ts';

const source = { name: 'const.xml', md5: '2dd0672004b316f4c3ccf19db3571b8a' }; // MD5 de « <CONST/> »

/** Un vrai serveur, sur cette machine seulement : la suite ne sort pas sur le réseau. */
async function setup(t: TestContext, { status = 200, body = '<CONST/>' } = {}) {
  const asked: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    response.writeHead(status).end(body);
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const folder = mkdtempSync(join(tmpdir(), 'ciqual-'));
  t.after(() => {
    server.close();
    rmSync(folder, { recursive: true });
  });
  const cache = join(folder, 'cache');
  const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/files/`;
  return { asked, file: join(cache, source.name), read: async () => Buffer.from(await load(source, cache, site)).toString() };
}

test('A1 un fichier absent est téléchargé, contrôlé et gardé ; la fois suivante, rien ne repart', async (t) => {
  const { asked, file, read } = await setup(t);
  assert.equal(await read(), '<CONST/>');
  assert.equal(readFileSync(file, 'utf8'), '<CONST/>');
  assert.equal(await read(), '<CONST/>');
  assert.deepEqual(asked, ['/files/const.xml?download=1']);
});

test('A1 un téléchargement au mauvais MD5 arrête tout et ne laisse rien dans le cache', async (t) => {
  const { file, read } = await setup(t, { body: '<CONST>' });
  await assert.rejects(read(), /const\.xml.*2dd0672004b316f4c3ccf19db3571b8a.*7 octets/);
  assert.equal(existsSync(file), false);
});

test('A1 un fichier du cache est contrôlé à chaque fois, sans être remplacé en silence', async (t) => {
  const { asked, file, read } = await setup(t);
  await read();
  writeFileSync(file, 'abîmé');
  await assert.rejects(read(), /const\.xml/);
  assert.equal(readFileSync(file, 'utf8'), 'abîmé');
  assert.equal(asked.length, 1);
});

test('A1 une erreur du site se dit', async (t) => {
  const { read } = await setup(t, { status: 503, body: 'occupé' });
  await assert.rejects(read(), /const\.xml.*503/);
});
