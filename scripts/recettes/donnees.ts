/** Les tables du dépôt, telles qu'elles partent dans public/recettes.json (R9). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Seasons } from '../../src/core/dish.ts';
import { readFodmap, readSwaps } from '../../src/core/fodmap.ts';
import { readIngredients, readRecipes, type RecipeTables } from '../../src/recipes/tables.ts';

const root = join(import.meta.dirname, '../..');
const reference = (name: string) => readFileSync(join(root, 'doc/specs/v2/reference', name), 'utf8');

/** `skip` : ce qu'on fait d'un fichier qui ne se lit pas ; par défaut, l'erreur remonte. */
type Skip = (file: string, error: Error) => void;
const stop: Skip = (_, error) => {
  throw error;
};

/** ingredients.csv, puis ingredients-1.csv, ingredients-2.csv… : un lot par fichier, pour qu'on les remplisse à plusieurs. */
function readAll<T>(folder: string, name: string, read: (csv: string, file: string) => T[], keyOf: (row: T) => string, skip: Skip): T[] {
  const from = new Map<string, string>();
  const rows: T[] = [];
  const files = readdirSync(folder).filter((file) => new RegExp(`^${name}(-\\d+)?\\.csv$`).test(file));
  // Le plus court d'abord : la table commune, puis les lots dans leur ordre.
  for (const file of files.sort((a, b) => a.length - b.length || (a < b ? -1 : 1))) {
    try {
      const found = read(readFileSync(join(folder, file), 'utf8'), file);
      const twice = found.map(keyOf).find((key) => from.has(key));
      if (twice) throw new Error(`${file} : ${twice} est déjà dans ${from.get(twice)}`);
      for (const row of found) from.set(keyOf(row), file);
      rows.push(...found);
    } catch (error) {
      skip(file, error as Error);
    }
  }
  return rows.sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
}

export const loadTables = (skip = stop, folder = join(root, 'data')): RecipeTables => ({
  ingredients: readAll(folder, 'ingredients', readIngredients, ({ key }) => key, skip),
  recipes: readAll(folder, 'recettes', readRecipes, ({ id }) => id, skip),
  seasons: (JSON.parse(reference('saisons.json')) as { mois: Seasons }).mois,
  fodmap: readFodmap(reference('fodmap.csv')),
  swaps: readSwaps(reference('echanges.csv')),
});

/** Une ligne par ingrédient et par recette : un changement se lit dans l'historique. */
export const toJson = (tables: RecipeTables): string =>
  `{\n${Object.entries(tables)
    .map(([name, rows]) => `"${name}":${Array.isArray(rows) ? `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]` : JSON.stringify(rows)}`)
    .join(',\n')}\n}\n`;
