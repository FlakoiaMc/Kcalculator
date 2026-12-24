import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtKcal } from '../../core/format.ts';
import { additionText, guideFigure, macroFigure, macroText, sumText, workoutText, type Mode } from './amounts.ts';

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
});

test('S7, C21 l’addition ne montre que les morceaux qui existent', () => {
  const text = (sport: number, report: number) => plain(additionText({ base: 1961, sport, report }, 633));
  assert.equal(text(0, 0), '1 961 − 633');
  assert.equal(text(510, 0), '1 961 + 510 sport − 633');
  assert.equal(text(0, 200), '1 961 + 200 report − 633');
  assert.equal(text(510, 200), '1 961 + 510 sport + 200 report − 633');
});

test('S7, C20 une séance dit ce qu’elle ajoute au jour, ou « déjà comptée »', () => {
  assert.equal(plain(workoutText(637.7, { sport_mode: 'daily', delta: -0.2 })), '510 kcal');
  assert.equal(workoutText(637.7, { sport_mode: 'included', delta: -0.2 }), 'déjà comptée');
  assert.equal(plain(workoutText(637.7, null)), '638 kcal'); // sans cible, rien à compter : ses calories nettes
});
