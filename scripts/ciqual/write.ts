/** Écrit la base embarquée au format lu par src/db/reference.ts (A1, A7). */
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { NUTRIENTS } from '../../src/core/types.ts';
import type { CiqualFood } from './read.ts';
import type { CiqualUnit } from './units.ts';

const TABLES = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE food (code TEXT PRIMARY KEY, name TEXT NOT NULL, food_group TEXT, food_subgroup TEXT, family TEXT NOT NULL,
                   kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL) STRICT;
CREATE TABLE food_unit (code TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL,
                        position INTEGER NOT NULL, PRIMARY KEY (code, label)) STRICT;`;

/** Remplace le fichier et rend sa version, tirée du contenu : même contenu, même version. */
export function writeCiqual(path: string, foods: readonly CiqualFood[], units: readonly CiqualUnit[]): string {
  const foodRows = foods.map(({ code, name, group, subgroup, family, values }) => [
    code, name, group, subgroup, family, ...NUTRIENTS.map((nutrient) => values[nutrient] ?? null),
  ]);
  const unitRows = units.map(({ code, label, kind, amount, position }) => [code, label, kind, amount, position]);
  const version = createHash('sha256').update(JSON.stringify([foodRows, unitRows])).digest('hex').slice(0, 12);

  rmSync(path, { force: true });
  const db = new DatabaseSync(path);
  db.exec(`BEGIN; ${TABLES}`);
  const insertFood = db.prepare('INSERT INTO food VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const row of foodRows) insertFood.run(...row);
  const insertUnit = db.prepare('INSERT INTO food_unit VALUES (?, ?, ?, ?, ?)');
  for (const row of unitRows) insertUnit.run(...row);
  db.prepare("INSERT INTO meta VALUES ('version', ?)").run(version);
  db.exec('COMMIT; VACUUM');
  db.close();
  return version;
}
