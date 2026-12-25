import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLine } from './ai.ts';
import { keptFrom, tidyLines } from './check.ts';

const line = (nom: string, grammes: number, rest: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne: 0, nom, grammes, quantite: grammes, unite: 'g', termes: [], alternatives: [], marque: '', etat: 'inconnu', origine: 'vue' },
  ...rest,
});
const tidy = (lines: AiLine[], foods: (number | null)[]) =>
  tidyLines(lines, foods).map(({ rank, foodId, line: { quantite, unite, grammes, origine } }) => [rank, foodId, quantite, unite, grammes, origine]);

test('I18 le même aliment deux fois : une ligne, à la place de la première', () => {
  const lines = [line('riz blanc', 100), line('poulet', 120), line('riz basmati', 50, { origine: 'supposee' })];
  assert.deepEqual(tidy(lines, [1, 2, 1]), [[0, 1, 150, 'g', 150, 'vue'], [1, 2, 120, 'g', 120, 'vue']]);
});

test('I18 même mesure : elles s’ajoutent ; mesures différentes : en grammes', () => {
  const egg = line('œuf', 50, { quantite: 1, unite: 'piece' });
  assert.deepEqual(tidy([egg, line('œuf', 100, { quantite: 2, unite: 'piece' })], [1, 1]), [[0, 1, 3, 'piece', 150, 'vue']]);
  assert.deepEqual(tidy([egg, line('œuf', 30)], [1, 1]), [[0, 1, 80, 'g', 80, 'vue']]);
});

test('I18 sans aliment trouvé, le nom, l’état et la marque décident', () => {
  const lines = [line('Sauce maison', 20), line('sauce  maison', 10), line('sauce maison', 10, { marque: 'Untel' })];
  assert.deepEqual(tidy(lines, [null, null, null]).map(([rank, , , , grams]) => [rank, grams]), [[0, 30], [2, 10]]);
});

test('I18 un poids nul se retire ; une pièce comptée sans poids reste', () => {
  const lines = [line('persil', 0), line('riz', 150, { grammes: 0 }), line('œuf', 0, { quantite: 2, unite: 'piece' }), line('huile', 10)];
  assert.deepEqual(tidy(lines, [1, 2, 3, 4]).map(([rank]) => rank), [1, 2, 3]);
  assert.deepEqual(tidy([line('persil', 0)], [1]), []);
});

test('I18 une ligne sans poids ne se réunit pas à une autre : le total serait faux', () => {
  assert.equal(tidy([line('œuf', 0, { quantite: 2, unite: 'piece' }), line('œuf', 55, { quantite: 1, unite: 'piece' })], [1, 1]).length, 2);
});

test('I18 une ligne gardée sous son numéro, au même nom et dans le même état, garde son aliment', () => {
  const first = [line('riz blanc', 100, { etat: 'cuit' }), line('semoule', 80), line('dinde', 100)];
  const second = [
    line('Riz Blanc', 180, { ligne: 1, etat: 'cuit' }), // un autre poids
    line('quinoa', 80, { ligne: 2 }), // un autre aliment
    line('dinde', 100, { ligne: 3, etat: 'cru' }), // un autre état
    line('huile d’olive', 10),
    line('beurre', 10, { ligne: 9 }), // un numéro inventé
  ];
  assert.deepEqual(keptFrom(first, second), [0, null, null, null, null]);
});
