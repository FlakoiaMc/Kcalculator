import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { NUTRIENTS } from '../core/types.ts';
import { MOUSSAKA, offAnswer } from './dishes.fixture.ts';
import { readProduct } from './product.ts';

/** Un essai par piège de la partie 9. fixtures/ : vraies réponses du 24 décembre 2026 ; un cas plus rare en part, modifié. */
type Json = any;
const read = (name: string): Json => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
const CODE = '3175680011480';
const biscuit = (change: (product: Json) => void = () => {}) => {
  const json = read('biscuit');
  change(json.product);
  return readProduct(json, CODE);
};
/** Ne laisse que les jeux d'origine donnés. */
const sets = (preparation: string, ...input_sets: Json[]) => (product: Json) => {
  product.nutrition.aggregated_set.preparation = preparation;
  product.nutrition.input_sets = input_sets;
};
const g = (value: unknown, unit = 'g') => ({ unit, value });
const MACROS = { 'energy-kcal': g(100, 'kcal'), proteins: g(5), carbohydrates: g(10), fat: g(4) };
const nutrients = (product: Json) => product.nutrition.aggregated_set.nutrients;
const valuesOf = (product: ReturnType<typeof readProduct>) => NUTRIENTS.map((n) => product![n]);

test('P3 un nom tout en capitales se lit en minuscules', () => {
  assert.equal(biscuit((product) => (product.product_name_fr = 'SÉSAME ET FIGUE'))!.name, 'Sésame et figue');
});

test('P3 un produit se lit : nom, marque, valeurs, sans anomalie', () => {
  const { units, ...product } = biscuit()!;
  assert.deepEqual(product, {
    ...{ code: CODE, name: 'Sésame', brand: 'Gerblé', basis: 'g', quality_note: null },
    ...{ kcal: 467, protein: 10, carbs: 64, fat: 18, fiber: 4.6, sugars: 17, salt: 0.38 },
    ...{ family: null, image_url: null, is_dish: 0, ingredients: [] },
  });
});

test('P3 A19 S17 un produit dit aussi sa photo, sa famille et s’il est un plat préparé ; un champ abîmé ne perd rien', () => {
  const image_front_small_url = 'https://images.openfoodfacts.org/images/products/330/274/004/4786/front_fr.1123.200.jpg';
  const more = { image_front_small_url, categories_tags: ['en:meals', 'en:moussaka'], food_groups_tags: ['en:composite-foods'] };
  const { image_url, is_dish, family } = biscuit((p) => Object.assign(p, more))!;
  assert.deepEqual([image_url, is_dish, family], [image_front_small_url, 1, 'dish']);
  const broken = biscuit((p) => Object.assign(p, { image_front_small_url: 'javascript:x', categories_tags: 'en:meals', food_groups_tags: null, ingredients: 5 }))!;
  assert.deepEqual([broken.name, broken.image_url, broken.is_dish, broken.family, broken.ingredients], ['Sésame', null, 0, null, []]);
});

test('P3 P13 un plat préparé rend aussi sa liste d’ingrédients, ses pourcentages et ses codes Ciqual', () => {
  const { ingredients } = readProduct(offAnswer(MOUSSAKA), MOUSSAKA)!;
  assert.deepEqual(ingredients![0], { name: 'Aubergines', code: '20053', estimate: 20.5, written: 21, parts: [] });
  assert.deepEqual([ingredients!.length, ingredients![2]!.parts.length], [20, 3]);
});

test('P3 trouvé, avec ou sans avertissement ; inconnu ; réponse illisible', () => {
  for (const status of ['success_with_warnings', 'success_with_errors']) assert.ok(readProduct({ ...read('biscuit'), status }, CODE));
  assert.equal(readProduct(read('inconnu'), CODE), null);
  assert.equal(readProduct(read('sans-valeurs'), '99999999'), null); // rien à noter : à créer d'après l'emballage (P7)
  for (const json of [null, 'oups', {}, { status: 'autre' }]) assert.throws(() => readProduct(json, CODE));
});

test('P3 piège du nom : français, sinon l’autre, sinon « Produit » et le code', () => {
  assert.equal(readProduct(read('cola'), CODE)!.name, 'Coca-Cola');
  assert.equal(biscuit((p) => Object.assign(p, { product_name_fr: ' ', product_name: 'Sesame' }))!.name, 'Sesame');
  assert.equal(biscuit((p) => Object.assign(p, { product_name_fr: '', product_name: undefined }))!.name, `Produit ${CODE}`);
});

test('P3 piège de la marque : la première, sans préfixe ; aucune : inconnue', () => {
  assert.equal(readProduct(read('pate-a-tartiner'), CODE)!.brand, 'Ferrero');
  assert.equal(biscuit((p) => (p.brands = ['xx:Gerblé', 'xx:Autre']))!.brand, 'Gerblé');
  assert.equal(biscuit((p) => (p.brands = ''))!.brand, null);
});

test('P3 piège de la base : 100g ou 100ml', () => {
  assert.equal(readProduct(read('eau'), CODE)!.basis, 'ml');
  assert.equal(readProduct(read('cola'), CODE)!.basis, 'g');
});

test('P3 piège de l’état : préparé, un jeu « as_sold » qui n’est pas estimé', () => {
  const sold = { per: '100g', per_quantity: 100, preparation: 'as_sold', source: 'packaging', nutrients: MACROS };
  const wrong = { ...sold, nutrients: { ...MACROS, proteins: g(99) } };
  const product = biscuit(sets('prepared', { ...wrong, preparation: 'prepared' }, { ...wrong, source: 'estimate' }, sold));
  assert.deepEqual(valuesOf(product), [100, 5, 10, 4, null, null, null]);
  assert.equal(product!.quality_note, null);
  assert.equal(biscuit(sets('prepared', { ...wrong, preparation: 'prepared' })), null);
});

test('P3 piège du jeu par portion : ramené à 100, dès 5 g, après un jeu pour 100', () => {
  const portion = { per: 'serving', per_quantity: '25', per_unit: 'ml', preparation: 'as_sold', source: 'packaging', nutrients: MACROS };
  const product = biscuit(sets('prepared', portion));
  assert.deepEqual(valuesOf(product), [400, 20, 40, 16, null, null, null]);
  assert.equal(product!.basis, 'ml');
  assert.equal(biscuit(sets('prepared', { ...portion, per_quantity: 4.9 })), null);
  assert.equal(biscuit(sets('prepared', portion, { ...portion, per: '100g', per_quantity: 100 }))!.kcal, 100);
  // L'ensemble calculé peut manquer, ou n'exister que par portion.
  assert.equal(biscuit((p) => (p.nutrition = { input_sets: [portion] }))!.kcal, 400);
  assert.equal(biscuit((p) => (p.nutrition = { aggregated_set: { per: 'serving', nutrients: MACROS }, input_sets: [portion] }))!.kcal, 400);
});

test('P3 piège de l’énergie : energy_kcal, sinon les kilojoules divisés par 4,184, sinon inconnue', () => {
  const energy = (change: Json) => biscuit((p) => {
    for (const key of ['energy-kcal', 'energy-kj']) delete nutrients(p)[key];
    Object.assign(nutrients(p), change);
  })!.kcal?.toFixed(3);
  assert.equal(energy({ energy_kcal: g(467, 'kcal') }), '467.000');
  assert.equal(energy({ 'energy-kj': g(1961, 'kJ') }), '468.690');
  assert.equal(energy({ energy_kj: g(1961, 'kJ') }), '468.690');
  assert.equal(energy({}), undefined);
  assert.equal(energy({ 'energy-kcal': { unit: 'kcal', value_computed: 42 } }), undefined);
});

test('P3 piège des autres nutriments : mg, texte, unité imprévue, valeur absente ou négative', () => {
  const salt = (value: Json) => biscuit((p) => (nutrients(p).salt = value))!.salt;
  assert.equal(salt(g(380, 'mg')), 0.38);
  assert.equal(salt(g('0.38')), 0.38);
  for (const odd of [g(1, '%'), { value: 1 }, g(null), g(''), g(-1), 'texte', undefined]) assert.equal(salt(odd), null, JSON.stringify(odd));
  assert.equal(salt(g(0)), 0);
});

test('P4 piège de la portion et du contenu : texte ou nombre, g ou ml seulement', () => {
  const units = (change: Json) => biscuit((p) => Object.assign(p, change))!.units.map((u) => [u.label, u.amount]);
  const pack = ['paquet (230 g)', 230];
  assert.deepEqual(units({}), [['part (10 g)', 10], pack]);
  assert.deepEqual(units({ serving_quantity: '12.5', product_quantity: '230' }), [['part (12,5 g)', 12.5], pack]);
  assert.deepEqual(units({ serving_quantity: undefined }), [['part (10 g)', 10], pack]); // lue dans « 1 biscuit (10 g) »
  assert.deepEqual(units({ serving_quantity: undefined, serving_size: '1 biscuit' }), [pack]);
  assert.deepEqual(units({ serving_quantity: 0, serving_size: '', product_quantity: 2, product_quantity_unit: 'l' }), []);
  assert.deepEqual(readProduct(read('eau'), CODE)!.units.map((u) => u.label), ['part (1\u202f000 ml)', 'paquet (1\u202f250 ml)']);
  assert.deepEqual(biscuit()!.units[0], { label: 'part (10 g)', kind: 'autre', amount: 10, origin: 'package' });
});

test('P5 piège de l’origine : « valeur estimée », seulement pour une valeur gardée', () => {
  assert.equal(readProduct(read('mayonnaise'), CODE)!.quality_note, 'valeur estimée'); // ses fibres
  assert.equal(biscuit((p) => (nutrients(p).calcium.source = 'estimate'))!.quality_note, null);
});

test('P5 une fiche incohérente porte son motif ; kilojoules et alcool compris', () => {
  assert.equal(biscuit((p) => (nutrients(p)['energy-kcal'].value = 1961))!.quality_note, [
    ...['kcal hors de 0..902', 'kJ et kcal incompatibles', 'kcal semble être en kJ'],
  ].join(', '));
  const beer = { 'energy-kcal': g(42, 'kcal'), proteins: g(0.4), carbohydrates: g(3), fat: g(0), alcohol: g(5, '% vol') };
  assert.equal(biscuit((p) => (p.nutrition.aggregated_set.nutrients = beer))!.quality_note, null);
});

test('P3 les champs inconnus ou abîmés ne font pas refuser le reste', () => {
  const product = biscuit((p) => Object.assign(p, { nouveau: { a: 1 }, brands: 12, serving_size: ['x'], serving_quantity: {} }))!;
  assert.deepEqual([product.kcal, product.brand, product.units.length], [467, null, 1]);
});
