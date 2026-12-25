import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { RecipeTables } from '../../recipes/tables.ts';
import { picturedOf } from './pictured.ts';

const TABLES = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const ciqual = (source_code: string) => ({ source: 'ciqual', source_code, image_url: null }) as const;
const keyOf = (name: string, code: string) => picturedOf(TABLES, name, ciqual(code)).key;

test('A19 R23 l’image d’un aliment est celle de l’ingrédient de son nom, le plus simple : du riz, et non du riz au lait', () => {
  assert.equal(keyOf('Riz blanc, cuit, sans sel ajouté', '9104'), 'rice');
  assert.equal(keyOf('Tomate sans précision, crue (aliment moyen)', '20385'), 'tomato');
  assert.equal(keyOf('Oignon, cru', '20034'), 'onion');
  assert.equal(keyOf('Oeuf cru', '22000'), 'egg');
});

test('A19 seul le début du nom compte : une pizza au jambon n’est pas du jambon, un litchi n’est pas un longane', () => {
  assert.equal(keyOf('Manioc, racine cuite', '54034'), 'yuca');
  assert.equal(keyOf('Pizza au speck ou jambon cru, préemballée', '26274'), null);
  assert.equal(keyOf('Litchi, chair sans peau, sans noyau, cru', '13023'), null);
});

test('A19 un produit garde son emballage ; sans table ni fiche, son nom seul reste, pour son dessin', () => {
  const image_url = 'https://images.openfoodfacts.org/images/products/1/front.200.jpg';
  assert.deepEqual(picturedOf(TABLES, 'Barre inconnue', { source: 'off', source_code: '3000000000007', image_url }), { name: 'Barre inconnue', key: null, image_url });
  assert.deepEqual(picturedOf(null, 'Riz', undefined), { name: 'Riz', key: null, image_url: null });
  assert.equal(picturedOf(TABLES, 'aubergine', null).key, 'aubergine'); // un ingrédient sans aliment, connu par son nom
});
