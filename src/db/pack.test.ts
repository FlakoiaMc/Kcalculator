import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SqlValue } from './db.ts';
import { smallPack } from './pack.fixture.ts';
import { productByCode, searchPack } from './pack.ts';

const product = (name: string, brand: string | null = null, more: Record<string, SqlValue> = {}) => ({ name, brand, kcal: 100, ...more });
const pack = await smallPack(
  [
    product('Nutella', 'Ferrero', { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, sugars: 56.3, salt: 0.11, serving: 15, content: 400, image: 'front_fr.4', dish: 1, family: 'sweet' }),
    product('Jus de pomme', 'Andros', { basis: 'ml', serving: 200, content: 1000 }),
    product("Flocons d'avoine", 'Bjorg'),
    product('Jambon supérieur', 'Fleury Michon'),
    product('Jambon cru', 'Aoste'),
    product('Skyr nature', 'Yoplait'),
    product('Cerneaux de noix', 'Alesto'),
    ...Array.from({ length: 300 }, (_, i) => product(`Biscuit ${i}`, 'Courant')),
    product('Biscuit rare', 'Courant'),
    product('Biscuiterie fine'),
    product('MOUSSAKA AU BŒUF', 'Traiteur'),
  ],
  'essai',
);
test('P11 P12 un nom du pack tout en capitales se lit en minuscules, cherché comme scanné', async () => {
  const [found] = await searchPack(pack, 'moussaka');
  assert.equal(found!.item.name, 'Moussaka au bœuf');
  assert.equal((await productByCode(pack, found!.item.code))!.name, 'Moussaka au bœuf');
});

const names = async (query: string, limit?: number) => (await searchPack(pack, query, limit)).map(({ item }) => item.name);

test('P11 un code du pack rend un produit complet, ses mesures comme en ligne (P4) ; un autre, rien', async () => {
  assert.deepEqual(await productByCode(pack, '3000000000000'), {
    ...{ code: '3000000000000', name: 'Nutella', brand: 'Ferrero', basis: 'g', quality_note: null },
    ...{ kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: null, sugars: 56.3, salt: 0.11 },
    // P10 : photo, plat préparé et famille voyagent avec lui.
    ...{ image_url: 'https://images.openfoodfacts.org/images/products/300/000/000/0000/front_fr.4.200.jpg', is_dish: 1, family: 'sweet' },
    units: [
      { label: 'part (15 g)', kind: 'autre', amount: 15, origin: 'package' },
      { label: 'paquet (400 g)', kind: 'autre', amount: 400, origin: 'package' },
    ],
  });
  const juice = await productByCode(pack, '3000000000001');
  assert.deepEqual(juice!.units.map(({ label }) => label), ['part (200 ml)', 'paquet (1\u202f000 ml)']);
  const { units, image_url, is_dish, family } = (await productByCode(pack, '3000000000002'))!;
  assert.deepEqual([units, image_url, is_dish, family], [[], null, 0, null]);
  assert.equal(await productByCode(pack, '9999999999999'), null);
});

test('P12 nom et marque, sans accent, au pluriel, en cours de frappe, avec un mot de liaison ou une faute', async () => {
  const found = [];
  for (const query of ['nutella', 'NUTELL', 'ferrero nutella', 'flocons avoine bjorg', "flocons d'avoine", 'noix', 'jambon superieur', 'skir yoplait'])
    found.push((await names(query))[0]);
  assert.deepEqual(found, ['Nutella', 'Nutella', 'Nutella', "Flocons d'avoine", "Flocons d'avoine", 'Cerneaux de noix', 'Jambon supérieur', 'Skyr nature']);
  const [hit] = await searchPack(pack, 'nutella');
  assert.deepEqual(hit!.item, {
    ...{ code: '3000000000000', name: 'Nutella', brand: 'Ferrero', basis: 'g', kcal: 539 },
    ...{ label: 'Nutella, Ferrero', group: null, subgroup: null },
    ...{ image_url: 'https://images.openfoodfacts.org/images/products/300/000/000/0000/front_fr.4.200.jpg', is_dish: 1 },
    // Ses mesures, pour montrer ce que le + ajoute (A11).
    units: [
      { label: 'part (15 g)', kind: 'autre', amount: 15, origin: 'package' },
      { label: 'paquet (400 g)', kind: 'autre', amount: 400, origin: 'package' },
    ],
  });
});

test('P12 un état tapé trie sans rien exclure (A8)', async () => {
  assert.deepEqual(await names('jambon cru'), ['Jambon cru', 'Jambon supérieur']);
  assert.deepEqual(await names('skyr cuit'), ['Skyr nature']);
});

test('P12 200 candidats au plus, les plus scannés, le mot entier avant son début ; vingt résultats', async () => {
  assert.equal((await names('biscuit', 1000)).length, 200);
  assert.ok(!(await names('biscuit', 1000)).includes('Biscuiterie fine'));
  assert.equal((await names('biscuit')).length, 20);
  assert.equal((await names('biscuit rare'))[0], 'Biscuit rare');
});

test('P12 une requête mal formée ne lève jamais d’erreur FTS5', async () => {
  const odd = ['', ' ', '"', '*', 'AND', 'NOT nutella', 'a OR', '(', 'stems:x', '^nut', "l'", '-', 'NEAR(a b)', '日本', '½', '🍫', '\0', 'x\u{1e900}y'];
  for (const query of [...odd, 'mot '.repeat(2000), Array.from({ length: 2000 }, (_, i) => `mot${i}`).join(' ')])
    assert.ok(Array.isArray(await searchPack(pack, query)), query.slice(0, 20));
});
