import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { clearState, readState, writeState } from './state.ts';

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};

test('D4 un brouillon se relit tel quel, se remplace, puis s’efface', async () => {
  const db = await fresh();
  assert.equal(await readState(db, 'draft.search'), undefined);
  await writeState(db, 'draft.search', { text: 'riz bla', entryId: 3, line: null });
  assert.deepEqual(await readState(db, 'draft.search'), { text: 'riz bla', entryId: 3, line: null });
  await writeState(db, 'draft.search', { text: 'riz blanc' });
  assert.deepEqual(await readState(db, 'draft.search'), { text: 'riz blanc' });
  await writeState(db, 'draft.food', { name: 'Barre' });
  await clearState(db, 'draft.search');
  assert.equal(await readState(db, 'draft.search'), undefined);
  assert.deepEqual(await readState(db, 'draft.food'), { name: 'Barre' });
});

test('D4 une valeur « vide » écrite n’est pas confondue avec une valeur absente', async () => {
  const db = await fresh();
  for (const value of [null, false, 0, '']) {
    await writeState(db, 'rollover', value);
    assert.equal(await readState(db, 'rollover'), value);
  }
});

test('D2 remplacer un réglage date son changement', async () => {
  const db = await fresh();
  await writeState(db, 'display', { mode: 'remaining' });
  await db.run("UPDATE app_state SET updated_at = '2026-01-01T00:00:00Z'");
  await writeState(db, 'display', { mode: 'eaten' });
  const { updated_at } = (await db.get<{ updated_at: string }>('SELECT updated_at FROM app_state'))!;
  assert.match(updated_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.notEqual(updated_at, '2026-01-01T00:00:00Z');
});
