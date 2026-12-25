import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { addDays } from '../core/day.ts';
import type { Db } from '../db/db.ts';
import { createFood, foodById } from '../db/foods.ts';
import { addFood, createEntry, dayView, entryView, setQuantity } from '../db/journal.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { smallPack } from '../db/pack.fixture.ts';
import { addPackaged, packagingsOf, partsOf } from '../db/parts.ts';
import { addPending, correctFood, saveProduct } from '../db/products.ts';
import { applyReference, readReference } from '../db/reference.ts';
import type { WebDatabase } from '../db/web.ts';
import { setDatabase } from '../ui/database.ts';
import { backToLabel, splitPackage } from '../ui/journal.ts';
import { connect } from '../ui/live.ts';
import { undoToast, useToast } from '../ui/toast.ts';
import { readsLeft } from './client.ts';
import { LASAGNE, MOUSSAKA, offAnswer } from './dishes.fixture.ts';
import { completePending, lookup } from './lookup.ts';
import { learnParts, splitSoon } from './parts.ts';
import { readProduct } from './product.ts';

/** Un plat préparé, d'Open Food Facts au repas (P3, P13, P14). La base est celle de l'appli, avec la vraie table Ciqual. */
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-25T12:30') });
/** À chaque essai son jour : l'horloge ne recule jamais, et les limites d'appels repartent de zéro. */
let day = '2026-12-25';
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const ciqual = await readReference(openNode('public/ciqual.sqlite'));

let db: Db;
let calls: string[];
let respond: (code: string) => Response;
/** Un code n'est cherché qu'une fois par lancement : à chaque essai les siens. */
const dishes = new Map<string, string>();
let next = 3_000_000_000_000;
const codeOf = (dish: string) => {
  const code = String(next++);
  dishes.set(code, dish);
  return code;
};
const online = (code: string) => (dishes.has(code) ? Response.json(offAnswer(dishes.get(code)!, { code })) : new Response('', { status: 404 }));
const offline = () => {
  throw new TypeError('Failed to fetch');
};
mock.method(globalThis, 'fetch', async (url: string) => {
  const code = url.match(/product\/(\d+)/)![1]!;
  calls.push(code);
  return respond(code);
});
beforeEach(async () => {
  undoToast();
  db = openNode();
  await openSchema(db);
  await applyReference(db, ciqual);
  connect(db);
  calls = [];
  day = addDays(day, 1);
  mock.timers.setTime(+new Date(`${day}T12:30`));
  respond = online;
});

/** Un produit tel que le pack le donne : sa liste n'y est pas. */
const packed = (dish: string, code = codeOf(dish)) => {
  const { ingredients, ...product } = readProduct(offAnswer(dish), code)!;
  return saveProduct(db, product);
};
const scan = async (code: string) => {
  const read = await lookup(code);
  assert.ok(read.found === 'food');
  return read.foodId;
};
const lines = async (id: number) => (await entryView(db, id))!.lines.map((line) => [line.name, Math.round(line.quantity * line.unit_amount * 10) / 10]);
const card = async (foodId: number) => (await foodById(db, foodId))!.food;
const tonight = () => createEntry(db, { day, time: '19:30' });
/** Noté tel quel, comme au scanner. */
async function noteWhole(foodId: number) {
  const id = await tonight();
  const { lineIds } = await addPackaged(db, id, foodId, g(300));
  return { id, line: lineIds[0]! };
}

test('P3 P13 lue en ligne, la moussaka range ses douze aliments avec sa fiche, en un seul appel ; les lasagnes, leur refus', async () => {
  const codes = [codeOf(MOUSSAKA), codeOf(LASAGNE)] as const;
  const parts = await partsOf(db, await scan(codes[0]));
  assert.deepEqual(parts.slice(0, 3).map(({ share }) => Math.round(share * 1000) / 10), [21.3, 21.2, 14.1]);
  assert.equal(parts.length, 12);
  const other = await scan(codes[1]);
  assert.deepEqual(await partsOf(db, other), []);
  assert.ok((await card(other)).parts_at, 'lue, elle ne se relira pas');
  assert.deepEqual(calls, codes);
});

test('P13 une liste abîmée vaut une liste absente ; un produit qui n’est pas un plat préparé ne se décompose pas', async () => {
  for (const more of [{ ingredients: 'oups' }, { categories_tags: ['en:sauces'] }]) {
    respond = (code) => Response.json(offAnswer(MOUSSAKA, { code, ...more }));
    const dish = await scan(codeOf(MOUSSAKA));
    assert.deepEqual(await partsOf(db, dish), []);
    assert.equal(await learnParts(dish), 'short');
  }
  assert.equal(calls.length, 2);
});

test('P13 learnParts : lue une fois, puis sans réseau ; ni ses valeurs, ni ses corrections, ni un repas noté ne changent', async () => {
  const dish = await packed(MOUSSAKA);
  await db.run('UPDATE food SET kcal = 130 WHERE id = ?', [dish]);
  await correctFood(db, dish, { protein: 7 });
  const { id } = await noteWhole(dish);
  const [before, noted] = [await card(dish), await entryView(db, id)];
  respond = offline;
  assert.equal(await learnParts(dish), 'offline');
  assert.equal((await card(dish)).parts_at, null);
  respond = online;
  assert.equal(await learnParts(dish), 'parts');
  respond = offline;
  assert.equal(await learnParts(dish), 'parts');
  assert.equal(calls.length, 2);
  assert.deepEqual({ ...(await card(dish)), parts_at: null }, before);
  assert.deepEqual(await entryView(db, id), noted);
  assert.equal(useToast.getState().current, undefined);
});

test('P13 un produit qu’Open Food Facts ne connaît plus ne se redemande pas ; en panne ou trop d’appels, ce sera pour plus tard', async () => {
  const dish = await packed(LASAGNE);
  respond = () => new Response('', { status: 429 });
  assert.equal(await learnParts(dish), 'offline');
  respond = () => new Response('', { status: 503 });
  assert.equal(await learnParts(dish), 'offline');
  respond = () => new Response('', { status: 404 });
  assert.equal(await learnParts(dish), 'short');
  assert.equal(await learnParts(dish), 'short');
  assert.equal(calls.length, 3);
});

test('P13 tant que Ciqual n’est pas arrivée, une liste lue ne se juge pas : elle se relira', async () => {
  await db.run("DELETE FROM app_state WHERE key = 'ciqual.version'");
  assert.equal((await card(await scan(codeOf(MOUSSAKA)))).parts_at, null);
});

test('P13 noté tel quel, un plat se décompose dès que sa liste arrive, sans annonce ; sans réseau, au réveil suivant', async () => {
  const dish = await packed(MOUSSAKA);
  const { id, line } = await noteWhole(dish);
  respond = offline;
  await splitSoon(line);
  assert.deepEqual((await lines(id)).length, 1);
  respond = online;
  await completePending(); // le réseau revient, ou l'appli se rouvre
  assert.equal((await entryView(db, id))!.title, readProduct(offAnswer(MOUSSAKA), MOUSSAKA)!.name);
  assert.deepEqual((await lines(id)).slice(0, 2).map(([, grams]) => grams), [64, 63.7]);
  assert.equal((await lines(id)).length, 12);
  assert.equal(useToast.getState().current, undefined);

  const again = await noteWhole(await packed(LASAGNE)); // le réseau est là : tout de suite
  await splitSoon(again.line);
  assert.deepEqual(await lines(again.id), [['Lasagnes à la bolognaise', 300]]);
  assert.equal(calls.length, 3);
});

test('P13 une liste arrivée le lendemain ne change rien, une ligne touchée non plus ; « Décomposer » reste possible', async () => {
  const dish = await packed(MOUSSAKA);
  respond = offline;
  const [kept, touched] = [await noteWhole(dish), await noteWhole(dish)];
  await splitSoon(kept.line);
  await splitSoon(touched.line);
  await setQuantity(db, touched.line, g(200));
  mock.timers.setTime(+new Date(`${addDays(day, 1)}T00:01`));
  respond = online;
  await completePending();
  assert.deepEqual([await lines(kept.id), await lines(touched.id)].map((all) => all.length), [1, 1]);
  respond = offline;
  assert.equal(await splitPackage(kept.line, dish), 'parts');
  assert.equal((await lines(kept.id)).length, 12);
});

test('P13 touchée le jour même, la ligne garde sa quantité', async () => {
  const dish = await packed(MOUSSAKA);
  respond = offline;
  const { id, line } = await noteWhole(dish);
  await splitSoon(line);
  await setQuantity(db, line, g(200));
  respond = online;
  await completePending();
  assert.deepEqual((await lines(id)).map(([, grams]) => grams), [200]);
});

test('P8 P13 un code noté sans réseau se remplit, puis se décompose le jour même ; retrouvé à la main aussi', async () => {
  const [queued, found] = [await tonight(), await tonight()];
  respond = offline;
  await addPending(db, queued, codeOf(MOUSSAKA));
  await completePending();
  assert.equal((await lines(queued)).length, 1);
  respond = online;
  await completePending();
  assert.equal((await lines(queued)).length, 12);
  assert.equal(useToast.getState().current?.text, '1 produit complété');

  const code = codeOf(MOUSSAKA);
  await addPending(db, found, code);
  await scan(code);
  await new Promise(setImmediate);
  assert.equal((await lines(found)).length, 12);
});

test('P14 la moussaka et sa salade : retour à l’étiquette, puis « Décomposer », sans réseau et sans toucher à la salade', async () => {
  const dish = await scan(codeOf(MOUSSAKA));
  respond = offline;
  const id = await tonight();
  assert.equal((await addPackaged(db, id, dish, g(300))).split, true);
  const { id: lettuce } = (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND name LIKE 'Laitue, crue%'"))!;
  await addFood(db, id, lettuce, g(40));
  const [packaging] = await packagingsOf(db, id);
  assert.deepEqual([packaging!.split, Math.round(packaging!.kcal!)], [true, 384]); // « Étiquette : 384 kcal pour 300 g »
  await backToLabel(id, dish);
  assert.deepEqual((await lines(id)).map(([, grams]) => grams), [300, 40]);
  const { lineIds } = (await packagingsOf(db, id))[0]!;
  assert.equal(await splitPackage(lineIds[0]!, dish), 'parts');
  assert.deepEqual([(await lines(id)).length, (await lines(id)).at(-1)![1]], [13, 40]);
});

const V1 = "UPDATE food SET family = NULL, image_url = NULL, is_dish = 0, parts_at = NULL WHERE source = 'off'";
test('P3 un produit gardé de l’ancienne version se complète une fois, derrière : photo, famille, aliments ; ses valeurs et ses repas ne bougent pas', async () => {
  const dish = await packed(MOUSSAKA);
  await db.run(V1);
  await db.run('UPDATE food SET kcal = 200 WHERE id = ?', [dish]);
  await correctFood(db, dish, { kcal: 129 });
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (?, 'barquette', 'autre', 290, 'user')", [dish]);
  await noteWhole(dish);
  const [before, noted] = [await foodById(db, dish), await dayView(db, day)];
  respond = offline;
  await completePending();
  assert.deepEqual(await foodById(db, dish), before);
  respond = online;
  await completePending();
  await completePending();
  assert.equal(calls.length, 2);
  const { food, units } = (await foodById(db, dish))!;
  assert.match(food.image_url!, /^https:\/\/images\.openfoodfacts\.org\/images\/products\/330\/274\/004\/4786\//);
  assert.deepEqual([food.family, food.is_dish, food.kcal, units], ['dish', 1, 129, before!.units]);
  assert.equal((await partsOf(db, dish)).length, 12);
  assert.deepEqual(
    (await dayView(db, day)).entries.map((entry) => entry.lines.map(({ image_url, ...line }) => line)),
    noted.entries.map((entry) => entry.lines.map(({ image_url, ...line }) => line)),
  );
});

test('P3 un produit gardé de l’ancienne version, devenu inconnu, ou en panne, ne se redemande pas ; les lectures du scanner lui restent', async (t) => {
  for (let i = 0; i < 20; i++) await db.run("INSERT INTO food (source, source_code, name, kcal) VALUES ('off', ?, 'Vieux', 100)", [String(3_100_000_000_000 + i)]);
  respond = (code) => new Response('', { status: code.endsWith('9') ? 500 : 404 });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const done = completePending();
  const settle = async () => {
    for (let i = 0; i < 400; i++) await new Promise(setImmediate);
  };
  await settle();
  assert.ok(readsLeft() >= 5, `il reste ${readsLeft()} lectures`);
  assert.ok(calls.length > 0 && calls.length < 20);
  for (let i = 0; i < 6; i++) {
    mock.timers.setTime(Date.now() + 60_000);
    t.mock.timers.tick(60_000);
    await settle();
  }
  await done;
  assert.equal(calls.length, 20);
  await completePending();
  assert.equal(calls.length, 20);
});

// En dernier : une fois ouvert, le pack le reste.
test('P3 P11 un produit gardé de l’ancienne version se complète d’abord dans le pack ; ce qui n’est pas un plat s’en contente', async () => {
  const [yogurt, moussaka] = ['3200000000014', codeOf(MOUSSAKA)];
  const pack = await smallPack(
    [
      { code: yogurt, name: 'Yaourt du pack', kcal: 60, image: 'front_fr.4', family: 'dairy' },
      { code: moussaka, name: 'Moussaka du pack', kcal: 128, image: 'front_fr.5', family: 'dish', dish: 1 },
    ],
    'essai',
  );
  Object.assign(globalThis, { caches: { open: async () => ({ match: async () => new Response('pack') }) } });
  setDatabase({ openBytes: async () => pack } as unknown as WebDatabase);
  await db.run("INSERT INTO food (source, source_code, name, kcal) VALUES ('off', ?, 'Yaourt', 61), ('off', ?, 'Moussaka', 127)", [yogurt, moussaka]);
  await completePending();
  const rows = await db.all<{ name: string; kcal: number; family: string; is_dish: number; image_url: string; parts_at: string | null }>(
    "SELECT name, kcal, family, is_dish, image_url, parts_at FROM food WHERE source = 'off' ORDER BY id",
  );
  assert.deepEqual(rows.map(({ name, kcal, family, is_dish }) => [name, kcal, family, is_dish]), [['Yaourt', 61, 'dairy', 0], ['Moussaka', 127, 'dish', 1]]);
  assert.match(rows[0]!.image_url, /320\/000\/000\/0014\/front_fr\.4\.200\.jpg$/);
  assert.ok(rows[1]!.parts_at);
  assert.deepEqual(calls, [moussaka]);
  await createFood(db, { name: 'À moi', basis: 'g', unit: null, kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, sugars: null, salt: null });
  await completePending();
  assert.deepEqual(calls, [moussaka]);
});
