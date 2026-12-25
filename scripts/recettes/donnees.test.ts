import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { INGREDIENT_COLUMNS, RECIPE_COLUMNS } from '../../src/recipes/tables.ts';
import { readFoods } from './ciqual.ts';
import { checkIngredients } from './controle.ts';
import { loadTables, toJson } from './donnees.ts';

test('R9 public/recettes.json dit ce que disent data/ et les trois listes : sinon, npm run recettes', () => {
  const written = readFileSync(new URL('../../public/recettes.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(written === toJson(loadTables()), 'public/recettes.json n’est plus à jour');
  assert.deepEqual(JSON.parse(written), JSON.parse(JSON.stringify(loadTables())));
});

test('R9 chaque ligne du dépôt a ses fiches Ciqual, sa saison et son nom low FODMAP', () => {
  const tables = loadTables();
  const uses = new Map(tables.ingredients.map(({ key }) => [key, { key, recipes: 1, measures: new Map() }]));
  assert.deepEqual(checkIngredients(uses, tables, readFoods()), []);
});

test('R9 une table se remplit à plusieurs, un fichier par lot : tout se lit ensemble', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'recettes-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const write = (name: string, ...lines: string[]) => writeFileSync(join(folder, name), `${lines.join('\n')}\n`);
  const row = (key: string) => `${key};Nom;base;1;1;;;;0;;`;
  write('recettes.csv', RECIPE_COLUMNS);
  write('ingredients.csv', INGREDIENT_COLUMNS, row('egg'));
  write('ingredients-2.csv', INGREDIENT_COLUMNS, row('beef'));
  const keys = (skip?: Parameters<typeof loadTables>[0]) => loadTables(skip, folder).ingredients.map(({ key }) => key);
  assert.deepEqual(keys(), ['beef', 'egg']);

  write('ingredients-3.csv', INGREDIENT_COLUMNS, row('egg'));
  assert.throws(() => keys(), /ingredients-3\.csv : egg est déjà dans ingredients\.csv/);

  // Un fichier à moitié écrit : on peut le sauter, jamais sans le dire.
  write('ingredients-3.csv', INGREDIENT_COLUMNS, 'salt;Sel');
  const skipped: string[] = [];
  assert.deepEqual(keys((file) => skipped.push(file)), ['beef', 'egg']);
  assert.deepEqual(skipped, ['ingredients-3.csv']);
  assert.throws(() => keys(), /ingredients-3\.csv, ligne 2 : 2 colonnes au lieu de 11/);
});
