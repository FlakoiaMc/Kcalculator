import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtKcal } from '../../core/format.ts';
import { additionText, guideFigure, macroFigure, sumText, type Mode } from './amounts.ts';

/** Les espaces insécables se lisent mal dans un essai. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

test('J19 un total qui ignore des lignes dit « au moins » ; s’il les ignore toutes, « ? »', () => {
  const text = (total: number, unknown: number, lines: number) => plain(sumText(fmtKcal, total, unknown, lines));
  assert.equal(text(395.54, 0, 3), '396 kcal');
  assert.equal(text(395.54, 1, 4), 'au moins 396 kcal');
  assert.equal(text(0, 2, 2), '? kcal');
  assert.equal(text(0, 0, 0), '? kcal'); // analyse en attente : rien n'est connu
  assert.equal(text(0, 0, 1), '0 kcal'); // un thé
});

test('J23 fibres, sucres et sel face au repère, chacun avec ses inconnues ; le sel garde une décimale', () => {
  const text = (...p: Parameters<typeof guideFigure>) => {
    const { prefix, value, state } = guideFigure(...p);
    return plain([prefix, value, state].filter(Boolean).join(' '));
  };
  assert.equal(text('fiber', 12.4, 0, 3), '12 g viser 30 g');
  assert.equal(text('sugars', 48.2, 1, 3), 'au moins 48 g 100 g au plus');
  assert.equal(text('salt', 4.23, 0, 3), '4,2 g 5 g au plus');
  assert.equal(text('salt', 0, 3, 3), '? g 5 g au plus'); // aucune ligne connue : jamais zéro
  assert.equal(guideFigure('salt', 0, 3, 3).ratio, null);
  assert.equal(guideFigure('fiber', 15, 0, 1).ratio, 0.5);
});

test('J11 J19 la carte d’une macro : restant, mangé, de trop, sans cible, et ce qu’elle ignore', () => {
  const text = (eaten: number, target: number | null, unknown: number, mode: Mode, feminine = true) => {
    const { prefix, value, goal, state } = macroFigure({ eaten, target, unknown, mode, feminine });
    return plain([prefix, value, goal, state].filter(Boolean).join(' '));
  };
  assert.equal(text(18.4, 140, 0, 'remaining'), '122 g restantes');
  assert.equal(text(54, 136, 0, 'eaten', false), '54 / 136 g mangés');
  assert.equal(text(18.4, null, 0, 'remaining'), '18 g mangées');
  assert.equal(text(150, 140, 0, 'remaining'), '10 g de trop');
  assert.equal(text(18.4, 140, 1, 'remaining'), 'au plus 122 g restantes');
  assert.equal(text(18.4, 140, 1, 'eaten'), 'au moins 18 / 140 g mangées');
  assert.equal(text(150, 140, 1, 'remaining'), 'au moins 10 g de trop');
  assert.equal(text(0, 140, 1, 'eaten'), '? / 140 g mangées'); // une photo en attente : jamais zéro
  assert.equal(text(0, null, 1, 'eaten'), '? g mangées');
  assert.equal(text(18.4, null, 1, 'remaining'), 'au moins 18 g mangées');
  assert.equal(text(0, 140, 1, 'remaining'), 'au plus 140 g restantes');
});

test('J25 C21 l’addition : la cible, le report s’il existe, le mangé', () => {
  const text = (report: number) => plain(additionText({ base: 1961, report }, 633));
  assert.equal(text(0), '1 961 − 633');
  assert.equal(text(200), '1 961 + 200 report − 633');
});
