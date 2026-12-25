import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Db } from './db.ts';
import { MIGRATIONS, openSchema, SCHEMA_VERSION } from './migrate.ts';
import { MIGRATION_3 } from './migration-3.ts';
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

test('D14 migration-3.ts est la copie exacte de v2/reference/migration-3.sql', () => {
  const source = readFileSync(new URL('../../doc/specs/v2/reference/migration-3.sql', import.meta.url), 'utf8');
  assert.equal(MIGRATION_3, lf(source), 'relance « npm run schema »');
  assert.equal(SCHEMA_VERSION, 3);
});

for (const from of [1, 2])
  test(`D14 une base en version ${from} passe en version 3 sans rien perdre ; un goûter y reste un goûter`, async () => {
    const db = openNode();
    await openSchema(db, { migrations: MIGRATIONS.filter(({ to }) => to <= from) });
    assert.equal(await version(db), from);
    await db.run("INSERT INTO food (id, source, source_code, name, kcal) VALUES (1, 'off', '3017620422003', 'Pâte à tartiner', 539)");
    await db.run("INSERT INTO entry (id, day, time, meal, name, portions) VALUES (1, '2026-12-01', '16:10', 'snack', 'Mon goûter', 1.5)");
    await db.run("INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal) VALUES (1, 0, 1, 'Pâte à tartiner', 20, 539)");
    await db.run("INSERT INTO weighing (day, kg) VALUES ('2026-12-01', 80.5)");
    await db.run("INSERT INTO recipe (name) VALUES ('Chili')");
    const before = await db.get('SELECT * FROM day_total');
    await openSchema(db);
    assert.equal(await version(db), 3);
    assert.deepEqual(await db.get('SELECT * FROM day_total'), before);
    assert.deepEqual(await db.get('SELECT meal, from_recipe, loss_g FROM entry'), { meal: 'snack', from_recipe: null, loss_g: 0 });
    assert.deepEqual(await db.get('SELECT quantity, from_food_id FROM entry_line'), { quantity: 20, from_food_id: null });
    assert.deepEqual(await db.get('SELECT kcal, family, image_url, is_dish, parts_at FROM food_current'), { kcal: 539, family: null, image_url: null, is_dish: 0, parts_at: null });
    assert.deepEqual(await db.get('SELECT kg, body_fat FROM weighing'), { kg: 80.5, body_fat: null }); // S25
    assert.deepEqual(await db.get('SELECT source, source_ref, minutes FROM recipe'), { source: null, source_ref: null, minutes: null });
    for (const table of ['food_part', 'recipe_star', 'stock']) assert.equal(await count(db, table), 0);
  });

test('S25 la masse grasse d’une pesée va de 3 à 60 %', async () => {
  const db = openNode();
  await openSchema(db);
  for (const wrong of [2.9, 60.1]) await assert.rejects(db.run("INSERT INTO weighing VALUES ('2026-12-01', 80, ?)", [wrong]), /CHECK/);
  await db.run("INSERT INTO weighing VALUES ('2026-12-01', 80, 18.7)");
});

test('D1 une base neuve reçoit dix-neuf tables, trois vues, la version et les clés étrangères', async () => {
  const db = openNode();
  await openSchema(db);
  assert.equal(await count(db, "sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"), 19);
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
