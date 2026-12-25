import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emojiOf, emojisOf } from './emoji.ts';

test('A15 visuels : un dessin par aliment courant, au pluriel, avec accents, ou en deux mots', () => {
  const cases: [string, string | null][] = [
    ['Oeuf cru', '🥚'], ['Œufs brouillés', '🥚'], ['Riz blanc, cuit, sans sel ajouté', '🍚'], ['Tomate, crue', '🍅'], ['Pâtes sèches, cuites', '🍝'],
    ['Pomme, crue', '🍎'], ['Pomme de terre, bouillie', '🥔'], ['Petits pois, appertisés', '🫛'], ['Patate douce, cuite', '🍠'], ['Skyr nature', '🥛'],
    ['Nutella', '🍫'], ['Cristaline', '💧'], ['Poulet, filet, rôti', '🍗'], ['Xyzzy', null],
  ];
  for (const [name, drawing] of cases) assert.equal(emojiOf(name), drawing, name);
});

test('A15 visuels : le dessin suit l’aliment, pas sa préparation ni un mot qui lui ressemble', () => {
  const cases: [string, string | null][] = [
    // La préparation ne compte pas.
    ["Fenouil, bouilli/cuit à l'eau", '🥬'], ["Homard, bouilli/cuit à l'eau", '🦞'], ["Anchois, filets, marinés à l'huile", '🐟'],
    ['Litchi, au sirop léger, appertisé', null], ['Boisson gazeuse aromatisée, sans fruit, sans sucres ajoutés', '🥤'], ['Hoki, tout lieu de pêche, cru', '🐟'],
    // Deux mots en disent plus qu'un.
    ['Pâte à tartiner chocolat et noisette', '🍫'], ['Pâté de campagne', '🥓'], ["Pâte d'amande", '🍬'], ['Pain au chocolat', '🥐'], ['Chou à la crème', '🍰'],
    ['Eau de vie de fruits', '🥃'], ['Beurre de cacahuète', '🥜'], ['Salade de fruits, crue', '🍎'], ['Fromage de tête', '🥓'], ['Fromage blanc nature', '🥛'],
    ['Coquille Saint-Jacques, noix et corail, crue', '🦪'], ['Crème glacée vanille', '🍦'], ['Crème fraîche épaisse', '🥛'], ['Crème dessert vanille', '🍮'],
    ['Haricot vert, cuit', '🫛'], ['Haricot rouge, cuit', '🫘'], ["Boisson à l'avoine, nature", '🥛'], ['Omelette norvégienne', '🍦'], ['Galette de riz soufflé', '🍘'],
    ['Fruits de mer', '🦐'], ['Coeur de palmier', '🥗'], ["Caviar d'aubergine", '🍆'], ['Protein bar', '🍫'], ['Beurre bio de cacahuète', '🥜'], ['Levure de bière', '🌾'],
    // Un mot anglais, fréquent chez Open Food Facts ; et « réduit en sel » n'est pas du sel.
    ['Dark chocolate 70%', '🍫'], ['Jambon -25% de sel', '🥓'], ['Le Supérieur -25% de Sel', null],
    // Ce qui n'avait pas de dessin.
    ['Coulommiers', '🧀'], ['Cheval, faux-filet cru', '🥩'], ['Farine de blé', '🌾'], ['Courge butternut', '🎃'], ['Pastis', '🥃'], ['Escargot en sauce', '🐌'],
  ];
  for (const [name, drawing] of cases) assert.equal(emojiOf(name), drawing, name);
});

test('J27 A15 visuels : un repas montre ses aliments, le plus calorique d’abord, quatre au plus, sans doublon', () => {
  const line = (name: string, kcal: number | null) => ({ name, amounts: { kcal } });
  assert.deepEqual(emojisOf([line('Oeuf cru', 140), line('Riz', 233), line('Riz soufflé', 10), line('Tomate', null)]), ['🍚', '🥚', '🍅']);
  assert.equal(emojisOf(['Oeuf', 'Riz', 'Tomate', 'Pomme', 'Pain'].map((name) => line(name, 1))).length, 4);
  assert.deepEqual(emojisOf([line('Produit 3000000000007', null)]), []);
});
