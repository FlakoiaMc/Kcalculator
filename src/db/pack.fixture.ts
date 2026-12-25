import { prepare } from '../core/search.ts';
import type { Db, SqlValue } from './db.ts';
import { openNode } from './node.ts';

/** Un petit pack au schéma du vrai (doc/plans/etapes.md, étape 7), pour les essais. Le premier produit est le plus scanné. */
export async function smallPack(products: Record<string, SqlValue>[], version: string, path?: string): Promise<Db> {
  const pack = openNode(path);
  await pack.script(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE product (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, brand TEXT, basis TEXT NOT NULL,
      kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL, serving REAL, content REAL, image TEXT, dish INTEGER NOT NULL DEFAULT 0, family TEXT);
    CREATE VIRTUAL TABLE product_search USING fts5(stems, content='', detail=none);
    BEGIN;`);
  await pack.run("INSERT INTO meta VALUES ('version', ?)", [version]);
  for (const [i, product] of products.entries()) {
    const row: Record<string, SqlValue> = { id: i + 1, code: String(3_000_000_000_000 + i), basis: 'g', ...product };
    const columns = Object.keys(row);
    await pack.run(`INSERT INTO product (${columns}) VALUES (${columns.map(() => '?')})`, Object.values(row));
    const label = `${row.name} ${row.brand ?? ''}`;
    const stems = prepare({ label, group: null, subgroup: null }).words.map((word) => word.root);
    await pack.run('INSERT INTO product_search (rowid, stems) VALUES (?, ?)', [i + 1, stems.join(' ')]);
  }
  await pack.script('COMMIT');
  return pack;
}
