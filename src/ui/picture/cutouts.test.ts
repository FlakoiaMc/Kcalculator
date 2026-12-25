import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { picturesOf } from '../../core/picture.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import { picturedOf } from '../recipe/pictured.ts';

const TABLES = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
/** L'image d'un aliment noté : avant la bibliothèque, ses mots seuls ; après, avec la table des ingrédients (R23). */
const addresses = (tables: RecipeTables | null, name: string, code?: string) =>
  picturesOf(picturedOf(tables, name, code ? { source: 'ciqual', source_code: code, image_url: null } : null));

interface Meal {
  lignes: { nom: string; ciqual?: string }[];
}

test('A19 R23 un aliment garde la même image, que la bibliothèque soit ouverte ou non : la journée des maquettes', () => {
  const decor = JSON.parse(readFileSync('doc/specs/v2/maquettes/decor.json', 'utf8')) as { jour: Record<string, Meal[]>; variantes: Record<string, { soir: Meal[] }> };
  const lines = [...Object.values(decor.jour), ...Object.values(decor.variantes).map(({ soir }) => soir)].flat().flatMap(({ lignes }) => lignes);
  assert.ok(lines.length > 25);
  for (const { nom, ciqual } of lines) assert.deepEqual(addresses(TABLES, nom, ciqual), addresses(null, nom, ciqual), nom);
  // Tout le décor est illustré, sauf ce que TheMealDB n'a pas.
  assert.deepEqual([...new Set(lines.filter(({ nom, ciqual }) => !addresses(null, nom, ciqual).length).map(({ nom }) => nom))], ['Granola maison']);
});

test('A19 R23 la même image avec et sans la bibliothèque : trente aliments de tous les jours, sous leur nom de Ciqual', () => {
  const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
  const codes = `20385 20034 20019 20020 20057 20059 13005 13034 13014 13028 13009 13004 4003 9104 7001 9340 16400 19041 19590 12120 26036 26039 26043 26051 28900
    20061 20532 15005 31008 15004`.split(/\s+/);
  for (const code of codes) {
    const { name } = db.prepare('SELECT name FROM food WHERE code = ?').get(code) as { name: string };
    const [before] = addresses(null, name, code);
    assert.ok(before, name);
    assert.deepEqual(addresses(TABLES, name, code), [before], name);
  }
  db.close();
});
