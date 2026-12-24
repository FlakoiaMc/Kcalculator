/** Le fichier livré, public/produits_fr.sqlite : à refaire par « npm run pack » si un de ces tests échoue. */
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { isStoreCode, normalizeBarcode } from '../../src/core/barcode.ts';
import { check } from '../../src/core/quality.ts';
import { prepare } from '../../src/core/search.ts';
import type { Values } from '../../src/core/types.ts';
import type { Db } from '../../src/db/db.ts';
import { openNode } from '../../src/db/node.ts';
import { PACK_PRODUCTS, PACK_VERSION } from '../../src/db/pack-version.ts';

type Row = Values & { id: number; code: string; name: string; brand: string | null };

const path = 'public/produits_fr.sqlite';
let db: Db;
let products: Row[];
before(async () => {
  db = openNode(path);
  products = (await db.all('SELECT * FROM product ORDER BY id')) as unknown as Row[];
});
after(() => db.close());

test('P10 15 Mo au plus, 50 000 produits au plus, sous la version que lit l’application', async () => {
  assert.ok(statSync(path).size <= 15_000_000);
  assert.ok(PACK_PRODUCTS > 40_000 && PACK_PRODUCTS <= 50_000);
  assert.equal(products.length, PACK_PRODUCTS);
  assert.deepEqual(await db.all('SELECT * FROM meta'), [{ key: 'version', value: PACK_VERSION }]);
  assert.deepEqual(await db.all('PRAGMA integrity_check'), [{ integrity_check: 'ok' }]);
});

test('P2 chaque code est normalisé, aucun n’est propre à un magasin', () => {
  assert.deepEqual(products.filter(({ code }) => normalizeBarcode(code) !== code || isStoreCode(code)), []);
});

test('P5 aucune anomalie, hors les calories de l’alcool, que le pack ne garde pas', () => {
  const odd = products.flatMap((product) => check(product).map((note) => ({ name: product.name, note })));
  const drinks = odd.filter(({ note }) => {
    const [, kcal, computed] = note.match(/^kcal (\d+) contre (\d+) calculées$/) ?? [];
    return Number(kcal) > Number(computed);
  });
  assert.deepEqual(odd.filter((one) => !drinks.includes(one)), []);
  assert.ok(drinks.length < 100, `${drinks.length} boissons`);
});

test('P10 noms propres : une lettre latine au moins, ni entité, ni caractère invisible, ni espace double', () => {
  const dirty = ({ name, brand }: Row) => !/\p{Script=Latin}/u.test(name) || /&(#\d+|amp|quot|lt|gt);|[\p{Cf}\p{Cc}]|\s\s|^\s|\s$/u.test(`${name}|${brand ?? ''}`);
  assert.deepEqual(products.filter(dirty).map(({ name }) => name), []);
});

/** Code, recherche tapée. Relevés dans l'export du 24 décembre 2026. */
const KNOWN: readonly [code: string, query: string][] = [
  ['3017620422003', 'nutella'], ['5449000000439', 'coca cola'], ['7622210449283', 'prince chocolat ble'],
  ['3274080005003', 'cristaline'], ['3329770077003', 'skyr nature'], ['3168930163480', 'gazpacho'],
  ['7300400481588', 'wasa fibres'], ['3046920022606', 'excellence 85 cacao'], ['8076809513753', 'barilla pesto'],
  ['3229820019307', 'flocons avoine bjorg'], ['3073781192186', 'vache qui rit'], ['3033491997792', 'cottage cheese'],
  ['3154230802280', 'lardons fumés herta'], ['3263670115819', 'sardines huile olive'], ['3017760038331', 'barquette chocolat'],
  ['3302740059179', 'blanc de dinde'], ['5010029000016', 'weetabix'], ['3270190207498', 'taboulé oriental carrefour'],
  ['3228857002344', 'pain de mie harrys'], ['20005733', 'cerneaux de noix'],
];

test('P3 vingt codes courants sont dans le pack', async () => {
  for (const [code] of KNOWN) assert.equal((await db.all('SELECT id FROM product WHERE code = ?', [code])).length, 1, code);
});

test('P12 vingt recherches courantes ramènent leur produit par les racines', async () => {
  for (const [code, query] of KNOWN) {
    const stems = prepare({ label: query, group: null, subgroup: null }).words.map((word) => word.root).join(' ');
    const found = await db.all(
      'SELECT code FROM product JOIN (SELECT rowid AS hit FROM product_search WHERE product_search MATCH ?) ON hit = id', [stems]);
    assert.ok(found.some((row) => row.code === code), query);
  }
});
