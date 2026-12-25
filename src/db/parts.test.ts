import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FoodInput } from '../core/types.ts';
import type { Product } from '../off/product.ts';
import type { Db } from './db.ts';
import { createFood } from './foods.ts';
import { addFood, changeFood, copyEntries, createEntry, entryView, removeLine, restore, setEntry, setQuantity } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addPackaged, awaitParts, packagingsOf, partGrams, partQuantity, partsOf, saveParts, splitReady, toLabel, toParts } from './parts.ts';
import { addPending, fillPending, saveProduct } from './products.ts';

const NIGHT = { day: '2026-12-25', time: '19:30' };
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const NONE = { fiber: null, sugars: null, salt: null };
const MOUSSAKA: Product = {
  ...{ code: '3302740044786', name: 'Moussaka', brand: 'Fleury Michon', basis: 'g', quality_note: null, family: 'dish', image_url: null, is_dish: 1 },
  ...{ kcal: 128, protein: 6, carbs: 8, fat: 7, ...NONE },
  units: [{ label: 'part (300 g)', kind: 'autre', amount: 300, origin: 'package' }],
};
const SALAD: FoodInput = { name: 'Salade verte', basis: 'g', unit: null, kcal: 15, protein: 1, carbs: 2, fat: 0, ...NONE };
const SHARES = [{ code: '6255', share: 0.5 }, { code: '20002', share: 0.3 }, { code: '4003', share: 0.2 }];

async function fresh() {
  const db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (source, source_code, name, kcal) VALUES
    ('ciqual', '6255', 'Boeuf haché, cuit', 200), ('ciqual', '20002', 'Aubergine, cuite', 30), ('ciqual', '4003', 'Pomme de terre, cuite', 80)`);
  const dish = await saveProduct(db, MOUSSAKA);
  return { db, dish, salad: await createFood(db, SALAD) };
}
const lines = async (db: Db, id: number) => (await entryView(db, id))!.lines.map((l) => [l.name, Math.round(l.quantity * 100) / 100]);
const state = async (db: Db) => [await db.all('SELECT * FROM entry'), await db.all('SELECT * FROM entry_line ORDER BY position')];

test('P13 les parts d’un emballage se rangent une fois ; une liste lue qui ne suffit pas se retient aussi', async () => {
  const { db, dish } = await fresh();
  const readAt = async () => (await db.get<{ parts_at: string | null }>('SELECT parts_at FROM food WHERE id = ?', [dish]))!.parts_at;
  assert.equal(await readAt(), null);
  await saveParts(db, dish, SHARES);
  assert.deepEqual((await partsOf(db, dish)).map(({ share }) => share), [0.5, 0.3, 0.2]);
  assert.match((await readAt())!, /^2\d{3}-/);
  await saveParts(db, dish, []);
  assert.deepEqual(await partsOf(db, dish), []);
  assert.ok(await readAt());
  // Un code que la base n'a pas : aucune part plutôt qu'une somme fausse.
  await saveParts(db, dish, [...SHARES.slice(0, 2), { code: '99999', share: 0.2 }]);
  assert.deepEqual(await partsOf(db, dish), []);
});

test('P14 la part : la portion de l’emballage, sinon son contenu jusqu’à 500 g, sinon 300 g', () => {
  const unit = (label: string, amount: number, origin: 'package' | 'user' = 'package') => ({ label, amount, origin });
  assert.equal(partGrams([unit('part (250 g)', 250), unit('paquet (1 000 g)', 1000)]), 250);
  assert.equal(partGrams([unit('paquet (400 g)', 400)]), 400);
  assert.equal(partGrams([unit('paquet (1 000 g)', 1000)]), 300);
  assert.equal(partGrams([unit('part à moi', 90, 'user')]), 300);
  assert.deepEqual(partQuantity(MOUSSAKA.units, 'g'), { quantity: 1, unit_label: 'part (300 g)', unit_amount: 300 });
  assert.deepEqual(partQuantity([], 'ml'), { quantity: 300, unit_label: 'ml', unit_amount: 1 });
});

test('A17 P14 un emballage entre avec ses aliments, sous son nom ; chaque ligne retient d’où elle vient', async () => {
  const { db, dish } = await fresh();
  const whole = await createEntry(db, NIGHT);
  const part = partQuantity(MOUSSAKA.units, 'g');
  const one = await addPackaged(db, whole, dish, part); // sa liste n'a pas été lue : tel quel
  assert.deepEqual([one.split, one.lineIds], [false, (await entryView(db, whole))!.lines.map((line) => line.id)]);
  assert.deepEqual(await lines(db, whole), [['Moussaka', 1]]);
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  const { split, lineIds } = await addPackaged(db, id, dish, part);
  const view = (await entryView(db, id))!;
  assert.deepEqual([split, lineIds, view.title], [true, view.lines.map((line) => line.id), 'Moussaka']);
  assert.deepEqual(await lines(db, id), [['Boeuf haché, cuit', 150], ['Aubergine, cuite', 90], ['Pomme de terre, cuite', 60]]);
  assert.ok(view.lines.every((line) => line.from_food_id === dish));
  // L'étiquette, à côté de la somme des aliments : 384 kcal pour 300 g.
  const [packaging] = await packagingsOf(db, id);
  assert.deepEqual([packaging!.name, packaging!.kcal, packaging!.grams, packaging!.split, packaging!.canSplit], ['Moussaka', 384, 300, true, true]);
});

test('P14 « Revenir à l’étiquette » ne remplace que ses lignes, au poids qu’elles font ; « Décomposer » fait l’inverse', async () => {
  const { db, dish, salad } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  await addFood(db, id, salad, g(40));
  const beef = (await entryView(db, id))!.lines[0]!.id;
  await setQuantity(db, beef, g(200));
  await toLabel(db, id, dish);
  assert.deepEqual(await lines(db, id), [['Moussaka', 350], ['Salade verte', 40]]);
  const [whole] = await packagingsOf(db, id);
  assert.deepEqual([whole!.split, whole!.canSplit, whole!.grams, whole!.kcal], [false, true, 350, 448]);
  assert.ok(await toParts(db, whole!.lineIds[0]!));
  assert.deepEqual(await lines(db, id), [['Boeuf haché, cuit', 175], ['Aubergine, cuite', 105], ['Pomme de terre, cuite', 70], ['Salade verte', 40]]);
});

test('P14 J3 dans deux parts, les poids sont ceux de ma part ; J4 seul, le produit prend les portions', async () => {
  const { db, dish } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  await setEntry(db, id, { portions: 2 });
  assert.equal((await packagingsOf(db, id))[0]!.kcal, 768);
  await toLabel(db, id, dish);
  const { entry, title } = (await entryView(db, id))!;
  assert.deepEqual([entry.portions, entry.name, title, await lines(db, id)], [1, '', 'Moussaka', [['Moussaka', 600]]]);
});

test('P14 J15 « Annuler » rend le repas à l’identique, dans les deux sens', async () => {
  const { db, dish, salad } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  await addFood(db, id, salad, g(40));
  await setEntry(db, id, { portions: 2 });
  const before = await state(db);
  await restore(db, await toLabel(db, id, dish));
  assert.deepEqual(await state(db), before);
  await toLabel(db, id, dish);
  const whole = await state(db);
  await restore(db, (await toParts(db, (await packagingsOf(db, id))[0]!.lineIds[0]!))!);
  assert.deepEqual(await state(db), whole);
});

test('J15 P14 « Annuler » garde ce qui a changé depuis : une salade ajoutée reste, derrière les aliments revenus', async () => {
  const { db, dish, salad } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  const before = await toLabel(db, id, dish);
  await addFood(db, id, salad, g(80));
  await restore(db, before);
  const all = [['Boeuf haché, cuit', 150], ['Aubergine, cuite', 90], ['Pomme de terre, cuite', 60], ['Salade verte', 80]];
  assert.deepEqual(await lines(db, id), all);
  assert.equal((await entryView(db, id))!.title, 'Moussaka');
  await restore(db, before); // « Annuler » touché deux fois
  assert.deepEqual(await lines(db, id), all);
});

test('J15 P14 « Annuler » « Décomposer » garde la salade aussi, et la part choisie entre-temps', async () => {
  const { db, dish, salad } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  const line = await addFood(db, id, dish, g(300));
  const before = (await toParts(db, line))!;
  await setEntry(db, id, { portions: 0.5 });
  await restore(db, before);
  assert.deepEqual([await lines(db, id), (await entryView(db, id))!.entry.portions], [[['Moussaka', 150]], 1]); // seule, elle prend la part à son compte (J4)
  const again = (await toParts(db, (await entryView(db, id))!.lines[0]!.id))!;
  await addFood(db, id, salad, g(80));
  await restore(db, again);
  assert.deepEqual(await lines(db, id), [['Moussaka', 150], ['Salade verte', 80]]);
});

test('J15 P14 l’étiquette remise à 150 g avant « Annuler » : ses aliments reviennent à ce poids', async () => {
  const { db, dish } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  const before = await toLabel(db, id, dish);
  await setQuantity(db, (await entryView(db, id))!.lines[0]!.id, g(150));
  await restore(db, before);
  assert.deepEqual(await lines(db, id), [['Boeuf haché, cuit', 75], ['Aubergine, cuite', 45], ['Pomme de terre, cuite', 30]]);
});

test('P13 une liste jamais lue, ou qui ne suffit pas : rien ne bouge, et l’emballage le dit', async () => {
  const { db, dish } = await fresh();
  const id = await createEntry(db, NIGHT);
  const line = await addFood(db, id, dish, g(300));
  assert.equal((await packagingsOf(db, id))[0]!.canSplit, null);
  assert.equal(await toParts(db, line), null);
  await saveParts(db, dish, []);
  assert.equal((await packagingsOf(db, id))[0]!.canSplit, false);
  assert.deepEqual(await lines(db, id), [['Moussaka', 300]]);
});

test('J16 P14 une copie garde son emballage d’origine ; ses aliments partis, il ne reste rien à revenir', async () => {
  const { db, dish, salad } = await fresh();
  await saveParts(db, dish, SHARES);
  const id = await createEntry(db, NIGHT);
  await addPackaged(db, id, dish, g(300));
  await addFood(db, id, salad, g(40));
  const { created } = await copyEntries(db, [id], { day: '2026-12-26' });
  assert.equal((await packagingsOf(db, created[0]!)).length, 1);
  for (const { id: line, from_food_id } of (await entryView(db, id))!.lines) if (from_food_id) await removeLine(db, line);
  assert.deepEqual(await packagingsOf(db, id), []);
  await assert.rejects(toLabel(db, id, dish), /plus dans ce repas/);
});

/** Noté tel quel, sa liste jamais lue. */
async function waiting() {
  const ready = await fresh();
  const id = await createEntry(ready.db, NIGHT);
  const { lineIds } = await addPackaged(ready.db, id, ready.dish, g(300));
  assert.equal(await awaitParts(ready.db, lineIds[0]!), true);
  return { ...ready, id, line: lineIds[0]! };
}

test('P13 sa liste arrivée le jour même, un plat noté tel quel laisse la place à ses aliments ; un autre jour, rien ne bouge', async () => {
  const today = await waiting();
  assert.deepEqual(await splitReady(today.db, NIGHT.day), [today.dish]); // sa liste reste à lire
  assert.deepEqual(await lines(today.db, today.id), [['Moussaka', 300]]);
  await addFood(today.db, today.id, today.salad, g(40));
  await saveParts(today.db, today.dish, SHARES);
  assert.deepEqual(await splitReady(today.db, NIGHT.day), []);
  assert.deepEqual(await lines(today.db, today.id), [['Boeuf haché, cuit', 150], ['Aubergine, cuite', 90], ['Pomme de terre, cuite', 60], ['Salade verte', 40]]);

  const late = await waiting();
  await saveParts(late.db, late.dish, SHARES);
  const before = await state(late.db);
  assert.deepEqual(await splitReady(late.db, '2026-12-26'), []);
  assert.deepEqual(await state(late.db), before);
  await splitReady(late.db, NIGHT.day); // oubliée : l'horloge peut reculer
  assert.deepEqual(await state(late.db), before);
});

test('P13 touché, un plat reste tel quel : quantité, portions, aliment, nom du repas', async () => {
  const touches: ((ready: Awaited<ReturnType<typeof waiting>>) => Promise<unknown>)[] = [
    ({ db, line }) => setQuantity(db, line, g(200)),
    ({ db, id }) => setEntry(db, id, { portions: 2 }),
    ({ db, line, salad }) => changeFood(db, line, salad),
    ({ db, id }) => setEntry(db, id, { name: 'Chez mamie' }),
    ({ db, line }) => removeLine(db, line),
    ({ db, id }) => setEntry(db, id, { day: '2026-12-24' }),
  ];
  for (const [i, touch] of touches.entries()) {
    const ready = await waiting();
    await touch(ready);
    const before = await state(ready.db);
    await saveParts(ready.db, ready.dish, SHARES);
    assert.deepEqual(await splitReady(ready.db, NIGHT.day), []);
    assert.deepEqual(await state(ready.db), before, `geste ${i}`);
  }
});

test('P13 une liste qui ne suffit pas ne s’attend plus ; un produit ordinaire n’attend rien', async () => {
  const { db, dish, id, line, salad } = await waiting();
  await saveParts(db, dish, []);
  assert.deepEqual(await splitReady(db, NIGHT.day), []);
  assert.equal(await awaitParts(db, line), false);
  assert.equal(await awaitParts(db, await addFood(db, id, salad, g(40))), false);
  assert.deepEqual(await db.all("SELECT * FROM app_state"), []);
});

test('P8 P13 un code en attente qui se révèle un plat préparé se remplit, puis se décompose ; touché avant, il se remplit seulement', async () => {
  const { db, dish } = await fresh();
  const [kept, touched] = [await createEntry(db, NIGHT), await createEntry(db, NIGHT)];
  await addPending(db, kept, MOUSSAKA.code);
  await setQuantity(db, await addPending(db, touched, MOUSSAKA.code), g(200));
  assert.deepEqual(await splitReady(db, NIGHT.day), []); // aucune liste à lire : son code se cherche encore
  await saveParts(db, dish, SHARES);
  assert.equal(await fillPending(db, dish), 2);
  assert.deepEqual([await lines(db, kept), await lines(db, touched)], [[['Moussaka', 100]], [['Moussaka', 200]]]);
  await splitReady(db, NIGHT.day);
  assert.deepEqual(await lines(db, kept), [['Boeuf haché, cuit', 50], ['Aubergine, cuite', 30], ['Pomme de terre, cuite', 20]]);
  assert.deepEqual(await lines(db, touched), [['Moussaka', 200]]);
});

test('P8 P13 une ligne qui attendait un code sans avoir été notée au scanner suit le même chemin', async () => {
  const { db, dish } = await fresh();
  const id = await createEntry(db, NIGHT);
  await addPending(db, id, MOUSSAKA.code);
  const { created } = await copyEntries(db, [id], { day: NIGHT.day });
  await saveParts(db, dish, SHARES);
  await fillPending(db, dish);
  await splitReady(db, NIGHT.day);
  assert.equal((await entryView(db, created[0]!))!.lines.length, 3);
});
