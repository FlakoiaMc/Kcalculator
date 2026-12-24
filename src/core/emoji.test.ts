import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emojiOf, emojisOf } from './emoji.ts';

test('visuels : un dessin par aliment courant, au pluriel, avec accents, ou en deux mots', () => {
  const cases: [string, string | null][] = [
    ['Oeuf cru', '🥚'], ['Œufs brouillés', '🥚'], ['Riz blanc, cuit, sans sel ajouté', '🍚'], ['Tomate, crue', '🍅'], ['Pâtes sèches, cuites', '🍝'],
    ['Pomme, crue', '🍎'], ['Pomme de terre, bouillie', '🥔'], ['Petits pois, appertisés', '🫛'], ['Patate douce, cuite', '🍠'], ['Skyr nature', '🥛'],
    ['Nutella', '🍫'], ['Cristaline', '💧'], ['Poulet, filet, rôti', '🍗'], ['Xyzzy', null],
  ];
  for (const [name, drawing] of cases) assert.equal(emojiOf(name), drawing, name);
});

test('visuels : un repas montre ses aliments, le plus calorique d’abord, quatre au plus, sans doublon', () => {
  const line = (name: string, kcal: number | null) => ({ name, amounts: { kcal } });
  assert.deepEqual(emojisOf([line('Oeuf cru', 140), line('Riz', 233), line('Riz soufflé', 10), line('Tomate', null)]), ['🍚', '🥚', '🍅']);
  assert.equal(emojisOf(['Oeuf', 'Riz', 'Tomate', 'Pomme', 'Pain'].map((name) => line(name, 1))).length, 4);
  assert.deepEqual(emojisOf([line('Produit 3000000000007', null)]), []);
});
