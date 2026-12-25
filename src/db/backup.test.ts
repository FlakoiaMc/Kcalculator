import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { FoodInput } from '../core/types.ts';
import { BODY_PHOTOS, readBodyPhotos } from './analysis.ts';
import { BackupError, backupName, backupStatus, describe, inspect, looksLikeSqlite, replaceAll, summary, withoutWal } from './backup.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { addFood, createEntry, dayView, entryView, removeEntry } from './journal.ts';
import { openSchema, type Migration } from './migrate.ts';
import { openNode } from './node.ts';
import { readState, writeState } from './state.ts';
import { saveTargets } from './targets.ts';

const BAR: FoodInput = {
  ...{ name: 'Barre maison', basis: 'g', unit: null },
  ...{ kcal: 400, protein: 8, carbs: 60, fat: 14.2, fiber: null, sugars: null, salt: null },
};
const grams = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });

const folder = await mkdtemp(join(tmpdir(), 'kcal-sauvegarde-'));
after(() => rm(folder, { recursive: true }));

async function filled(days: readonly string[], options?: Parameters<typeof openSchema>[1], path?: string): Promise<Db> {
  const db = openNode(path);
  await openSchema(db, options);
  const bar = await createFood(db, BAR);
  for (const day of days) await addFood(db, await createEntry(db, { day, time: '12:30' }), bar, grams(40));
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, days[0]!);
  return db;
}

/** Tout ce que la base contient, table par table. */
async function dump(db: Db) {
  const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name");
  const rows: Record<string, unknown> = {};
  for (const { name } of tables) rows[name] = await db.all(`SELECT * FROM ${name}`);
  return rows;
}

const refused = (reason: string) => (error: unknown) => error instanceof BackupError && error.reason === reason;
const live = () => filled(['2026-12-20', '2026-12-24']);

test('D6 le fichier porte la date du jour', () => {
  assert.equal(backupName('2026-12-24'), 'kcalculator-2026-12-24.db');
});

test('D6 Réglages dit la date du dernier export, et le propose passé 30 jours', () => {
  const today = '2026-12-24';
  const status = (last?: string, first: string | null = null) => backupStatus(last, first, today);
  assert.deepEqual(status('2026-12-24'), { text: "Dernière sauvegarde aujourd'hui.", due: false });
  assert.deepEqual(status('2026-12-23'), { text: 'Dernière sauvegarde hier.', due: false });
  assert.deepEqual(status('2026-11-24'), { text: 'Dernière sauvegarde il y a 30 jours.', due: false });
  assert.deepEqual(status('2026-11-20'), { text: 'Dernière sauvegarde il y a 34 jours.', due: true });
  // Un voyage vers l'ouest : le dernier export est « demain ».
  assert.deepEqual(status('2026-12-25'), { text: "Dernière sauvegarde aujourd'hui.", due: false });
  assert.deepEqual(status(undefined), { text: 'Aucune sauvegarde.', due: false });
  assert.deepEqual(status(undefined, '2026-11-24'), { text: 'Aucune sauvegarde.', due: false });
  assert.deepEqual(status(undefined, '2026-11-23'), { text: 'Aucune sauvegarde.', due: true });
});

test('D7 la confirmation annonce les entrées et les dates', () => {
  const say = (entries: number, from: string | null, to: string | null, here: number) =>
    describe({ entries, from, to }, { entries: here, from: null, to: null });
  assert.equal(
    say(412, '2026-03-03', '2026-12-24', 128),
    '412 entrées, du 3 mars au 24 décembre 2026. Les 128 entrées de cet iPhone seront remplacées.',
  );
  assert.equal(say(1412, '2025-03-01', '2026-12-24', 1), "1\u202f412 entrées, du 1er mars 2025 au 24 décembre 2026. L'entrée de cet iPhone sera remplacée.");
  assert.equal(say(1, '2026-12-24', '2026-12-24', 0), "1 entrée, le 24 décembre 2026. Cet iPhone n'a aucune entrée.");
  assert.equal(say(0, null, null, 2), 'Aucune entrée. Les 2 entrées de cet iPhone seront remplacées.');
});

test('D7 un fichier en mode WAL se corrige dans une copie ; les autres passent tels quels', async () => {
  const path = join(folder, 'wal.db');
  const db = await filled(['2026-12-24'], undefined, path);
  await db.all('PRAGMA journal_mode = WAL');
  await db.close();
  const bytes = new Uint8Array(await readFile(path));
  assert.deepEqual([bytes[18], bytes[19]], [2, 2]);
  const fixed = withoutWal(bytes);
  assert.deepEqual([fixed[18], fixed[19], bytes[18]], [1, 1, 2]);
  assert.equal(withoutWal(fixed), fixed);
  assert.equal(looksLikeSqlite(fixed), true);
  assert.equal(looksLikeSqlite(new TextEncoder().encode('Une photo de vacances')), false);
  assert.equal(looksLikeSqlite(new Uint8Array()), false);
});

test('D7 scénario, étape 12 : supprimer, exporter, puis tout retrouver dans une autre base', async () => {
  const db = await filled(['2026-12-23', '2026-12-24']);
  const photo = await createEntry(db, { day: '2026-12-24', time: '20:00' });
  await db.run("INSERT INTO analysis (entry_id, kind) VALUES (?, 'photo')", [photo]);
  await removeEntry(db, photo);
  assert.deepEqual(await db.all('SELECT * FROM analysis'), []);
  await db.run('DELETE FROM food');
  const [snack] = (await dayView(db, '2026-12-23')).entries;
  assert.equal(snack!.total.kcal, 160);

  const path = join(folder, 'export.db');
  await db.run('VACUUM INTO ?', [path]);
  const file = openNode(path);
  const target = await live();
  assert.deepEqual(await inspect(file, target), { entries: 2, from: '2026-12-23', to: '2026-12-24' });
  await replaceAll(target, file);
  assert.deepEqual(await dump(target), await dump(db));
  assert.equal((await entryView(target, snack!.total.entry_id))!.total.kcal, 160);
  assert.deepEqual(await target.all('PRAGMA foreign_key_check'), []);
  const sums = 'SELECT d.kcal AS a, TOTAL(e.kcal) AS b FROM day_total d JOIN entry_total e USING (day) GROUP BY day';
  for (const { a, b } of await target.all<{ a: number; b: number }>(sums)) assert.equal(a, b);
  await file.close();
});

test('D7 un fichier sain remplace tout, ses brouillons exceptés, et la base reste utilisable', async () => {
  const [db, file] = [await live(), await filled(['2026-03-03', '2026-06-01', '2026-12-24'])];
  await writeState(file, 'export.last', '2026-12-24');
  await writeState(file, 'draft.search', { value: 'riz' });
  await writeState(db, 'draft.food', { value: 'pain' });
  assert.deepEqual(await inspect(file, db), { entries: 3, from: '2026-03-03', to: '2026-12-24' });
  await replaceAll(db, file);
  assert.deepEqual(await summary(db), await summary(file));
  assert.equal(await readState(db, 'export.last'), '2026-12-24');
  assert.deepEqual(await db.all("SELECT key FROM app_state WHERE key LIKE 'draft.%'"), []);
  await createEntry(db, { day: '2026-12-25', time: '12:00' });
  await assert.rejects(db.run('INSERT INTO entry_line (entry_id, position, name, quantity) VALUES (999, 0, ?, 1)', ['Rien']), /FOREIGN KEY/);
});

test('D7 un fichier étranger est refusé', async () => {
  const db = await live();
  const empty = openNode();
  await assert.rejects(inspect(empty, db), refused('foreign'));
  assert.deepEqual(await empty.all('SELECT * FROM sqlite_schema'), [], "le contrôle n'en fait pas une base KCalculator");

  const other = openNode();
  await other.script('CREATE TABLE contact (name TEXT); PRAGMA user_version = 1');
  await assert.rejects(inspect(other, db), refused('foreign'));
  await other.script('PRAGMA user_version = 40');
  await assert.rejects(inspect(other, db), refused('foreign'));

  // La bonne base, avec quelque chose en plus ou en moins.
  for (const change of [
    'CREATE TRIGGER piege AFTER INSERT ON entry BEGIN DELETE FROM entry; END',
    'CREATE TABLE contact (name TEXT)',
    'DROP VIEW day_total',
    'ALTER TABLE water ADD COLUMN note TEXT',
  ]) {
    const file = await filled(['2026-12-24']);
    await file.script(change);
    await assert.rejects(inspect(file, db), refused('foreign'), change);
  }
});

test('D7 un fichier abîmé est refusé', async () => {
  const db = await live();
  const path = join(folder, 'sain.db');
  const days = Array.from({ length: 28 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
  await (await filled(days, undefined, path)).close();
  const healthy = await readFile(path);
  const page = healthy.readUInt16BE(16);
  const root = openNode(path);
  const { rootpage } = (await root.get<{ rootpage: number }>("SELECT rootpage FROM sqlite_schema WHERE name = 'entry_line'"))!;
  await root.close();

  const scratched = join(folder, 'abime.db');
  await writeFile(scratched, Buffer.from(healthy).fill(0xa5, (rootpage - 1) * page, rootpage * page));
  const cut = join(folder, 'coupe.db');
  await writeFile(cut, healthy.subarray(0, Math.floor(healthy.length / 2)));
  for (const name of [scratched, cut]) {
    const file = openNode(name);
    await assert.rejects(inspect(file, db), refused('damaged'), name);
    await file.close();
  }

  // Lisible, mais contraire à ses propres règles.
  const orphan = await filled(['2026-12-24']);
  await orphan.script('PRAGMA foreign_keys = OFF; UPDATE entry_line SET entry_id = 999');
  await assert.rejects(inspect(orphan, db), refused('damaged'));
  const negative = await filled(['2026-12-24']);
  await negative.script('PRAGMA ignore_check_constraints = ON; UPDATE entry SET portions = -1; PRAGMA ignore_check_constraints = OFF');
  await assert.rejects(inspect(negative, db), refused('damaged'));
});

test('D7 un fichier trop récent est refusé, un plus ancien passe par les migrations', async () => {
  const migrations: Migration[] = [
    { to: 2, sql: "ALTER TABLE water ADD COLUMN note TEXT NOT NULL DEFAULT 'vide'" },
    { to: 3, sql: 'CREATE TABLE mood (day TEXT PRIMARY KEY, word TEXT NOT NULL) STRICT' },
  ];
  const old = await filled(['2026-03-03'], { migrations: [] });
  await old.run("INSERT INTO water (day, ml) VALUES ('2026-03-03', 500)");
  const recent = await filled(['2026-12-24'], { migrations });
  await recent.run("INSERT INTO mood VALUES ('2026-12-24', 'bien')");

  await assert.rejects(inspect(recent, old), refused('newer'));

  assert.deepEqual(await inspect(old, recent, migrations), { entries: 1, from: '2026-03-03', to: '2026-03-03' });
  await replaceAll(recent, old);
  assert.deepEqual(await recent.all('SELECT * FROM water'), [{ day: '2026-03-03', ml: 500, note: 'vide' }]);
  assert.deepEqual(await recent.all('SELECT * FROM mood'), []);
});

test('D7 au moindre échec, la base en place reste', async () => {
  const [db, file] = [await live(), await filled(['2026-03-03'])];
  const before = await dump(db);
  // Le fichier se lit jusqu'à la dernière table, puis plus rien.
  const failing: Db = { ...file, all: (sql, params) => (/FROM "app_state"/.test(sql) ? Promise.reject(new Error('panne')) : file.all(sql, params)) };
  await assert.rejects(replaceAll(db, failing), /panne/);
  assert.deepEqual(await dump(db), before);

  // Une ligne que la base refuse, au milieu.
  await file.script('PRAGMA foreign_keys = OFF; UPDATE entry_line SET entry_id = 999');
  await assert.rejects(replaceAll(db, file), /FOREIGN KEY/);
  assert.deepEqual(await dump(db), before);
});

test('D7 l’import garde les photos de progression de cet iPhone : elles ne sont dans aucune sauvegarde', async () => {
  const here = [{ day: '2026-12-01', file: 'ici.jpg' }];
  const [mine, file] = [await live(), await filled(['2026-11-02'])];
  await writeState(mine, BODY_PHOTOS, here);
  await writeState(file, BODY_PHOTOS, [{ day: '2026-10-01', file: 'ailleurs.jpg' }]);
  await replaceAll(mine, file);
  assert.deepEqual(await readBodyPhotos(mine), here);

  const bare = await live();
  await replaceAll(bare, file);
  assert.deepEqual(await readBodyPhotos(bare), [], 'une image d’un autre iPhone ne s’affiche pas');
});

test('D7 D12 base disparue : la liste du fichier garde les photos de progression encore sur l’iPhone', async () => {
  const list = [{ day: '2026-10-01', file: 'encore-la.jpg' }];
  const [empty, file] = [openNode(), await filled(['2026-11-02'])];
  await writeState(file, BODY_PHOTOS, list);
  await openSchema(empty, { fill: (tx) => replaceAll(tx, file, { lost: true }) });
  assert.deepEqual(await readBodyPhotos(empty), list);
});
