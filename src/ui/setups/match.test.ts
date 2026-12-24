import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deltaText, matching } from './match.ts';

test('C7 les setups se cherchent sans accents ni casse, dans l’ordre reçu', () => {
  const all = [{ name: 'Mes cibles' }, { name: 'Été, sèche' }, { name: 'Sèche 2' }];
  const names = (query: string) => matching(all, query).map(({ name }) => name);
  assert.deepEqual(names('SECHE'), ['Été, sèche', 'Sèche 2']);
  assert.deepEqual(names('sèche ete'), ['Été, sèche']);
  assert.deepEqual(names('  '), ['Mes cibles', 'Été, sèche', 'Sèche 2']);
  assert.deepEqual(names('quinoa'), []);
});

test('C9 chaque objectif dit son écart à la dépense', () => {
  assert.deepEqual([-0.25, 0, 0.1].map((delta) => deltaText(delta).replace(/\s/g, ' ')), [
    '25 % sous ta dépense',
    'Autant que ta dépense',
    '10 % au-dessus de ta dépense',
  ]);
});
