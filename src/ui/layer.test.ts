import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextShown, type Shown } from './layer.ts';
import type { Layer } from './nav.ts';

const sheet = (id: number): Layer => ({ id, kind: 'sheet', sheet: { name: 'add' } });
const screen = (id: number): Layer => ({ id, kind: 'screen', screen: { name: 'targets' } });
const brief = (shown: readonly Shown[]) =>
  shown.map(({ layer, leaving, quiet }) => `${layer.id}${leaving ? ' sort' : ''}${quiet ? ' sans bruit' : ''}`);

test('pile : un écran fermé reste affiché le temps de sa sortie, au-dessus des autres', () => {
  const open = nextShown([], [screen(1), sheet(2)], false);
  assert.deepEqual(brief(open), ['1', '2']);
  assert.deepEqual(brief(nextShown(open, [screen(1)], false)), ['1', '2 sort']);
});

test('pile : l’écran ouvert en fermant la feuille est déjà en place quand elle descend', () => {
  const open = nextShown([], [sheet(2)], false);
  assert.deepEqual(brief(nextShown(open, [screen(3)], false)), ['3 sans bruit', '2 sort']);
});

test('pile : après le geste retour, déjà animé par iOS, rien ne sort une seconde fois', () => {
  const open = nextShown([], [screen(1), sheet(2)], false);
  assert.deepEqual(brief(nextShown(open, [screen(1)], true)), ['1']);
});

test('pile : un écran mis à jour garde sa place et son arrivée', () => {
  const open = nextShown([], [sheet(2)], false);
  const updated: Layer = { id: 2, kind: 'sheet', sheet: { name: 'add', entryId: 9 } };
  const [first] = nextShown(open, [updated], false);
  assert.deepEqual(first, { layer: updated, leaving: false, quiet: false });
});
