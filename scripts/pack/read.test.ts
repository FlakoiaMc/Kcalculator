import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { before, test } from 'node:test';
import { type PackProduct, readExport } from './read.ts';

/** Vraie première ligne de l'export, puis un cas par piège. Des blocs de 7 octets coupent lettres et lignes. */
const bytes = readFileSync(new URL('fixtures/export.tsv', import.meta.url));
const stream = (data = bytes) =>
  Readable.from(Array.from({ length: Math.ceil(data.length / 7) }, (_, i) => data.subarray(i * 7, i * 7 + 7)));

let kept: PackProduct[];
let counts: Awaited<ReturnType<typeof readExport>>['counts'];
before(async () => {
  ({ products: kept, counts } = await readExport(stream(), 50));
});
const named = (name: string) => kept.find((product) => product.name === name);

test('P10 un produit complet : première marque, base, valeurs au centième, portion et contenu', () => {
  assert.deepEqual(kept[0], {
    code: '3017620422003', name: 'Nutella', brand: 'Ferrero', basis: 'g',
    kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: null, sugars: 56.3, salt: 0.11,
    serving: 15, content: 400, image: null, dish: 0, family: null, scans: 900,
  });
});

test('P10 les plus scannés d’abord ; à égalité, l’ordre des codes', () => {
  const scans = kept.map((product) => product.scans);
  assert.deepEqual(scans, scans.toSorted((a, b) => b - a));
  assert.deepEqual(kept.slice(-3).map((product) => product.code), ['3000000000141', '3000000000158', '3000000000165']);
});

test('P10 la limite garde les plus scannés', async () => {
  const { products } = await readExport(stream(), 3);
  assert.deepEqual(products, kept.slice(0, 3));
});

test('P10 nom : entités lues, caractères invisibles retirés, une espace au plus', () => {
  assert.ok(named('tomato&basil\'s "bio"'));
  assert.equal(named('Sliced Brioche')?.brand, 'Harrys');
  assert.ok(named('Égalité, premier code'));
});

test('P10 écarte : sans nom, sans lettre latine, macro absente, autre pays, ligne au mauvais nombre de colonnes', () => {
  for (const name of ['', 'Молоко', 'Sans lipides', 'Tahiti seulement', 'Colonne en trop']) assert.equal(named(name), undefined, name);
  assert.deepEqual(counts, { lines: 21, french: 19, malformed: 1, incomplete: 2, unreadable: 1, storeOrBadCode: 1, anomalies: 2, duplicates: 1 });
});

test('P2 aucun code de magasin ; un code court et le même complété de zéros font un seul produit, le plus scanné', () => {
  assert.equal(named('Pesé au rayon'), undefined);
  assert.equal(named('Pain long')?.code, '00018166');
  assert.equal(named('Pain court'), undefined);
});

test('P5 aucune anomalie ; l’alcool compte dans le calcul, comme pour un produit lu en ligne', () => {
  assert.equal(named('Kilojoules pour calories'), undefined);
  assert.equal(named('Bière sans son alcool'), undefined);
  assert.equal(named('Bière')?.kcal, 43);
});

test('P10 base : unité du contenu, sinon de la portion, sinon boisson, sinon 100 g', () => {
  const of = (name: string) => {
    const { basis, serving, content } = named(name)!;
    return [basis, serving, content];
  };
  assert.deepEqual(of('Bière'), ['ml', null, 1500]);
  assert.deepEqual(of('Lait par sa portion'), ['ml', 250, null]);
  assert.deepEqual(of('Jus par sa catégorie'), ['ml', null, null]);
  assert.deepEqual(of('Cacao en poudre'), ['g', null, null]);
  // Une portion en ml d'un produit pesé n'est pas un poids : absente, jamais devinée.
  assert.deepEqual(of('Sorbet pesé, servi au volume'), ['g', null, 500]);
});

test('P10 une colonne disparue de l’export arrête tout', async () => {
  const data = Buffer.from(bytes.toString().replace('\tunique_scans_n\t', '\tscans\t'));
  await assert.rejects(readExport(stream(data), 50), /unique_scans_n/);
});

test('P10 S17 chaque produit garde la fin de l’adresse de sa photo, s’il est un plat préparé, et sa famille', async () => {
  const [header = '', nutella = ''] = bytes.toString().split('\n');
  const names = header.trimEnd().split('\t');
  const row = (cells: Record<string, string>) => nutella.split('\t').map((old, i) => cells[names[i]!] ?? old).join('\t');
  const read = async (cells: Record<string, string>) => {
    const { products } = await readExport(stream(Buffer.from(`${header}\n${row(cells)}\n`)), 1);
    const { image, dish, family } = products[0]!;
    return [image, dish, family];
  };
  const front = 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_fr.633.200.jpg';
  assert.deepEqual(await read({ image_small_url: front, categories_tags: 'en:meals,en:pasta-dishes', food_groups_tags: 'en:composite-foods' }), ['front_fr.633', 1, 'dish']);
  // L'appli refait l'adresse depuis le code : rangée ailleurs, elle ne se garde pas.
  assert.deepEqual(await read({ image_small_url: front.replace('301/762', '301/763') }), [null, 0, null]);
});
