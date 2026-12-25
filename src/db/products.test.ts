import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Product } from '../off/product.ts';
import { analysisOf, requestAnalysis } from './analysis.ts';
import { createFood, foodById, foodItems } from './foods.ts';
import { addFood, copyDay, createEntry, dayView, entryView } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import * as products from './products.ts';

const { addPending, correctFood, fillPending, foodByBarcode, originalValues, pendingCodes, rereadLine, resetFood, saveProduct } = products;

const CODE = '3000000000001';
const DAY = '2026-12-23';
const NONE = { fiber: null, sugars: null, salt: null };
const YOGURT: Product = {
  ...{ code: CODE, name: 'Yaourt test', brand: 'Marque', basis: 'g', quality_note: null, family: 'dairy', image_url: null, is_dish: 0 },
  ...{ kcal: 60, protein: 10, carbs: 4, fat: 0.2, ...NONE },
  units: [
    { label: 'part (125 g)', kind: 'autre', amount: 125, origin: 'package' },
    { label: 'paquet (500 g)', kind: 'autre', amount: 500, origin: 'package' },
  ],
};
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const BAR = { name: 'Barre maison', basis: 'g', unit: null, kcal: 400, protein: 8, carbs: 60, fat: 14.2, ...NONE } as const;

async function open() {
  const db = openNode();
  await openSchema(db);
  return db;
}

test("P3 l'aliment personnel portant le code passe avant le produit déjà lu", async () => {
  const db = await open();
  assert.equal(await foodByBarcode(db, CODE), null);
  await db.run("INSERT INTO food (source, source_code, name) VALUES ('ciqual', ?, 'Même numéro')", [CODE]);
  assert.equal(await foodByBarcode(db, CODE), null);
  const read = await saveProduct(db, YOGURT);
  assert.equal(await foodByBarcode(db, CODE), read);
  const mine = await createFood(db, BAR);
  await db.run('UPDATE food SET source_code = ? WHERE id = ?', [CODE, mine]);
  assert.equal(await foodByBarcode(db, CODE), mine);
});

test('P4 un produit entre avec sa part et son paquet ; relu, il garde la mesure et la correction de l’utilisateur', async () => {
  const db = await open();
  const id = await saveProduct(db, YOGURT);
  const { food, units } = (await foodById(db, id))!;
  assert.deepEqual([food.source, food.source_code, food.brand, food.kcal, food.fiber], ['off', CODE, 'Marque', 60, null]);
  assert.deepEqual(units.map((u) => [u.label, u.amount, u.position, u.origin]), [
    ['part (125 g)', 125, 0, 'package'],
    ['paquet (500 g)', 500, 1, 'package'],
  ]);
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (?, 'pot', 'autre', 130, 'user')", [id]);
  await correctFood(db, id, { protein: 9 });
  assert.equal(await saveProduct(db, { ...YOGURT, kcal: 62, units: YOGURT.units.slice(0, 1) }), id);
  const again = (await foodById(db, id))!;
  assert.deepEqual([again.food.kcal, again.food.protein], [62, 9]);
  assert.deepEqual(again.units.map((u) => u.label).sort(), ['part (125 g)', 'pot']);
});

test('P8 étape 6 du scénario : produit inconnu, copié, puis trouvé', async () => {
  const db = await open();
  const bar = await createFood(db, BAR);
  await addFood(db, await createEntry(db, { day: DAY, time: '16:30' }), bar, g(40));
  const line = await addPending(db, await createEntry(db, { day: DAY, time: '20:00' }), CODE, g(125));
  assert.ok(line > 0);
  const total = async () => (await dayView(db, DAY)).total!;
  assert.deepEqual([(await total()).kcal, (await total()).kcal_unknown], [160, 1]);
  assert.deepEqual(await pendingCodes(db), [CODE]);
  const { created } = await copyDay(db, DAY, '2026-12-25');
  assert.equal(created.length, 2);
  assert.deepEqual(await pendingCodes(db), [CODE]);

  const food = await saveProduct(db, YOGURT);
  assert.equal(await fillPending(db, food), 2);
  assert.deepEqual([(await total()).kcal, (await total()).kcal_unknown], [235, 0]);
  const filled = (await dayView(db, '2026-12-25')).entries.at(-1)!.lines[0]!;
  assert.deepEqual([filled.name, filled.quantity, filled.food_id], ['Yaourt test', 125, food]);
  assert.deepEqual(await pendingCodes(db), []);
});

test('P8 une ligne à compléter : son nom, 100 g, valeurs inconnues ; remplie, elle ne bouge plus', async () => {
  const db = await open();
  const entry = await createEntry(db, { day: DAY, time: '20:00', needs_review: 1 });
  await addPending(db, entry, CODE);
  const { lines, entry: noted } = (await entryView(db, entry))!;
  const [line] = lines;
  assert.deepEqual([line!.name, line!.barcode, line!.quantity, line!.unit_label, line!.kcal], [`Produit ${CODE}`, CODE, 100, 'g', null]);
  assert.equal(noted.needs_review, 0);
  // Même sans calories sur la fiche, la ligne sort de la file : sinon elle serait « complétée » à chaque lancement.
  const food = await saveProduct(db, { ...YOGURT, kcal: null });
  assert.equal(await fillPending(db, food), 1);
  assert.deepEqual(await pendingCodes(db), []);
  await saveProduct(db, YOGURT);
  assert.equal(await fillPending(db, food), 0);
  assert.equal((await entryView(db, entry))!.lines[0]!.kcal, null);
});

test('P8 100 g deviennent 100 ml pour une boisson, et 1 pièce pour une fiche à la pièce', async () => {
  const db = await open();
  const fill = async (basis: 'ml' | 'piece', code: string) => {
    const entry = await createEntry(db, { day: DAY, time: '20:00' });
    await addPending(db, entry, code);
    const id = await createFood(db, { ...BAR, basis });
    await db.run('UPDATE food SET source_code = ? WHERE id = ?', [code, id]);
    await fillPending(db, id);
    const { quantity, unit_label, unit_amount, basis: counted } = (await entryView(db, entry))!.lines[0]!;
    return [quantity, unit_label, unit_amount, counted];
  };
  assert.deepEqual(await fill('ml', CODE), [100, 'ml', 1, 'ml']);
  assert.deepEqual(await fill('piece', '3000000000018'), [1, 'pièce', 1, 'piece']);
});

test('P6 étape 8 du scénario : la copie prend la correction, le passé non ; elle s’annule', async () => {
  const db = await open();
  const bar = await saveProduct(db, { ...YOGURT, ...BAR, units: [] });
  const entry = await createEntry(db, { day: DAY, time: '16:30' });
  const first = await addFood(db, entry, bar, g(40));
  const second = await addFood(db, entry, bar, g(40));
  await correctFood(db, bar, { kcal: 450, protein: 8 });
  assert.equal((await foodById(db, bar))!.food.corrections, 1); // 8 est déjà la valeur d'origine
  assert.equal((await originalValues(db, bar)).kcal, 400);
  const kcalOn = async (day: string) => (await dayView(db, day)).total!.kcal;
  await copyDay(db, DAY, '2026-12-27');
  assert.deepEqual([await kcalOn(DAY), await kcalOn('2026-12-27')], [320, 360]);

  await rereadLine(db, first);
  const kcal = async () => (await entryView(db, entry))!.lines.map((line) => [line.id, line.kcal]);
  assert.deepEqual(await kcal(), [[first, 450], [second, 400]]);
  await correctFood(db, bar, { kcal: 400 });
  assert.equal((await foodById(db, bar))!.food.corrections, 0);
  await correctFood(db, bar, { kcal: 450, salt: 1 });
  await correctFood(db, bar, { salt: null }); // champ vidé : la valeur d'origine revient
  assert.deepEqual([(await foodById(db, bar))!.food.salt, (await foodById(db, bar))!.food.kcal], [null, 450]);
  await resetFood(db, bar);
  assert.equal((await foodById(db, bar))!.food.kcal, 400);
  assert.deepEqual(await kcal(), [[first, 450], [second, 400]]);
});

test('P5 dans la recherche, un produit corrigé est jugé sur ses valeurs corrigées, Ciqual jamais', async () => {
  const db = await open();
  const id = await saveProduct(db, { ...YOGURT, kcal: 251, quality_note: 'kcal semble être en kJ' });
  const doubt = async (food: number) => (await foodItems(db)).find((item) => item.id === food)!.quality_note;
  assert.match((await doubt(id))!, /kilojoules/);
  await correctFood(db, id, { kcal: 60 });
  assert.equal(await doubt(id), null);
  await resetFood(db, id);
  assert.match((await doubt(id))!, /kilojoules/, 'l’original garde son motif');
  const { lastId } = await db.run("INSERT INTO food (source, source_code, name, kcal) VALUES ('ciqual', '1', 'Vin', 80)");
  await correctFood(db, lastId, { kcal: 700 });
  assert.equal(await doubt(lastId), null);
});

test('I12 un code noté pendant l’attente annule l’analyse, et prend une place que l’IA n’occupe pas (I10)', async () => {
  const db = await open();
  const waiting = await requestAnalysis(db, { day: '2026-12-24', time: '12:30', name: 'midi', text: 'midi' });
  await addPending(db, waiting, CODE);
  assert.equal((await analysisOf(db, waiting))!.state, 'cancelled');

  const read = await requestAnalysis(db, { day: '2026-12-24', time: '19:30', name: 'soir', text: 'soir' });
  await db.run("UPDATE analysis SET state = 'done', response = json_object('lignes', json_array(1, 2, 3)) WHERE entry_id = ?", [read]);
  await addPending(db, read, CODE);
  assert.equal((await entryView(db, read))!.lines[0]!.position, 3);
});
