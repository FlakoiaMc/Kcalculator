/** Écrit le pack au format que lit src/db/pack.ts (P10, P12). */
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { prepare } from '../../src/core/search.ts';
import { NUTRIENTS } from '../../src/core/types.ts';
import type { PackProduct } from './read.ts';

const TABLES = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE product (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, brand TEXT, basis TEXT NOT NULL,
                      kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL,
                      serving REAL, content REAL, image TEXT, dish INTEGER NOT NULL, family TEXT) STRICT;
CREATE VIRTUAL TABLE product_search USING fts5(stems, content='', detail=none);`;

/** Les racines que découpe la recherche de l'appli : la présélection et le tri voient les mêmes mots. */
function stemsOf({ name, brand }: PackProduct): string {
  const label = brand ? `${name}, ${brand}` : name;
  return prepare({ label, group: null, subgroup: null }).words.map((word) => word.root).join(' ');
}

/** Les octets du fichier et sa version, tirée du contenu. Tout se fait en mémoire : un échec ne laisse rien derrière lui. */
export function buildPack(products: readonly PackProduct[]): { bytes: Uint8Array; version: string } {
  const rows = products.map((p, i) => [
    i + 1, p.code, p.name, p.brand, p.basis, ...NUTRIENTS.map((nutrient) => p[nutrient]), p.serving, p.content, p.image, p.dish, p.family,
  ]);
  const stems = products.map(stemsOf);
  const version = createHash('sha256').update(JSON.stringify([TABLES, rows, stems])).digest('hex').slice(0, 12);

  const db = new DatabaseSync(':memory:');
  db.exec(`${TABLES} BEGIN;`);
  const insert = db.prepare(`INSERT INTO product VALUES (${Array(17).fill('?').join(', ')})`);
  const index = db.prepare('INSERT INTO product_search (rowid, stems) VALUES (?, ?)');
  rows.forEach((row, i) => {
    insert.run(...row);
    index.run(i + 1, stems[i]!);
  });
  db.prepare("INSERT INTO meta VALUES ('version', ?)").run(version);
  db.exec("INSERT INTO product_search (product_search) VALUES ('optimize'); COMMIT; VACUUM");
  const bytes = db.serialize();
  db.close();
  return { bytes, version };
}
