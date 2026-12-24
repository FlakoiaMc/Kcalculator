import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Db } from './db.ts';
import { openNode } from './node.ts';

async function table(): Promise<Db> {
  const db = openNode();
  await db.script('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  return db;
}
const values = async (db: Db) => (await db.all<{ v: string }>('SELECT v FROM t ORDER BY id')).map((r) => r.v);

test('Db : run rend le nombre de lignes et le dernier identifiant, get une ligne ou rien', async () => {
  const db = await table();
  assert.deepEqual(await db.run('INSERT INTO t (v) VALUES (?)', ['a']), { changes: 1, lastId: 1 });
  assert.deepEqual(await db.get('SELECT id, v FROM t WHERE v = ?', ['a']), { id: 1, v: 'a' });
  assert.equal(await db.get('SELECT id FROM t WHERE v = ?', ['z']), undefined);
});

test('Db : batch passe tous les jeux de paramètres', async () => {
  const db = await table();
  assert.deepEqual(await db.batch('INSERT INTO t (v) VALUES (?)', [['a'], ['b'], ['c']]), { changes: 3 });
  assert.deepEqual(await values(db), ['a', 'b', 'c']);
});

test('tx : un échec annule tout et remonte l’erreur', async () => {
  const db = await table();
  await assert.rejects(
    db.tx(async (tx) => {
      await tx.run('INSERT INTO t (v) VALUES (?)', ['a']);
      throw new Error('arrêt');
    }),
    /arrêt/,
  );
  assert.deepEqual(await values(db), []);
  await db.run('INSERT INTO t (v) VALUES (?)', ['b']); // la connexion reste utilisable
  assert.deepEqual(await values(db), ['b']);
});

test('tx : un appel lancé pendant une transaction attend sa fin et n’en fait pas partie', async () => {
  const db = await table();
  let outside: Promise<unknown> | undefined;
  await assert.rejects(
    db.tx(async (tx) => {
      await tx.run('INSERT INTO t (v) VALUES (?)', ['dedans']);
      outside = db.run('INSERT INTO t (v) VALUES (?)', ['dehors']);
      await new Promise((r) => setTimeout(r, 5));
      throw new Error('arrêt');
    }),
  );
  await outside;
  assert.deepEqual(await values(db), ['dehors']);
});

test('tx : deux transactions lancées ensemble passent l’une après l’autre', async () => {
  const db = await table();
  const add = (v: string) =>
    db.tx(async (tx) => {
      const n = (await tx.get<{ n: number }>('SELECT COUNT(*) AS n FROM t'))!.n;
      await new Promise((r) => setTimeout(r, 2));
      await tx.run('INSERT INTO t (v) VALUES (?)', [`${v}${n}`]);
    });
  await Promise.all([add('a'), add('b'), add('c')]);
  assert.deepEqual(await values(db), ['a0', 'b1', 'c2']);
});

test('tx : une transaction intérieure qui échoue n’annule qu’elle-même', async () => {
  const db = await table();
  await db.tx(async (tx) => {
    await tx.run('INSERT INTO t (v) VALUES (?)', ['a']);
    await assert.rejects(
      tx.tx(async (inner) => {
        await inner.run('INSERT INTO t (v) VALUES (?)', ['b']);
        throw new Error('arrêt');
      }),
    );
    await tx.tx(async (inner) => void (await inner.run('INSERT INTO t (v) VALUES (?)', ['c'])));
  });
  assert.deepEqual(await values(db), ['a', 'c']);
});

test('tx : des écritures lancées ensemble dont la première échoue : rien n’en reste', async () => {
  const db = await table();
  const add = (tx: Db, v: string) => tx.run('INSERT INTO t (v) VALUES (?)', [v]);
  await assert.rejects(db.tx((tx) => Promise.all([tx.run('INSERT INTO absente VALUES (1)'), add(tx, 'a'), add(tx, 'b')])));
  await db.run('INSERT INTO t (v) VALUES (?)', ['suite']);
  assert.deepEqual(await values(db), ['suite']);
});

test('tx : une écriture lancée sans être attendue fait partie de la transaction', async () => {
  const db = await table();
  await db.tx(async (tx) => {
    for (const v of ['a', 'b', 'c']) void tx.run('INSERT INTO t (v) VALUES (?)', [v]);
  });
  const seen = await values(db);
  await assert.rejects(
    db.tx(async (tx) => {
      for (const v of ['d', 'e']) tx.run('INSERT INTO t (v) VALUES (?)', [v]).catch(() => undefined);
      throw new Error('arrêt');
    }),
    /arrêt/,
  );
  assert.deepEqual([seen, await values(db)], [['a', 'b', 'c'], ['a', 'b', 'c']]);
});

test('tx : la connexion d’une transaction finie ne sert plus', async () => {
  const db = await table();
  let kept: Db | undefined;
  await db.tx(async (tx) => {
    kept = tx;
  });
  await assert.rejects(kept!.run('INSERT INTO t (v) VALUES (?)', ['tard']), /transaction est finie/);
});

test('Db : une erreur SQL n’empêche pas les appels suivants', async () => {
  const db = await table();
  await assert.rejects(db.run('INSERT INTO absente VALUES (1)'));
  await db.run('INSERT INTO t (v) VALUES (?)', ['a']);
  assert.deepEqual(await values(db), ['a']);
});
