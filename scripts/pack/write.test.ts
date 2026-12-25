import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import type { PackProduct } from './read.ts';
import { buildPack } from './write.ts';

const product = (code: string, name: string, brand: string | null = null): PackProduct => ({
  code, name, brand, basis: 'g', kcal: 387, protein: 8, carbs: 65, fat: 10, fiber: null, sugars: 0, salt: 0.11,
  serving: 30, content: null, image: 'front_fr.4', dish: 0, family: 'refined_grain', scans: 9,
});
const products = [product('00018166', 'Biscuits aux œufs', 'Bjorg'), product('3000000000011', 'Pâtes complètes')];

function open(bytes: Uint8Array) {
  const db = new DatabaseSync(':memory:');
  db.deserialize(bytes);
  return db;
}

test('P10 le fichier rend les produits dans l’ordre des scans ; une valeur inconnue reste NULL', () => {
  const { bytes, version } = buildPack(products);
  const db = open(bytes);
  assert.deepEqual({ ...db.prepare('SELECT * FROM product WHERE id = 1').get() }, {
    id: 1, code: '00018166', name: 'Biscuits aux œufs', brand: 'Bjorg', basis: 'g', kcal: 387, protein: 8, carbs: 65,
    fat: 10, fiber: null, sugars: 0, salt: 0.11, serving: 30, content: null, image: 'front_fr.4', dish: 0, family: 'refined_grain',
  });
  assert.deepEqual({ ...db.prepare('SELECT * FROM meta').get() }, { key: 'version', value: version });
  db.close();
});

test('P12 chaque produit se cherche par les racines de son nom et de sa marque', () => {
  const db = open(buildPack(products).bytes);
  const find = (stems: string) => db.prepare('SELECT rowid AS id FROM product_search WHERE product_search MATCH ?').all(stems).map((r) => r.id);
  assert.deepEqual([find('biscuit oeuf bjorg'), find('pate'), find('comp*'), find('œufs')], [[1], [2], [2], []]);
  db.close();
});

test('P10 même contenu, mêmes octets et même version ; un changement en donne une autre', () => {
  const [a, b] = [buildPack(products), buildPack(products)];
  assert.ok(Buffer.from(a.bytes).equals(b.bytes));
  assert.equal(a.version, b.version);
  assert.notEqual(buildPack(products.toReversed()).version, a.version);
  assert.notEqual(buildPack([{ ...products[0]!, salt: null }, products[1]!]).version, a.version);
});
