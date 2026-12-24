import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addWater, setWater, waterOn } from './water.ts';

const D = '2026-12-24';

test('S9 l’eau s’ajoute au jour, se corrige, et zéro efface la ligne', async () => {
  const db = openNode();
  await openSchema(db);
  assert.equal(await waterOn(db, D), 0);
  await addWater(db, D, 250);
  await addWater(db, D, 500);
  await addWater(db, '2026-12-23', 330);
  assert.equal(await waterOn(db, D), 750);
  await setWater(db, D, 1200);
  assert.equal(await waterOn(db, D), 1200);
  await setWater(db, D, 0);
  assert.deepEqual(await db.all('SELECT * FROM water'), [{ day: '2026-12-23', ml: 330 }]);
});
