import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLine } from './ai.ts';
import { diffLines } from './diff.ts';
import type { EntryLine } from './types.ts';

const current = (position: number, name: string, quantity: number, rest: Partial<EntryLine> = {}): EntryLine => ({
  ...{ id: 10 + position, entry_id: 1, position, food_id: 1, barcode: null, from_food_id: null, name, quantity, unit_label: 'g', unit_amount: 1 },
  ...{ basis: 'g', origin: 'seen', kcal: 1, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 },
  ...rest,
});
const answer = (ligne: number, nom: string, grammes: number, rest: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne, nom, grammes, quantite: grammes, unite: 'g', termes: [], alternatives: [], marque: '', etat: 'inconnu', origine: 'vue' },
  ...rest,
});
const RICE = current(0, 'Riz blanc, cuit, sans sel ajouté', 150);
const kinds = (lines: EntryLine[], answers: AiLine[]) =>
  diffLines(lines, answers).map(({ kind, checked, line, answer }) => [kind, checked, line?.name ?? answer!.nom]);

test('I14 gardée, changée, ajoutée, retirée', () => {
  const lines = [RICE, current(1, 'Poulet, filet, cuit', 120), current(2, 'Beurre doux', 10), current(3, 'Pomme de terre, cuite', 100)];
  const answers = [
    ...[answer(1, 'riz blanc', 150, { etat: 'cuit' }), answer(2, 'poulet, filet, cuit', 200)],
    ...[answer(4, 'pomme', 100), answer(0, 'yaourt nature', 125)],
  ];
  assert.deepEqual(kinds(lines, answers), [
    ['kept', true, RICE.name],
    ['changed', true, 'Poulet, filet, cuit'],
    ['removed', true, 'Beurre doux'],
    ['changed', true, 'Pomme de terre, cuite'],
    ['added', true, 'yaourt nature'],
  ]);
});

test('I14 ce qui touche une ligne saisie à la main est décoché', () => {
  const mine = { origin: 'user' as const };
  assert.deepEqual(kinds([current(0, 'Riz', 150, mine), current(1, 'Beurre', 10, mine)], [answer(1, 'riz', 100)]), [
    ['changed', false, 'Riz'],
    ['removed', false, 'Beurre'],
  ]);
});

test('I14 le numéro suit la ligne après un retrait ; un numéro répété est un ajout, celui d’une ligne disparue un ajout décoché', () => {
  const lines = [RICE, current(2, 'Beurre', 10)];
  assert.deepEqual(
    kinds(lines, [answer(3, 'beurre', 10), answer(1, 'riz blanc', 150), answer(1, 'lentilles', 50), answer(9, 'pain', 30)]),
    [['kept', true, RICE.name], ['kept', true, 'Beurre'], ['added', true, 'lentilles'], ['added', false, 'pain']],
  );
});

test('I14 mêmes mesures, même ligne : 200 ml, 2 œufs, 1 pièce ; un autre état change l’aliment', () => {
  const kind = (line: EntryLine, a: AiLine) => diffLines([line], [a])[0]!.kind;
  const milk = current(0, 'Lait', 200, { unit_label: 'ml', basis: 'ml' });
  assert.equal(kind(milk, answer(1, 'lait', 206, { quantite: 200, unite: 'ml' })), 'kept');
  const eggs = current(0, 'Oeuf cru', 2, { unit_label: 'œuf sans coquille', unit_amount: 50 });
  assert.equal(kind(eggs, answer(1, 'œuf', 110, { quantite: 2, unite: 'piece' })), 'kept');
  assert.equal(kind(eggs, answer(1, 'œuf', 150, { quantite: 3, unite: 'piece' })), 'changed');
  const pizza = current(0, 'Pizza', 1, { unit_label: 'pièce', basis: 'piece' });
  assert.equal(kind(pizza, answer(1, 'pizza', 400, { quantite: 1, unite: 'piece' })), 'kept');
  assert.equal(kind(RICE, answer(1, 'riz blanc', 150, { etat: 'cru' })), 'changed');
});
