import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Db } from './db.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { applyReference, readReference, referenceVersion, type Reference } from './reference.ts';

type Food = Reference['foods'][number];
type Unit = Reference['units'][number];

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};
const food = (code: string, name: string, values: Partial<Food> = {}): Food => ({
  ...{ code, name, food_group: '02', food_subgroup: null, family: 'vegetable' as const },
  ...{ kcal: 100, protein: 1, carbs: 2, fat: 3, fiber: null, sugars: 0, salt: 0.1 },
  ...values,
});
const unit = (code: string, label: string, amount: number, position: number): Unit => ({
  ...{ code, label, amount, position, kind: 'piece' },
});

const RICE = food('9104', 'Riz blanc, cuit', { food_group: '03', kcal: 155, protein: 3.15 });
const TOMATO = food('20385', 'Tomate, crue', { kcal: 19.2 });
const V1: Reference = {
  version: 'v1',
  foods: [RICE, TOMATO],
  units: [unit('20385', 'tomate', 120, 1), unit('20385', 'quartier', 30, 2), unit('9104', 'bol', 150, 3)],
};

const idOf = async (db: Db, code: string) =>
  (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))?.id ?? null;
const unitsOf = async (db: Db, code: string) =>
  db.all('SELECT label, amount, position, origin FROM food_unit WHERE food_id = ? ORDER BY position, label', [await idOf(db, code)]);
const codes = async (db: Db) =>
  (await db.all<{ code: string }>('SELECT source_code AS code FROM food ORDER BY source_code')).map((f) => f.code);

test('A7 S17 le fichier embarqué se lit en entier, famille et valeurs inconnues comprises', async () => {
  const file = openNode();
  await file.script(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    CREATE TABLE food (code TEXT PRIMARY KEY, name TEXT NOT NULL, food_group TEXT, food_subgroup TEXT, family TEXT,
                       kcal REAL, protein REAL, carbs REAL, fat REAL, fiber REAL, sugars REAL, salt REAL) STRICT;
    CREATE TABLE food_unit (code TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL,
                            position INTEGER NOT NULL, PRIMARY KEY (code, label)) STRICT;
    INSERT INTO meta VALUES ('version', '2025-11-03.1');
    INSERT INTO food VALUES ('22000', 'Oeuf, cru', '04', 'oeufs', 'egg', 140, 12.7, 0.27, 9.83, NULL, 0.27, NULL);
    INSERT INTO food_unit VALUES ('22000', 'œuf sans coquille', 'piece', 50, 1);`);
  assert.deepEqual(await readReference(file), {
    version: '2025-11-03.1',
    foods: [
      {
        ...{ code: '22000', name: 'Oeuf, cru', food_group: '04', food_subgroup: 'oeufs', family: 'egg' },
        ...{ kcal: 140, protein: 12.7, carbs: 0.27, fat: 9.83, fiber: null, sugars: 0.27, salt: null },
      },
    ],
    units: [{ code: '22000', label: 'œuf sans coquille', kind: 'piece', amount: 50, position: 1 }],
  });
});

test('A7 la première ouverture recopie aliments, mesures et version', async () => {
  const db = await fresh();
  assert.equal(await referenceVersion(db), undefined);
  await applyReference(db, V1);
  assert.equal(await referenceVersion(db), 'v1');
  assert.deepEqual(await db.all('SELECT * FROM food_current WHERE source_code = ?', ['9104']), [
    {
      ...{ id: await idOf(db, '9104'), source: 'ciqual', source_code: '9104', name: 'Riz blanc, cuit', brand: null },
      ...{ food_group: '03', food_subgroup: null, basis: 'g' },
      ...{ kcal: 155, protein: 3.15, carbs: 2, fat: 3, fiber: null, sugars: 0, salt: 0.1 },
      ...{ quality_note: null, is_favorite: 0, corrections: 0 },
      ...{ family: 'vegetable', image_url: null, is_dish: 0, parts_at: null },
    },
  ]);
  assert.deepEqual(await unitsOf(db, '20385'), [
    { label: 'tomate', amount: 120, position: 1, origin: 'reference' },
    { label: 'quartier', amount: 30, position: 2, origin: 'reference' },
  ]);
});

test('A7 une nouvelle version garde identifiant, correction et favori, et prend le reste', async () => {
  const db = await fresh();
  await applyReference(db, V1);
  const id = await idOf(db, '9104');
  await db.run('UPDATE food SET is_favorite = 1 WHERE id = ?', [id]);
  await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'protein', 3.5)", [id]);

  const name = 'Riz blanc, cuit, sans sel ajouté';
  await applyReference(db, {
    version: 'v2',
    foods: [TOMATO, food('9104', name, { food_group: '04', food_subgroup: 'feculents', kcal: null, protein: 9 })],
    units: [],
  });
  assert.equal(await referenceVersion(db), 'v2');
  assert.deepEqual(
    await db.all(
      `SELECT id, name, food_group, food_subgroup, kcal, protein, is_favorite FROM food_current WHERE source_code = '9104'`,
    ),
    [{ id, name, food_group: '04', food_subgroup: 'feculents', kcal: null, protein: 3.5, is_favorite: 1 }],
  );
});

test('A7 les mesures de référence sont remplacées ; au même libellé, celle de l’utilisateur gagne', async () => {
  const db = await fresh();
  await applyReference(db, V1);
  const id = await idOf(db, '20385');
  await db.run("UPDATE food_unit SET amount = 90, origin = 'user' WHERE food_id = ? AND label = 'tomate'", [id]);
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, position, origin) VALUES (?, 'moitié', 'autre', 60, 9, 'user')", [id]);

  await applyReference(db, { ...V1, version: 'v2', units: [unit('20385', 'tomate', 125, 1), unit('20385', 'tranche', 20, 2)] });
  assert.deepEqual(await unitsOf(db, '20385'), [
    { label: 'tomate', amount: 90, position: 1, origin: 'user' },
    { label: 'tranche', amount: 20, position: 2, origin: 'reference' },
    { label: 'moitié', amount: 60, position: 9, origin: 'user' },
  ]);
  assert.deepEqual(await unitsOf(db, '9104'), []);
});

test('A7 un aliment sorti de la table disparaît de la recherche, sauf s’il sert encore', async () => {
  const db = await fresh();
  const cited = ['ligne', 'recette', 'correction', 'favori', 'mesure', 'choix', 'emballage', 'frigo'];
  await applyReference(db, { version: 'v1', foods: [RICE, ...[...cited, 'inutile'].map((c) => food(c, c))], units: [unit('inutile', 'part', 10, 1)] });
  const id = Object.fromEntries(await Promise.all(cited.map(async (c) => [c, await idOf(db, c)] as const)));
  await db.script(`
    INSERT INTO entry (id, day, time, meal) VALUES (1, '2026-12-23', '12:30', 'lunch');
    INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal) VALUES (1, 0, ${id.ligne}, 'ligne', 50, 100);
    INSERT INTO recipe (id, name) VALUES (1, 'Plat');
    INSERT INTO food (id, source, source_code, name) VALUES (900, 'off', '3302740044786', 'Moussaka');
    INSERT INTO food_part (food_id, position, part_id, share) VALUES (900, 0, ${id.emballage}, 0.2);
    INSERT INTO stock (place, key, name, food_id) VALUES ('fridge', 'frigo', 'Frigo', ${id.frigo});
    INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity) VALUES (1, 0, ${id.recette}, 'recette', 50);
    INSERT INTO food_correction (food_id, field, value) VALUES (${id.correction}, 'kcal', 120);
    UPDATE food SET is_favorite = 1 WHERE id = ${id.favori};
    INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (${id.mesure}, 'part', 'autre', 30, 'user');
    INSERT INTO food_match (name_key, state, food_id) VALUES ('choix', 'cru', ${id.choix});`);

  await applyReference(db, { version: 'v2', foods: [RICE], units: [] });
  assert.deepEqual(await codes(db), ['9104', '3302740044786', ...cited].sort());
  assert.deepEqual(await db.all('SELECT food_id, kcal FROM entry_line'), [{ food_id: id.ligne, kcal: 100 }]);
});

test('A7 aliments personnels et produits ne bougent pas, même au code d’un aliment de la table', async () => {
  const db = await fresh();
  await db.script(`
    INSERT INTO food (source, name, kcal) VALUES ('personal', 'Barre maison', 400);
    INSERT INTO food (source, source_code, name, kcal) VALUES ('off', '9104', 'Yaourt test', 60), ('off', '3000000000001', 'Soda test', 42);
    INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (2, 'pot', 'autre', 125, 'package');`);
  await applyReference(db, V1);
  await applyReference(db, { ...V1, version: 'v2' });
  assert.deepEqual(await db.all('SELECT name, source, kcal FROM food ORDER BY name'), [
    { name: 'Barre maison', source: 'personal', kcal: 400 },
    { name: 'Riz blanc, cuit', source: 'ciqual', kcal: 155 },
    { name: 'Soda test', source: 'off', kcal: 42 },
    { name: 'Tomate, crue', source: 'ciqual', kcal: 19.2 },
    { name: 'Yaourt test', source: 'off', kcal: 60 },
  ]);
  assert.deepEqual(await db.all('SELECT label, amount FROM food_unit WHERE food_id = 2'), [{ label: 'pot', amount: 125 }]);
});

test('A7 une mise à jour qui échoue laisse la version d’avant, entière', async () => {
  const db = await fresh();
  await applyReference(db, V1);
  const before = await db.all('SELECT * FROM food_current');
  await assert.rejects(
    applyReference(db, { version: 'v2', foods: [food('9104', 'Riz', { kcal: 1 })], units: [unit('9104', 'bol', -150, 1)] }),
    /constraint/i,
  );
  assert.equal(await referenceVersion(db), 'v1');
  assert.deepEqual(await db.all('SELECT * FROM food_current'), before);
  assert.equal((await unitsOf(db, '20385')).length, 2);
});
