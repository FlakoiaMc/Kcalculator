import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lineName, weightText } from './lineName.ts';

const g = (quantity: number, unit_label = 'g', unit_amount = 1) => ({ quantity, unit_label, unit_amount, basis: 'g' as const });
/** Les espaces insécables se lisent mal dans un essai. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ');

test('J35 le nom court d’un aliment garde son état ; ce qui le décrit sans le changer passe derrière', () => {
  assert.deepEqual(lineName('Aubergine, cuite'), ['Aubergine cuite', '']);
  assert.deepEqual(lineName('Aubergine cuite'), ['Aubergine cuite', '']);
  assert.deepEqual(lineName('Bœuf haché, 15 %'), ['Bœuf haché, 15 %', '']);
  assert.deepEqual(lineName('Riz blanc, cuit, sans sel ajouté'), ['Riz blanc cuit', 'sans sel ajouté']);
  assert.deepEqual(lineName('Tomate sans précision, crue (aliment moyen)'), ['Tomate crue', '']);
  assert.deepEqual(lineName("Pomme de terre, bouillie/cuite à l'eau"), ['Pomme de terre', "bouillie/cuite à l'eau"]);
  assert.deepEqual(lineName('Banane, chair sans peau, crue'), ['Banane crue', 'chair sans peau']);
  assert.deepEqual(lineName('Pain blanc (par ex. : baguette, boule…)'), ['Pain blanc (par ex. : baguette, boule…)', '']);
  assert.deepEqual(lineName(''), ['', '']);
});

test('J35 ce qui en ferait un autre aliment reste dans son nom : un blanc n’est pas un œuf, une graine n’est pas une courge', () => {
  assert.deepEqual(lineName("Oeuf, blanc (blanc d'oeuf), cru"), ['Oeuf, blanc cru', '']);
  assert.deepEqual(lineName('Tomate, concentré, appertisé'), ['Tomate, concentré', 'appertisé']);
  assert.deepEqual(lineName('Courge, graine, séchée'), ['Courge, graine', 'séchée']);
  assert.deepEqual(lineName('Boeuf, steak haché 15% MG cuit'), ['Boeuf, steak haché 15% MG cuit', '']);
  assert.deepEqual(lineName('Canard, cuisse avec peau, sans os, crue'), ['Canard, cuisse avec peau crue', 'sans os']);
  assert.deepEqual(lineName('Champignon, pleurote, crue'), ['Champignon, pleurote crue', '']);
});

test('J35 J2 la quantité d’une rangée est un poids, à l’unité ; un petit poids garde ce qui le distingue de zéro', () => {
  const said = (line: Parameters<typeof weightText>[0]) => plain(weightText(line));
  assert.equal(said(g(62.526)), '63 g');
  assert.equal(said(g(1250)), '1 250 g');
  assert.equal(said(g(7.81)), '7,8 g');
  assert.equal(said(g(0.25)), '0,25 g');
  assert.equal(said(g(0.003)), '< 0,01 g');
  assert.equal(said(g(2, 'œuf sans coquille', 50)), '100 g');
  assert.equal(said({ ...g(25, 'cl', 10), basis: 'ml' }), '250 ml');
  assert.equal(said({ ...g(1.5), basis: 'piece' }), '1,5 pièce');
  assert.equal(said({ ...g(2), basis: 'piece' }), '2 pièces');
});
