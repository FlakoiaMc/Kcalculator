import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtKcal } from '../../core/format.ts';
import { macroText, sumText } from './amounts.ts';

/** Les espaces insécables se lisent mal dans un essai. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

test('J19 un total qui ignore des lignes dit « au moins » ; s’il les ignore toutes, « ? »', () => {
  const text = (total: number, unknown: number, lines: number) => plain(sumText(fmtKcal, total, unknown, lines));
  assert.equal(text(395.54, 0, 3), '396 kcal');
  assert.equal(text(395.54, 1, 4), 'au moins 396 kcal');
  assert.equal(text(0, 2, 2), '? kcal');
  assert.equal(text(0, 0, 0), '? kcal'); // analyse en attente : rien n'est connu
  assert.equal(text(0, 0, 1), '0 kcal'); // de l'eau
});

test('J11, J19 une macro suit le grand chiffre, avec ses propres inconnues', () => {
  const text = (eaten: number, target: number | null, unknown: number, mode: 'remaining' | 'eaten') =>
    plain(macroText({ eaten, target, unknown, mode }));
  assert.equal(text(18.4, 140, 0, 'remaining'), '122 g');
  assert.equal(text(18.4, 140, 1, 'remaining'), 'au plus 122 g');
  assert.equal(text(18.4, 140, 0, 'eaten'), '18 / 140 g');
  assert.equal(text(18.4, 140, 1, 'eaten'), 'au moins 18 / 140 g');
  assert.equal(text(152, 140, 0, 'remaining'), '12 g de trop');
  assert.equal(text(152, 140, 1, 'remaining'), 'au moins 12 g de trop');
  assert.equal(text(18.4, null, 0, 'remaining'), '18 g');
  assert.equal(text(18.4, null, 1, 'remaining'), 'au moins 18 g');
  // Rien de connu encore, une photo en attente : ni zéro, ni « au moins 0 » (règle 3).
  assert.equal(text(0, 140, 1, 'eaten'), '? / 140 g');
  assert.equal(text(0, null, 1, 'eaten'), '? g');
  assert.equal(text(0, 140, 1, 'remaining'), 'au plus 140 g');
});
