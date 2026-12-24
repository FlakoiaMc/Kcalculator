import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryName } from './entryName.ts';

test('J8 sans nom choisi : les trois premières lignes, coupées à leur première virgule', () => {
  const lines = [
    'Oeuf cru',
    'Riz blanc, cuit, sans sel ajouté',
    'Tomate sans précision, crue (aliment moyen)',
    'Huile de colza',
  ];
  assert.equal(entryName('', lines), 'Oeuf cru, riz blanc, tomate sans précision');
  assert.equal(entryName('', lines.slice(1, 2)), 'Riz blanc');
});

test('J8 un nom choisi passe avant les lignes ; un nom fait d’espaces n’en est pas un', () => {
  assert.equal(entryName('Chili', ['Haricot rouge, cuit']), 'Chili');
  assert.equal(entryName('Chili ', []), 'Chili'); // iOS ajoute une espace après une suggestion
  assert.equal(entryName('  ', ['Haricot rouge, cuit']), 'Haricot rouge');
});

test('J8 un sigle garde ses majuscules, un nom perd la sienne dès la deuxième place', () => {
  const rest = (name: string) => entryName('', ['Lait', name]);
  assert.equal(rest('BN, goût chocolat'), 'Lait, BN');
  assert.equal(rest('M&M’s'), 'Lait, M&M’s');
  assert.equal(rest('Œuf dur'), 'Lait, œuf dur');
  assert.equal(rest('Épinard, cuit'), 'Lait, épinard');
  assert.equal(rest('7 Up'), 'Lait, 7 Up');
  assert.equal(entryName('', ['BN, goût chocolat', 'Lait']), 'BN, lait');
});

test('J8 une virgule décimale ne coupe pas le nom', () => {
  assert.equal(entryName('', ['Lait 1,5 % de matière grasse, UHT']), 'Lait 1,5 % de matière grasse');
});

test('J8 une coupe ne laisse pas de parenthèse ouverte', () => {
  const lines = ['Pain blanc (par ex. : baguette, boule…)', 'Gâteau (aliment moyen)'];
  assert.equal(entryName('', lines), 'Pain blanc, gâteau (aliment moyen)');
});

test('J8 une ligne vide avant sa virgule donne la suite de son nom ; vide partout, elle est sautée', () => {
  assert.equal(entryName('', [', chocolat noir, 70 %']), 'chocolat noir');
  assert.equal(entryName('', ['', 'Pomme, crue', ' , ', 'Poire', 'Banane']), 'Pomme, poire, banane');
});

test('J8 ni nom ni ligne : le repas est en attente', () => {
  assert.equal(entryName('', []), 'Repas en attente');
});
