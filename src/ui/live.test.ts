import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Db } from '../db/db.ts';
import { openNode } from '../db/node.ts';
import { dismissError, useError } from './errors.ts';
import { connect, watch, write } from './live.ts';

let db: Db;
beforeEach(async () => {
  dismissError();
  db = openNode();
  await db.script('CREATE TABLE t (v TEXT CHECK (v <> \'\'))');
  connect(db);
});

const add = (v: string) => write((tx) => tx.run('INSERT INTO t (v) VALUES (?)', [v]));
const all = async (from: Db) => (await from.all<{ v: string }>('SELECT v FROM t')).map((row) => row.v).join();
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test('live : une demande se lit tout de suite, puis après chaque écriture', async () => {
  const seen: string[] = [];
  const stop = watch(all, (value) => seen.push(value));
  await settle();
  assert.deepEqual(seen, ['']);
  await add('a');
  await settle();
  assert.deepEqual(seen, ['', 'a']);
  stop();
  await add('b');
  await settle();
  assert.deepEqual(seen, ['', 'a'], 'arrêtée, elle ne relit plus');
});

test('live : write appelé deux fois de suite garde les deux écritures et finit sur le bon résultat', async () => {
  const seen: string[] = [];
  watch(all, (value) => seen.push(value));
  await Promise.all([add('a'), add('b')]);
  await settle();
  assert.equal(seen.at(-1), 'a,b');
});

test('live : le résultat d’une ancienne demande arrivé en retard ne s’affiche jamais', async () => {
  const seen: string[] = [];
  const answers: ((value: string) => void)[] = [];
  watch(() => new Promise<string>((resolve) => answers.push(resolve)), (value) => seen.push(value));
  await add('a'); // relance la demande avant la réponse à la première
  assert.equal(answers.length, 2);
  answers[1]!('récent');
  await settle();
  answers[0]!('ancien');
  await settle();
  assert.deepEqual(seen, ['récent']);
});

test('live : une demande arrêtée n’affiche plus rien, même si sa réponse arrive', async () => {
  const seen: string[] = [];
  let answer = (_: string) => {};
  const stop = watch(() => new Promise<string>((resolve) => (answer = resolve)), (value) => seen.push(value));
  stop();
  answer('trop tard');
  await settle();
  assert.deepEqual(seen, []);
});

test('live : write rend le résultat du travail', async () => {
  assert.equal((await add('a')).changes, 1);
});

test('live : write qui échoue n’écrit rien, montre l’erreur, la relance, et relit : l’écran dit ce que la base a gardé', async () => {
  const seen: string[] = [];
  watch(all, (value) => seen.push(value));
  await settle();
  await assert.rejects(
    write(async (tx) => {
      await tx.run('INSERT INTO t (v) VALUES (?)', ['a']);
      await tx.run('INSERT INTO t (v) VALUES (?)', ['']);
    }),
    /CHECK constraint failed/,
  );
  await settle();
  assert.match(useError.getState().text!, /CHECK constraint failed/);
  assert.deepEqual(seen, ['', '']);
});

test('live : une lecture qui échoue montre l’erreur et garde ce qui était affiché', async () => {
  const seen: string[] = [];
  watch(all, (value) => seen.push(value));
  await add('a');
  await settle();
  await db.script('DROP TABLE t');
  await write(async () => {});
  await settle();
  assert.deepEqual(seen.at(-1), 'a');
  assert.match(useError.getState().text!, /no such table/);
});
