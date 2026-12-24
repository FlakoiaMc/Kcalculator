import type { Db, RawDb } from './db.ts';

/**
 * Donne à une connexion nue une file d'attente et des transactions.
 * Les deux moteurs passent par ici : les tests sur node:sqlite valent donc pour l'appli.
 */
export function serialize(raw: RawDb): Db {
  return level(raw, 0).db;
}

function level(raw: RawDb, depth: number): { db: Db; end: () => void } {
  let tail: Promise<unknown> = Promise.resolve();
  let ended = false;

  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    if (ended) return Promise.reject(new Error('Cette transaction est finie.'));
    const result = tail.then(job);
    tail = result.catch(() => undefined);
    return result;
  };

  const mark = `point_${depth}`;
  const begin = depth ? `SAVEPOINT ${mark}` : 'BEGIN IMMEDIATE';
  const commit = depth ? `RELEASE ${mark}` : 'COMMIT';
  const rollback = depth ? `ROLLBACK TO ${mark}; RELEASE ${mark}` : 'ROLLBACK';

  const db: Db = {
    all: <T>(sql: string, params?: Parameters<RawDb['all']>[1]) => enqueue(() => raw.all(sql, params)) as Promise<T[]>,
    get: async <T>(sql: string, params?: Parameters<RawDb['all']>[1]) =>
      (await enqueue(() => raw.all(sql, params)))[0] as T | undefined,
    run: (sql, params) => enqueue(() => raw.run(sql, params)),
    batch: (sql, rows) => enqueue(() => raw.batch(sql, rows)),
    script: (sql) => enqueue(() => raw.script(sql)),
    close: () => enqueue(() => raw.close()),
    tx: (fn) =>
      enqueue(async () => {
        await raw.script(begin);
        const inner = level(raw, depth + 1);
        try {
          const result = await fn(inner.db);
          await raw.script(commit);
          return result;
        } catch (error) {
          await raw.script(rollback).catch(() => undefined); // SQLite a parfois déjà tout annulé
          throw error;
        } finally {
          inner.end();
        }
      }),
  };
  return {
    db,
    end: () => {
      ended = true;
    },
  };
}
