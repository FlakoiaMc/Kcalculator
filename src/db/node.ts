import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Db, Params, RawDb, Row } from './db.ts';
import { serialize } from './serialize.ts';

/** Moteur des tests et des scripts : node:sqlite. L'appli n'importe jamais ce fichier. */
export function openNode(path = ':memory:'): Db {
  const database = new DatabaseSync(path);
  const args = (params: Params = []) => params as SQLInputValue[];
  const raw: RawDb = {
    // node:sqlite rend des objets sans prototype ; le worker rend des objets ordinaires.
    all: async (sql, params) => (database.prepare(sql).all(...args(params)) as Row[]).map((row) => ({ ...row })),
    run: async (sql, params) => {
      const { changes, lastInsertRowid } = database.prepare(sql).run(...args(params));
      return { changes: Number(changes), lastId: Number(lastInsertRowid) };
    },
    batch: async (sql, rows) => {
      const statement = database.prepare(sql);
      let changes = 0;
      for (const row of rows) changes += Number(statement.run(...args(row)).changes);
      return { changes };
    },
    script: async (sql) => database.exec(sql),
    close: async () => database.close(),
  };
  return serialize(raw);
}
