import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calm } from './productName.ts';

test('P3 un nom de produit tout en capitales se lit en minuscules ; un sigle ou un nom déjà écrit ne bouge pas', () => {
  const expected: Record<string, string> = {
    ...{ 'MOUSSAKA AU BŒUF': 'Moussaka au bœuf', 'CÉRÉALES ET GRAINES': 'Céréales et graines', '100% CACAHUETES': '100% Cacahuetes' },
    ...{ BN: 'BN', 'M&M’S': 'M&M’S', 'Skyr': 'Skyr', 'Pâtes BIO': 'Pâtes BIO', 'FIGUE & Son': 'FIGUE & Son', '': '' },
  };
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((name) => [name, calm(name)])), expected);
});
