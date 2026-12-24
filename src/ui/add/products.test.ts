import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { smallPack } from '../../db/pack.fixture.ts';
import { packAnswers } from './products.ts';

test('P12 un produit déjà dans food porte sa fiche, la personnelle d’abord', async () => {
  const pack = await smallPack(
    [
      { code: '1', name: 'Skyr nature' },
      { code: '2', name: 'Skyr vanille' },
      { code: '3', name: 'Skyr coco' },
    ],
    'essai',
  );
  const db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (id, source, source_code, name, basis) VALUES
    (11, 'personal', '1', 'Skyr', 'g'), (12, 'off', '1', 'Skyr nature', 'g'), (13, 'off', '2', 'Skyr vanille', 'g')`);
  const answers = await packAnswers(pack, db, 'skyr');
  assert.deepEqual(answers.map(({ code, foodId }) => [code, foodId]).toSorted(), [['1', 11], ['2', 13], ['3', undefined]]);
  assert.deepEqual(await packAnswers(pack, db, 'xqzw'), []);
});
