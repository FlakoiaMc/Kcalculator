import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floorText } from './floor.ts';

test('C17 sous le métabolisme de base, arrondi au-dessus, la phrase du PRD ; à ce niveau ou plus haut, rien', () => {
  const plain = (kcal: number, bmr: number) => floorText(kcal, bmr)?.replace(/\s/g, ' ');
  assert.equal(plain(1657, 1717.2), "1 657 kcal, c'est moins que ce que ton corps dépense au repos : 1 718 kcal.");
  assert.equal(plain(1717, 1717.2), "1 717 kcal, c'est moins que ce que ton corps dépense au repos : 1 718 kcal.");
  assert.equal(floorText(1718, 1717.2), null);
  assert.equal(floorText(1718, 1718), null);
});
