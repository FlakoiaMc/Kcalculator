import type { Db, RawDb } from './db.ts';

/**
 * Donne à une connexion nue une file d'attente et des transactions.
 * Les deux moteurs passent par ici : les tests sur node:sqlite valent donc pour l'appli.
 */
export function serialize(raw: RawDb): Db {
  return level(raw, 0).db;
}

interface Level {
  db: Db;
  /** Plus aucun appel. Ce qui attendait son tour passe encore, ou se perd si `cancelled` : rien ne s'écrit hors transaction. */
  end: (cancelled: boolean) => Promise<unknown>;
}

function level(raw: RawDb, depth: number): Level {
  let tail: Promise<unknown> = Promise.resolve();
  let state: 'open' | 'ended' | 'cancelled' = 'open';

  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    if (state !== 'open') return Promise.reject(new Error('Cette transaction est finie.'));
    const result = tail.then(() => {
      if (state === 'cancelled') throw new Error('Cette transaction est annulée.');
      return job();
    });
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
          await inner.end(false);
          await raw.script(commit);
          return result;
        } catch (error) {
          await inner.end(true);
          await raw.script(rollback).catch(() => undefined); // SQLite a parfois déjà tout annulé
          throw error;
        }
      }),
  };
  return {
    db,
    end: (cancelled) => {
      state = cancelled ? 'cancelled' : 'ended';
      return tail;
    },
  };
}
