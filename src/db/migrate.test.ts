import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Db } from './db.ts';
import { openSchema, SCHEMA_VERSION } from './migrate.ts';
import { openNode } from './node.ts';
import { SCHEMA } from './schema.ts';

const reference = readFileSync(new URL('../../doc/specs/reference/schema.sql', import.meta.url), 'utf8');
const lf = (text: string) => text.replaceAll('\r\n', '\n');
const version = async (db: Db) => (await db.get<{ user_version: number }>('PRAGMA user_version'))!.user_version;
const foreignKeys = async (db: Db) => (await db.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))!.foreign_keys;
const count = async (db: Db, from: string) => (await db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${from}`))!.n;

test('D1 schema.ts est la copie exacte de reference/schema.sql', () => {
  assert.equal(SCHEMA, lf(reference), 'relance « npm run schema »');
});

test('D1 une base neuve reçoit quinze tables, trois vues, la version et les clés étrangères', async () => {
  const db = openNode();
  await openSchema(db);
  assert.equal(await count(db, "sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"), 15);
  assert.equal(await count(db, "sqlite_schema WHERE type = 'view'"), 3);
  assert.equal(await version(db), SCHEMA_VERSION);
  assert.equal(await foreignKeys(db), 1);
});

test('D1 rouvrir une base à jour ne change rien et remet les clés étrangères', async () => {
  const db = openNode();
  await openSchema(db);
  await db.run("INSERT INTO food (source, name) VALUES ('personal', 'Témoin')");
  await db.script('PRAGMA foreign_keys = OFF');
  await openSchema(db);
  assert.equal(await count(db, 'food'), 1);
  assert.equal(await foreignKeys(db), 1);
});

test('D6 un repas supprimé ne reste pas lisible dans le fichier de la base', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'kcal-')), 'base.db');
  const secret = 'gâteau secret de minuit';
  let db = openNode(path);
  await openSchema(db);
  await db.close();
  db = openNode(path); // à chaque ouverture, pas seulement à la création
  await openSchema(db);
  await db.run("INSERT INTO entry (day, time, meal, name) VALUES ('2026-12-24', '23:59', 'dinner', ?)", [secret]);
  await db.run('DELETE FROM entry');
  await db.close();
  assert.equal(readFileSync(path).includes(secret), false);
});

test('D1 une création interrompue ne laisse pas une base à moitié faite', async () => {
  const db = openNode();
  const broken = SCHEMA.replace('CREATE TABLE water', 'CREATE TABEL water');
  await assert.rejects(openSchema(db, { schema: broken }));
  assert.equal(await version(db), 0);
  assert.equal(await count(db, 'sqlite_schema'), 0);
  await openSchema(db); // la fois suivante repart de zéro
  assert.equal(await version(db), SCHEMA_VERSION);
});

test('D1 les migrations passent dans l’ordre, chacune en entier ou pas du tout', async () => {
  const db = openNode();
  await openSchema(db);
  const next = SCHEMA_VERSION + 1;
  const good = { to: next, sql: 'CREATE TABLE essai (id INTEGER PRIMARY KEY); INSERT INTO essai VALUES (1);' };
  const bad = { to: next + 1, sql: 'INSERT INTO essai VALUES (2); INSERT INTO absente VALUES (1);' };
  await assert.rejects(openSchema(db, { migrations: [good, bad] }));
  assert.equal(await version(db), next);
  assert.equal(await count(db, 'essai'), 1);
});

test('D1 une base plus récente que l’appli est refusée sans être touchée', async () => {
  const db = openNode();
  await openSchema(db);
  await db.script(`PRAGMA user_version = ${SCHEMA_VERSION + 5}`);
  await assert.rejects(openSchema(db), /plus récente/);
  assert.equal(await version(db), SCHEMA_VERSION + 5);
});
