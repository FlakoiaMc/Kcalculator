import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FoodInput, Quantity } from '../core/types.ts';
import type { Db, Params } from './db.ts';
import { createFood, deleteFood, quantitiesToAdd, recentFoodIds, updateFood } from './foods.ts';
import {
  addFood,
  addFoods,
  bornFromPack,
  changeFood,
  copyable,
  copyDay,
  copyEntries,
  copyTo,
  createEntry,
  dayView,
  entryView,
  removeEntries,
  removeEntry,
  removeLine,
  restore,
  setEntry,
  setGrams,
  setPer100,
  setQuantity,
} from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { budgetOn } from './targets.ts';

const [D22, D23, D24] = ['2026-12-22', '2026-12-23', '2026-12-24'];
const NOON = { day: D23, time: '12:30' };

const q = (quantity: number, unit_label = 'g', unit_amount = 1): Quantity => ({ quantity, unit_label, unit_amount });
const input = (name: string, kcal: number | null, rest: Partial<FoodInput> = {}): FoodInput => ({
  ...{ name, basis: 'g', unit: null },
  ...{ kcal, protein: 10, carbs: 5, fat: 2, fiber: null, sugars: 0, salt: 0.5 },
  ...rest,
});
const EGG = input('Oeuf, cru', 140, { unit: { label: 'œuf', amount: 50 } });
const RICE = input('Riz blanc, cuit', 155);
const MILK = input('Lait', 46, { basis: 'ml' });
const PIZZA = input('Pizza', 800, { basis: 'piece' });

/** Une base et quatre aliments : 100 g d'œuf font 140 kcal, 150 g de riz 232,5, 200 ml de lait 92. */
async function fresh() {
  const db = openNode();
  await openSchema(db);
  const [egg, rice, milk, pizza] = [
    await createFood(db, EGG),
    await createFood(db, RICE),
    await createFood(db, MILK),
    await createFood(db, PIZZA),
  ];
  return { db, egg, rice, milk, pizza };
}

/** 2 œufs, 150 g de riz, 200 ml de lait : 464,5 kcal. */
async function lunch({ db, egg, rice, milk }: Awaited<ReturnType<typeof fresh>>, portions = 1) {
  const id = await createEntry(db, NOON);
  const lines = [
    await addFood(db, id, egg, q(2, 'œuf', 50)),
    await addFood(db, id, rice, q(150)),
    await addFood(db, id, milk, q(200, 'ml')),
  ] as const;
  if (portions !== 1) await setEntry(db, id, { portions });
  return { id, lines };
}

const near = (actual: number | null | undefined, expected: number) =>
  assert.ok(Math.abs((actual ?? NaN) - expected) < 1e-9, `${actual} au lieu de ${expected}`);
const view = async (db: Db, id: number) => (await entryView(db, id))!;
const lineOf = async (db: Db, entryId: number, lineId: number) =>
  (await view(db, entryId)).lines.find((line) => line.id === lineId)!;
const quantities = async (db: Db, id: number) =>
  (await view(db, id)).lines.map((l) => [l.quantity, l.unit_label, l.unit_amount]);

/** Tout le journal, colonne par colonne. */
const dump = async (db: Db) => ({
  entries: await db.all('SELECT * FROM entry ORDER BY id'),
  lines: await db.all('SELECT * FROM entry_line ORDER BY id'),
  analyses: await db.all('SELECT * FROM analysis ORDER BY id'),
});
const analyse = (db: Db, entryId: number, kind: string, state: string) =>
  db.run("INSERT INTO analysis (entry_id, kind, state, response) VALUES (?, ?, ?, '{\"statut\":\"ok\"}')", [entryId, kind, state]);

// ------------------------------------------------------------------ Lire

test('J1 une entrée s’ouvre avec ses lignes dans l’ordre, leurs apports et leur total', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  const { entry, title, lines: shown, total } = await view(s.db, id);
  assert.deepEqual([entry.day, entry.time, entry.portions, entry.photo_file], [D23, '12:30', 1, null]);
  assert.equal(title, 'Oeuf, riz blanc, lait');
  assert.deepEqual(shown.map((l) => [l.id, l.name, l.amounts.kcal]), [
    [lines[0], 'Oeuf, cru', 140],
    [lines[1], 'Riz blanc, cuit', 232.5],
    [lines[2], 'Lait', 92],
  ]);
  near(total.kcal, 464.5);
  assert.equal(total.lines, 3);
  assert.equal(await entryView(s.db, id + 1), null);
  await s.db.run('UPDATE entry_line SET position = 9 WHERE id = ?', [lines[0]]);
  assert.deepEqual((await view(s.db, id)).lines.map((l) => l.id), [lines[1], lines[2], lines[0]]);
});

test('J9 le jour range ses entrées par section, puis par heure, puis par ordre d’arrivée ; J6 un goûter est dans Midi', async () => {
  const { db, rice } = await fresh();
  const add = async (time: string, name: string, meal?: 'dinner') => {
    const id = await createEntry(db, { day: D23, time, name, ...(meal && { meal }) });
    await addFood(db, id, rice, q(100));
  };
  await add('20:00', 'soupe');
  await add('16:30', 'compote');
  await add('12:30', 'plat');
  await add('12:30', 'dessert');
  await add('12:00', 'entrée');
  await add('08:00', 'café');
  await add('13:00', 'dîner avancé', 'dinner'); // repas choisi à la main : l'heure ne le déplace pas
  await createEntry(db, { day: D24, time: '08:00', name: 'autre jour' });

  const day = await dayView(db, D23);
  assert.deepEqual(
    day.entries.map((e) => e.title),
    ['café', 'entrée', 'plat', 'dessert', 'compote', 'dîner avancé', 'soupe'],
  );
  assert.equal(day.day, D23);
  assert.equal(day.total!.entries, 7);
  near(day.total!.kcal, 7 * 155);
});

test('J9 un jour sans rien n’a ni entrée ni total', async () => {
  const { db } = await fresh();
  assert.deepEqual(await dayView(db, D23), { day: D23, total: null, entries: [] });
});

test('J19 chaque nutriment compte ses propres inconnues, dans la ligne, l’entrée et le jour', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const unknown = await createFood(s.db, input('Produit', null));
  await addFood(s.db, id, unknown, q(125));
  const { entries, total } = await dayView(s.db, D23);
  assert.deepEqual([total!.kcal_unknown, total!.fiber_unknown, total!.protein_unknown], [1, 4, 0]);
  near(total!.kcal, 464.5);
  assert.equal(entries[0]!.total.kcal_unknown, 1);
  assert.deepEqual([entries[0]!.lines[3]!.amounts.kcal, entries[0]!.lines[3]!.amounts.protein], [null, 12.5]);
});

test('J19 une entrée sans ligne est en attente', async () => {
  const { db } = await fresh();
  await createEntry(db, { ...NOON, needs_review: 1, photo_file: 'a.jpg' });
  const { entries, total } = await dayView(db, D23);
  assert.deepEqual([total!.pending, entries[0]!.total.lines, entries[0]!.lines], [1, 0, []]);
  assert.deepEqual([entries[0]!.title, entries[0]!.entry.photo_file], ['Repas en attente', 'a.jpg']);
});

test('D2 une écriture lancée pendant la lecture d’un jour ne le montre pas à moitié changé', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const reading = dayView(s.db, D23);
  const removing = removeEntry(s.db, id);
  const { entries, total } = await reading;
  assert.deepEqual([entries.length, entries[0]!.lines.length, entries[0]!.total.lines, total!.entries], [1, 3, 3, 1]);
  await removing;
  assert.deepEqual(await dayView(s.db, D23), { day: D23, total: null, entries: [] });
});

// ----------------------------------------------------------------- Noter

test('J5 le premier aliment crée l’entrée, les suivants la rejoignent, toujours à la fin', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  await removeLine(s.db, lines[0]);
  await removeLine(s.db, lines[1]);
  await addFood(s.db, id, s.pizza, q(1, 'pièce'));
  assert.deepEqual((await view(s.db, id)).lines.map((l) => l.name), ['Lait', 'Pizza']);
  assert.equal((await dayView(s.db, D23)).entries.length, 1);
});

test('J5 un aliment disparu entre-temps ne laisse pas une entrée vide', async () => {
  const { db, rice } = await fresh();
  await addFood(db, await createEntry(db, NOON), rice, q(100));
  const before = await dump(db);
  await assert.rejects(
    db.tx(async (tx) => addFood(tx, await createEntry(tx, NOON), 999, q(100))),
    /n’existe plus/,
  );
  assert.deepEqual(await dump(db), before);
});

test('J6 la section se déduit de l’heure, sauf si elle est donnée ; un goûter d’avant le reste', async () => {
  const { db } = await fresh();
  const meal = async (time: string, given?: 'snack') =>
    (await view(db, await createEntry(db, { day: D23, time, ...(given && { meal: given }) }))).entry.meal;
  assert.deepEqual(
    [await meal('10:59'), await meal('11:00'), await meal('16:59'), await meal('17:00'), await meal('18:00', 'snack')],
    ['breakfast', 'lunch', 'lunch', 'dinner', 'snack'],
  );
});

test('D3 la ligne copie les valeurs du jour, correction comprise, et ne les relit plus', async () => {
  const { db, rice } = await fresh();
  await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'protein', 3.5)", [rice]);
  const id = await createEntry(db, NOON);
  const line = await addFood(db, id, rice, q(150));
  await updateFood(db, rice, { ...RICE, name: 'Autre', kcal: 999, protein: 99 });
  await db.run('DELETE FROM food_correction');
  const { name, kcal, protein, fiber, basis, origin, position } = await lineOf(db, id, line);
  assert.deepEqual({ name, kcal, protein, fiber, basis, origin, position }, {
    ...{ name: 'Riz blanc, cuit', kcal: 155, protein: 3.5, fiber: null, basis: 'g', origin: 'user', position: 0 },
  });
});

// --------------------------------------------------------------- Modifier

test('J3 deux portions doublent le total et ce qu’il y a dans ma part ; la base garde les lignes pour une portion', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const stored = async () => (await s.db.all<{ quantity: number }>('SELECT quantity FROM entry_line ORDER BY id')).map((l) => l.quantity);
  const before = [await stored(), await quantities(s.db, id)] as const;
  await setEntry(s.db, id, { portions: 2 });
  const { entry, total } = await view(s.db, id);
  assert.equal(entry.portions, 2);
  near(total.kcal, 929);
  assert.deepEqual(await stored(), before[0]);
  assert.deepEqual(await quantities(s.db, id), before[1].map(([quantity, ...unit]) => [(quantity as number) * 2, ...unit]));
});

test('J4 une ligne seule absorbe les portions', async () => {
  const { db, egg } = await fresh();
  const id = await createEntry(db, NOON);
  await addFood(db, id, egg, q(2, 'œuf', 50));
  await setEntry(db, id, { portions: 1.5 });
  assert.deepEqual(await quantities(db, id), [[3, 'œuf', 50]]);
  assert.equal((await view(db, id)).entry.portions, 1);
  near((await view(db, id)).total.kcal, 210);
});

test('J4 retirer l’avant-dernière ligne : la dernière absorbe les portions', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s, 1.5);
  await removeLine(s.db, lines[0]);
  assert.equal((await view(s.db, id)).entry.portions, 1.5);
  await removeLine(s.db, lines[2]);
  assert.deepEqual(await quantities(s.db, id), [[225, 'g', 1]]);
  assert.equal((await view(s.db, id)).entry.portions, 1);
  near((await view(s.db, id)).total.kcal, 348.75);
});

test('J1 retirer la dernière ligne supprime l’entrée', async () => {
  const { db, rice } = await fresh();
  const id = await createEntry(db, NOON);
  const line = await addFood(db, id, rice, q(100));
  assert.equal((await dump(db)).entries.length, 1);
  await removeLine(db, line);
  assert.deepEqual(await dump(db), { entries: [], lines: [], analyses: [] });
});

test('J7 changer l’heure redéduit la section ; changer la section laisse l’heure', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const now = async () => {
    const { day, time, meal } = (await view(s.db, id)).entry;
    return [day, time, meal];
  };
  await setEntry(s.db, id, { meal: 'breakfast' });
  assert.deepEqual(await now(), [D23, '12:30', 'breakfast']);
  await setEntry(s.db, id, { time: '19:45' });
  assert.deepEqual(await now(), [D23, '19:45', 'dinner']);
  await setEntry(s.db, id, { time: '09:00', meal: 'snack' });
  assert.deepEqual(await now(), [D23, '09:00', 'snack']);
  await setEntry(s.db, id, { day: D22 });
  assert.deepEqual(await now(), [D22, '09:00', 'snack']);
});

test('J8 un nom choisi remplace celui des lignes ; l’effacer le fait revenir', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  await setEntry(s.db, id, { name: 'Chez moi' });
  assert.equal((await view(s.db, id)).title, 'Chez moi');
  await setEntry(s.db, id, { portions: 2 }); // ne touche que ce qui est donné
  assert.equal((await view(s.db, id)).title, 'Chez moi');
  await setEntry(s.db, id, { name: '' });
  assert.equal((await view(s.db, id)).title, 'Oeuf, riz blanc, lait');
});

test('J14 une quantité ou une mesure changée ne touche que sa ligne', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  await setQuantity(s.db, lines[1], q(1.5, 'bol', 150));
  assert.deepEqual(await quantities(s.db, id), [[2, 'œuf', 50], [1.5, 'bol', 150], [200, 'ml', 1]]);
});

test('J13 changer l’aliment garde le poids et prend les valeurs de la nouvelle fiche', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  await changeFood(s.db, lines[0], s.rice); // 2 œufs de 50 g
  assert.deepEqual((await quantities(s.db, id))[0], [100, 'g', 1]);
  const line = await lineOf(s.db, id, lines[0]);
  assert.deepEqual([line.food_id, line.name, line.kcal, line.position], [s.rice, 'Riz blanc, cuit', 155, 0]);
  await changeFood(s.db, lines[1], s.milk); // 150 g : 1 ml vaut 1 g (A13)
  assert.deepEqual((await quantities(s.db, id))[1], [150, 'ml', 1]);
  assert.equal((await lineOf(s.db, id, lines[1])).basis, 'ml');
});

test('J13 vers une fiche à la pièce : une pièce ; depuis une pièce, sans poids connu : ce qu’ajouterait le +', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  await changeFood(s.db, lines[2], s.pizza);
  assert.deepEqual((await quantities(s.db, id))[2], [1, 'pièce', 1]);
  assert.equal((await lineOf(s.db, id, lines[2])).amounts.kcal, 800);
  await changeFood(s.db, lines[2], await createFood(s.db, { ...EGG, name: 'Oeuf dur' }));
  assert.deepEqual((await quantities(s.db, id))[2], [1, 'œuf', 50]);
});

test('J13 un produit en attente remplacé à la main sort de la file des codes à chercher', async () => {
  const { db, rice } = await fresh();
  const id = await createEntry(db, NOON);
  const { lastId } = await db.run(
    "INSERT INTO entry_line (entry_id, position, barcode, name, quantity) VALUES (?, 0, '3000000000001', 'Produit', 125)",
    [id],
  );
  await changeFood(db, lastId, rice);
  assert.equal((await lineOf(db, id, lastId)).barcode, null);
  await assert.rejects(changeFood(db, lastId, 999), /n’existe plus/);
  assert.equal((await lineOf(db, id, lastId)).name, 'Riz blanc, cuit');
});

test('I9 la première modification à la main lève le « ≈ » et signe la ligne touchée, elle seule', async () => {
  const s = await fresh();
  const { db, egg, rice, milk } = s;
  const byAi = async (foods: number[]) => {
    const id = await createEntry(db, { ...NOON, needs_review: 1 });
    const lines: number[] = [];
    for (const food of foods) lines.push(await addFood(db, id, food, q(100), 'seen'));
    return { id, lines };
  };
  const state = async (id: number) => {
    const { entry, lines } = await view(db, id);
    return [entry.needs_review, ...lines.map((l) => l.origin)];
  };
  const three = [egg, rice, milk];
  assert.deepEqual(await state((await byAi(three)).id), [1, 'seen', 'seen', 'seen']);

  const cases: [(e: { id: number; lines: number[] }) => Promise<unknown>, (string | number)[]][] = [
    [({ lines }) => setQuantity(db, lines[1]!, q(80)), [0, 'seen', 'user', 'seen']],
    [({ lines }) => changeFood(db, lines[2]!, rice), [0, 'seen', 'seen', 'user']],
    [({ id }) => addFood(db, id, rice, q(50)), [0, 'seen', 'seen', 'seen', 'user']],
    [({ lines }) => removeLine(db, lines[0]!), [0, 'seen', 'seen']],
    [({ id }) => setEntry(db, id, { name: 'Midi', portions: 2 }), [1, 'seen', 'seen', 'seen']],
  ];
  for (const [change, expected] of cases) {
    const entry = await byAi(three);
    await change(entry);
    assert.deepEqual(await state(entry.id), expected);
  }
  const alone = await byAi([egg]); // J4 : ici, changer les portions change la quantité
  await setEntry(db, alone.id, { portions: 2 });
  assert.deepEqual(await state(alone.id), [0, 'user']);
});

// ------------------------------------------------------------- Ma part

test('J3 deux parts : l’écran montre 4 œufs et 300 g de riz, la base garde une portion', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  await setEntry(s.db, id, { portions: 2 });
  const { lines, total, grams } = await view(s.db, id);
  assert.deepEqual(lines.map((l) => [l.quantity, l.amounts.kcal]), [[4, 280], [300, 465], [400, 184]]);
  near(total.kcal, 929);
  near(grams, 900);
  assert.deepEqual(await s.db.all('SELECT quantity FROM entry_line ORDER BY id'), [{ quantity: 2 }, { quantity: 150 }, { quantity: 200 }]);
});

test('J3 ce qui se tape ou s’ajoute est dans ma part : divisé par les portions avant d’être écrit', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s);
  await setEntry(s.db, id, { portions: 2 });
  await setQuantity(s.db, lines[1], q(200));
  await addFood(s.db, id, s.egg, q(100));
  assert.deepEqual((await view(s.db, id)).lines.map((l) => l.quantity), [4, 200, 400, 100]);
  near((await view(s.db, id)).total.kcal, 280 + 310 + 184 + 140);
  assert.deepEqual((await s.db.all<{ quantity: number }>('SELECT quantity FROM entry_line ORDER BY id')).map((l) => l.quantity), [2, 100, 200, 50]);
  await changeFood(s.db, lines[1], s.egg); // garde le poids (J13)
  assert.deepEqual((await view(s.db, id)).lines[1]!.quantity, 200);
});

test('J3 en grammes, ce sont les portions qui changent, de 0,05 à 50 ; à la pièce, ma part n’a pas de poids', async () => {
  const s = await fresh();
  const { id } = await lunch(s); // 100 + 150 + 200 g
  await setGrams(s.db, id, 900);
  const { entry, grams, total } = await view(s.db, id);
  assert.deepEqual([entry.portions, grams], [2, 900]);
  near(total.kcal, 929);
  await setGrams(s.db, id, 1);
  assert.equal((await view(s.db, id)).entry.portions, 0.05);
  await addFood(s.db, id, s.pizza, q(1, 'pièce'));
  assert.equal((await view(s.db, id)).grams, null);
  await setGrams(s.db, id, 500); // rien à régler
  assert.equal((await view(s.db, id)).entry.portions, 0.05);
});

test('J36 pour 100 g : la part ne bouge pas, les autres lignes se partagent le reste, chacune dans sa mesure', async () => {
  const s = await fresh();
  const { id, lines } = await lunch(s, 2); // 900 g : 2 × (100 + 150 + 200)
  await setPer100(s.db, lines[1], 50); // de 33,3 à 50 g de riz pour 100 g
  const { lines: now, grams, entry } = await view(s.db, id);
  near(grams, 900);
  assert.equal(entry.portions, 2);
  near(now[1]!.quantity, 450);
  assert.equal(now[0]!.unit_label, 'œuf');
  near(now[0]!.quantity * 50, 150); // 200 g d'œuf et 400 de lait se partagent 450 g
  near(now[2]!.quantity, 300);
});

test('J37 un plat pesé cuit retient ce que la cuisson a fait perdre : une ligne ajoutée, changée ou retirée change la part d’autant', async () => {
  const s = await fresh();
  const id = await createEntry(s.db, { ...NOON, portions: 2, loss_g: 50, from_recipe: 'recipe:12' }); // 300 g de riz sec en font 250 cuits
  const weighed = async () => (await view(s.db, id)).grams;
  const rice = await addFood(s.db, id, s.rice, q(600));
  assert.equal(await weighed(), 500);
  await setQuantity(s.db, rice, q(700));
  assert.equal(await weighed(), 600);
  const egg = await addFood(s.db, id, s.egg, q(2, 'œuf', 50));
  assert.equal(await weighed(), 700);
  const removed = await removeLine(s.db, egg);
  assert.deepEqual([(await view(s.db, id)).entry.portions, await weighed()], [1, 700]); // une seule ligne : son poids à elle (J4)
  await restore(s.db, removed);
  assert.deepEqual([(await view(s.db, id)).entry.portions, await weighed()], [2, 700]);
  // Annulé après une autre modification, le plat a toujours perdu ce qu'il a perdu.
  const again = await removeLine(s.db, egg);
  await setEntry(s.db, id, { time: '20:15' });
  await restore(s.db, again);
  assert.deepEqual([(await view(s.db, id)).entry.time, await weighed()], ['20:15', 700]);
});

test('J37 J14 un poids retapé chiffre à chiffre passe par moins que la perte : la part retrouve son poids cuit', async () => {
  const s = await fresh();
  const id = await createEntry(s.db, { ...NOON, loss_g: 200 }); // une sauce : 300 g de lignes, 100 g cuits
  const rice = await addFood(s.db, id, s.rice, q(250));
  await addFood(s.db, id, s.egg, q(50));
  const weighed = async (typed: number) => (await setQuantity(s.db, rice, q(typed)), (await view(s.db, id)).grams);
  assert.deepEqual([await weighed(2), await weighed(26), await weighed(260)], [52, 76, 110]); // « 2 », « 26 », puis « 260 »
});

test('J16 une copie reprend la recette, le poids de la part et l’emballage d’origine', async () => {
  const s = await fresh();
  const id = await createEntry(s.db, { ...NOON, portions: 2, loss_g: 20, from_recipe: 'mealdb:53006' });
  await addFoods(s.db, id, [{ foodId: s.rice, q: q(100) }, { foodId: s.egg, q: q(40) }], { from: s.pizza });
  const { created } = await copyEntries(s.db, [id], { day: D24, time: '20:00' });
  const { entry, lines, grams } = await view(s.db, created[0]!);
  assert.deepEqual([entry.from_recipe, entry.portions, lines.map((l) => l.from_food_id)], ['mealdb:53006', 2, [s.pizza, s.pizza]]);
  assert.deepEqual([grams, (await view(s.db, id)).grams], [100, 100]); // 140 g de lignes, 20 perdus dans chaque part
});

// --------------------------------------------------------------- Annuler

/** Une entrée analysée, aux positions trouées, plus une autre qui ne doit jamais bouger. */
async function analysed(portions = 1.5169) {
  const s = await fresh();
  await lunch(s);
  const { id, lines } = await lunch(s, portions);
  await s.db.run("UPDATE entry SET needs_review = 1, photo_file = 'a.jpg', name = 'Midi', created_at = '2026-12-23T11:30:00Z' WHERE id = ?", [id]);
  await s.db.run("UPDATE entry_line SET position = position * 10, origin = 'seen' WHERE entry_id = ?", [id]);
  await analyse(s.db, id, 'photo', 'done');
  await analyse(s.db, id, 'correction', 'answered');
  return { ...s, id, lines };
}

test('J15 supprimer une entrée puis annuler rend tout : identifiants, positions, portions, analyses', async () => {
  const { db, id } = await analysed();
  const before = await dump(db);
  const removed = await removeEntry(db, id);
  const after = await dump(db);
  assert.deepEqual([after.entries.length, after.lines.length, after.analyses.length], [1, 3, 0]);
  await restore(db, removed);
  assert.deepEqual(await dump(db), before);
  await restore(db, removed); // « Annuler » touché deux fois
  assert.deepEqual(await dump(db), before);
});

test('J15 retirer une ligne puis annuler rend l’entrée telle qu’avant', async () => {
  const { db, lines } = await analysed();
  const before = await dump(db);
  const removed = await removeLine(db, lines[1]);
  assert.equal((await dump(db)).lines.length, 5);
  await restore(db, removed);
  assert.deepEqual(await dump(db), before);
});

test('J15 retirer l’avant-dernière ligne puis annuler rend aussi portions et quantité', async () => {
  const { db, lines } = await analysed(2);
  await removeLine(db, lines[0]);
  const before = await dump(db);
  const removed = await removeLine(db, lines[2]);
  assert.notDeepEqual((await dump(db)).entries, before.entries);
  await restore(db, removed);
  assert.deepEqual(await dump(db), before);
});

test('J15 retirer la dernière ligne puis annuler rend l’entrée qu’elle avait emportée', async () => {
  const { db, id, lines } = await analysed();
  await removeLine(db, lines[0]);
  await removeLine(db, lines[1]);
  const before = await dump(db);
  const removed = await removeLine(db, lines[2]);
  assert.equal(await entryView(db, id), null);
  await restore(db, removed);
  assert.deepEqual(await dump(db), before);
});

test('J15 annuler après avoir noté autre chose, au même identifiant, garde les deux', async () => {
  const s = await analysed();
  const { db, id } = s;
  const removed = await removeEntry(db, id);
  const other = await lunch(s);
  await analyse(db, other.id, 'text', 'waiting');
  assert.equal(other.id, id); // SQLite a repris les identifiants libérés
  const noted = await dump(db);
  await restore(db, removed);

  const now = await dump(db);
  assert.deepEqual(now.entries.slice(0, 2), noted.entries);
  assert.deepEqual(now.lines.slice(0, 6), noted.lines);
  assert.deepEqual(now.analyses.slice(0, 1), noted.analyses);
  const [back] = (await dayView(db, D23)).entries.filter((e) => e.title === 'Midi');
  assert.deepEqual([back!.entry.portions, back!.entry.photo_file], [1.5169, 'a.jpg']);
  assert.deepEqual(back!.lines.map((l) => [l.name, l.position]), [['Oeuf, cru', 0], ['Riz blanc, cuit', 10], ['Lait', 20]]);
  const analyses = await db.all('SELECT kind, state FROM analysis WHERE entry_id = ? ORDER BY id', [back!.entry.id]);
  assert.deepEqual(analyses, [{ kind: 'photo', state: 'done' }, { kind: 'correction', state: 'answered' }]);
});

test('J15 annuler le retrait d’une ligne ne ramène pas en arrière une analyse qui a avancé', async () => {
  const { db, lines } = await analysed();
  await db.run("UPDATE analysis SET state = 'running', response = NULL WHERE kind = 'correction'");
  const removed = await removeLine(db, lines[1]);
  await db.run("UPDATE analysis SET state = 'answered', response = '{\"lignes\":[]}' WHERE kind = 'correction'");
  await restore(db, removed);
  assert.deepEqual(await db.all("SELECT state, response FROM analysis WHERE kind = 'correction'"), [
    { state: 'answered', response: '{"lignes":[]}' },
  ]);
  assert.equal((await dump(db)).lines.length, 6);
});

test('J15 annuler le retrait d’une ligne garde ce qui a changé depuis : quantité, ajout, jour, heure', async () => {
  const { db, id, egg, lines } = await analysed(2);
  const removed = await removeLine(db, lines[1]);
  await setQuantity(db, lines[0], q(3, 'œuf', 50));
  const added = await addFood(db, id, egg, q(80)); // reprend parfois l'identifiant libéré
  await setEntry(db, id, { day: D24, time: '20:15' });
  await restore(db, removed);
  const { entry, lines: now } = await view(db, id);
  assert.deepEqual([entry.day, entry.time, entry.portions], [D24, '20:15', 2]);
  // Dans ma part de 2 portions (J3) : 400 ml de lait et 300 g de riz n'ont pas bougé, 3 œufs et 80 g y ont été tapés.
  assert.deepEqual(now.map((l) => [l.name, l.quantity]).sort(), [['Lait', 400], ['Oeuf, cru', 3], ['Oeuf, cru', 80], ['Riz blanc, cuit', 300]]);
  assert.ok(now.some((l) => l.id === added));
});

test('J15 J4 portions absorbées, puis l’autre ligne corrigée : la ligne rendue compte pour toutes les portions', async () => {
  const { db, id, lines } = await analysed(2);
  await removeLine(db, lines[0]);
  const removed = await removeLine(db, lines[2]); // 200 ml pour chacune des 2 portions ; le riz passe à 300 g
  await setQuantity(db, lines[1], q(250));
  await restore(db, removed);
  const { entry, lines: now } = await view(db, id);
  assert.equal(entry.portions, 1);
  assert.deepEqual(now.map((l) => [l.name, l.quantity]), [['Riz blanc, cuit', 250], ['Lait', 400]]);
});

test('J15 annuler après la suppression de la fiche rend la ligne, sans son lien', async () => {
  const { db, id, rice } = await analysed();
  const removed = await removeEntry(db, id);
  await deleteFood(db, rice);
  await restore(db, removed);
  const line = (await view(db, id)).lines[1]!;
  assert.deepEqual([line.name, line.food_id, line.kcal], ['Riz blanc, cuit', null, 155]);
});

test('J15 retirer ce qui n’existe plus le dit et ne change rien', async () => {
  const { db, id, lines } = await analysed();
  await removeLine(db, lines[1]);
  const before = await dump(db);
  await assert.rejects(removeLine(db, lines[1]), /n’existe plus/);
  await assert.rejects(removeEntry(db, id + 9), /n’existe plus/);
  assert.deepEqual(await dump(db), before);
});

// ---------------------------------------------------------------- Copier

test('J16 40 g d’une barre à 400 kcal, fiche corrigée à 450 : original 160, copie 180', async () => {
  const { db } = await fresh();
  const bar = await createFood(db, input('Barre maison', 400));
  const id = await createEntry(db, NOON);
  await addFood(db, id, bar, q(40));
  await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'kcal', 450)", [bar]);
  const { created } = await copyEntries(db, [id], { day: D24 });
  near((await view(db, id)).total.kcal, 160);
  near((await view(db, created[0]!)).total.kcal, 180);
});

test('J16 une valeur devenue inconnue dans la fiche est inconnue dans la copie', async () => {
  const { db, rice } = await fresh();
  const id = await createEntry(db, NOON);
  await addFood(db, id, rice, q(150));
  await updateFood(db, rice, { ...RICE, kcal: null });
  const { created } = await copyEntries(db, [id], { day: D24 });
  const [line] = (await view(db, created[0]!)).lines;
  assert.deepEqual([line!.kcal, line!.protein], [null, 10]);
});

test('J16 fiche disparue, ou comptée autrement : la copie garde les valeurs de la ligne', async () => {
  const { db, rice, egg } = await fresh();
  const id = await createEntry(db, NOON);
  await addFood(db, id, rice, q(150));
  await addFood(db, id, egg, q(2, 'œuf', 50));
  await deleteFood(db, rice);
  await updateFood(db, egg, { ...EGG, name: 'Oeuf', basis: 'piece', kcal: 70 });
  const { created } = await copyEntries(db, [id], { day: D24 });
  const { lines, total } = await view(db, created[0]!);
  assert.deepEqual(
    lines.map((l) => [l.food_id, l.name, l.basis, l.quantity, l.unit_label, l.unit_amount, l.kcal]),
    [[null, 'Riz blanc, cuit', 'g', 150, 'g', 1, 155], [egg, 'Oeuf, cru', 'g', 2, 'œuf', 50, 140]],
  );
  near(total.kcal, 372.5);
});

test('J16 la copie reprend nom, portions, lignes, « ≈ », origines et code en attente, pas la photo', async () => {
  const { db, id } = await analysed();
  await db.run("UPDATE entry_line SET food_id = NULL, barcode = '3000000000001', kcal = NULL WHERE entry_id = ? AND name = 'Lait'", [id]);
  const { created, pending } = await copyEntries(db, [id], { day: D24 });
  assert.deepEqual([created.length, pending], [1, 0]);
  const [copy, source] = [await view(db, created[0]!), await view(db, id)];
  const { name, portions, needs_review, photo_file, day, time, meal } = copy.entry;
  assert.deepEqual({ name, portions, needs_review, photo_file, day, time, meal }, {
    ...{ name: 'Midi', portions: 1.5169, needs_review: 1, photo_file: null, day: D24, time: '12:30', meal: 'lunch' },
  });
  const bare = (lines: typeof copy.lines) => lines.map(({ id, entry_id, ...line }) => line);
  assert.deepEqual(bare(copy.lines), bare(source.lines));
  assert.deepEqual([copy.lines[2]!.barcode, copy.lines[2]!.origin, copy.lines[2]!.position], ['3000000000001', 'seen', 20]);
  assert.deepEqual(await db.all('SELECT * FROM analysis WHERE entry_id = ?', [copy.entry.id]), []);
});

test('J17 copier hier ajoute ses entrées aux mêmes heures et repas, sans rien remplacer', async () => {
  const s = await fresh();
  const { db, rice } = s;
  const { id } = await lunch(s);
  await setEntry(db, id, { meal: 'breakfast' }); // un repas choisi à la main suit la copie
  await addFood(db, await createEntry(db, { day: D23, time: '08:00' }), rice, q(100));
  await createEntry(db, { day: D23, time: '19:45', needs_review: 1 }); // en attente
  await addFood(db, await createEntry(db, { day: D24, time: '07:00', name: 'déjà là' }), rice, q(200));
  const yesterday = await dayView(db, D23);

  const { created, pending } = await copyDay(db, D23, D24);
  assert.deepEqual([created.length, pending], [2, 1]);
  const today = await dayView(db, D24);
  assert.deepEqual(
    today.entries.map(({ entry, title }) => [entry.time, entry.meal, title]),
    [['07:00', 'breakfast', 'déjà là'], ['08:00', 'breakfast', 'Riz blanc'], ['12:30', 'breakfast', 'Oeuf, riz blanc, lait']],
  );
  near(today.total!.kcal, 310 + 155 + 464.5);
  assert.deepEqual(await dayView(db, D23), yesterday);

  await removeEntries(db, created); // « Annuler »
  assert.deepEqual((await dayView(db, D24)).entries.map((e) => e.title), ['déjà là']);
  assert.deepEqual(await dayView(db, D23), yesterday);
});

test('J17 copie et original vivent séparément', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const { created } = await copyDay(s.db, D23, D24);
  const copy = await view(s.db, created[0]!);
  await setQuantity(s.db, copy.lines[1]!.id, q(200));
  await removeLine(s.db, copy.lines[2]!.id);
  near((await view(s.db, created[0]!)).total.kcal, 140 + 310);
  near((await view(s.db, id)).total.kcal, 464.5);
});

test('J17 une copie qui échoue en route ne laisse rien', async () => {
  const s = await fresh();
  const { db, rice } = s;
  await addFood(db, await createEntry(db, { day: D23, time: '08:00' }), rice, q(100));
  await lunch(s);
  const before = await dump(db);
  await db.script("CREATE TEMP TRIGGER arret BEFORE INSERT ON entry_line WHEN NEW.name = 'Lait' BEGIN SELECT RAISE(ABORT, 'arrêt'); END");
  await assert.rejects(copyDay(db, D23, D24), /arrêt/);
  assert.deepEqual(await dump(db), before);
});

test('J17 la copie d’un jour garde l’ordre du journal et celui des « Déjà utilisés »', async () => {
  const s = await fresh();
  const add = async (time: string, name: string, ...foods: number[]) => {
    const id = await createEntry(s.db, { day: D23, time, name });
    for (const food of foods) await addFood(s.db, id, food, q(100));
  };
  await add('20:00', 'soupe', s.pizza); // le dîner, noté avant le déjeuner
  await add('12:30', 'plat', s.egg, s.rice);
  await add('12:30', 'dessert', s.milk);
  const names = async (day: string) => (await dayView(s.db, day)).entries.map((entry) => entry.title);
  const recent = await recentFoodIds(s.db);
  await copyDay(s.db, D23, D24);
  assert.deepEqual(await names(D24), ['plat', 'dessert', 'soupe']);
  assert.deepEqual(await recentFoodIds(s.db), recent);
});

test('J18 « Noter à nouveau » : aujourd’hui, à l’heure du moment, au repas de cette heure', async () => {
  const s = await fresh();
  const { id } = await lunch(s, 2);
  const { created } = await copyEntries(s.db, [id], { day: D24, time: '19:45' });
  const { entry, total } = await view(s.db, created[0]!);
  assert.deepEqual([entry.day, entry.time, entry.meal, entry.portions], [D24, '19:45', 'dinner', 2]);
  near(total.kcal, 929);
});

test('J18 une entrée en attente ne se copie pas, une entrée disparue s’ignore', async () => {
  const { db } = await fresh();
  const id = await createEntry(db, { ...NOON, needs_review: 1 });
  assert.deepEqual(await copyEntries(db, [id, id + 9], { day: D24 }), { created: [], pending: 1 });
  assert.deepEqual(await copyEntries(db, [], { day: D24 }), { created: [], pending: 0 });
});

// ---------------------------------------------------------------- Vitesse

/** La même base, qui note les requêtes reçues, transactions comprises. */
const listen = (db: Db, asked: [string, Params?][]): Db => ({
  ...db,
  all: (sql, params) => (asked.push([sql, params]), db.all(sql, params)),
  get: (sql, params) => (asked.push([sql, params]), db.get(sql, params)),
  run: (sql, params) => (asked.push([sql, params]), db.run(sql, params)),
  tx: (fn) => db.tx((tx) => fn(listen(tx, asked))),
});

test('partie 16 un jour se lit en autant de requêtes, qu’il ait une entrée ou dix', async () => {
  const s = await fresh();
  const count = async () => {
    const asked: [string, Params?][] = [];
    assert.ok((await dayView(listen(s.db, asked), D23)).entries.length);
    return asked.length;
  };
  await lunch(s);
  const one = await count();
  for (let i = 0; i < 9; i++) await lunch(s);
  assert.equal(await count(), one);
});

test('partie 16 lire, noter, copier et annuler ne parcourent jamais tout le journal', async () => {
  const s = await fresh();
  const asked: [string, Params?][] = [];
  const db = listen(s.db, asked);
  const { id, lines } = await lunch({ ...s, db });
  await dayView(db, D23);
  await entryView(db, id);
  await budgetOn(db, D23);
  await quantitiesToAdd(db, await recentFoodIds(db));
  await setEntry(db, id, { portions: 2 });
  await changeFood(db, lines[0], s.rice);
  await restore(db, await removeLine(db, lines[1]));
  await restore(db, await removeEntry(db, id));
  await removeEntries(db, (await copyDay(db, D23, D24)).created);

  for (const [sql, params] of asked) {
    const plan = await s.db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, params);
    // « SCAN day_total » relit ce que la vue a rendu : les lignes du jour seulement.
    const scans = plan.filter(({ detail }) => /^SCAN (e|l|f|u|entry|entry_line|food|food_unit|target_period)\b/.test(detail));
    assert.deepEqual(scans, [], sql);
  }
});

test('A20 P14 un emballage détaillé par Claude : ses aliments le retiennent, les lignes d’à côté non', async () => {
  const s = await fresh();
  const id = await createEntry(s.db, NOON);
  const pack = await addFood(s.db, id, s.pizza, { quantity: 1, unit_label: 'pièce', unit_amount: 1 });
  await addFood(s.db, id, s.milk, q(200, 'ml'));
  await s.db.tx((tx) =>
    bornFromPack(tx, id, s.pizza, async () => {
      await tx.run('DELETE FROM entry_line WHERE id = ?', [pack]);
      await addFoods(tx, id, [{ foodId: s.rice, q: q(100) }, { foodId: s.egg, q: q(50) }], { origin: 'seen' });
    }),
  );
  const { lines } = (await entryView(s.db, id))!;
  assert.deepEqual(lines.map((line) => [line.name, line.from_food_id]), [['Lait', null], ['Riz blanc, cuit', s.pizza], ['Oeuf, cru', s.pizza]]);
  // Seul dans son repas : la première ligne neuve reprend son numéro et sa place.
  const alone = await createEntry(s.db, NOON);
  const line = await addFood(s.db, alone, s.pizza, { quantity: 1, unit_label: 'pièce', unit_amount: 1 });
  await s.db.tx((tx) =>
    bornFromPack(tx, alone, s.pizza, async () => {
      await tx.run('DELETE FROM entry_line WHERE id = ?', [line]);
      await addFoods(tx, alone, [{ foodId: s.rice, q: q(100) }, { foodId: s.egg, q: q(50) }], { origin: 'seen' });
    }),
  );
  assert.deepEqual((await entryView(s.db, alone))!.lines.map((one) => one.from_food_id), [s.pizza, s.pizza]);
});

test('J17 copyable compte les entrées d’un jour qui se copient : pas celles en attente', async () => {
  const { db, rice } = await fresh();
  assert.equal(await copyable(db, D23), 0);
  await addFood(db, await createEntry(db, NOON), rice, q(100));
  await createEntry(db, NOON); // en attente
  assert.equal(await copyable(db, D23), 1);
  assert.equal(await copyable(db, D24), 0);
});

// ----------------------------------------------------------- Copier vers

test('J22 un déjeuner copié sur trois jours : mêmes heures, mêmes repas, valeurs relues (J16)', async () => {
  const s = await fresh();
  const { id } = await lunch(s, 2);
  await setEntry(s.db, id, { meal: 'snack' }); // un goûter de la V1 : la copie en reste un (J16)
  const coffee = await createEntry(s.db, { day: D23, time: '13:10', name: 'Café' });
  await addFood(s.db, coffee, s.milk, q(100, 'ml'));
  const before = await dayView(s.db, D23);
  await updateFood(s.db, s.rice, input('Riz blanc, cuit', 255));

  const days = ['2026-12-25', '2026-12-26', '2026-12-30'];
  const { created, pending } = await copyTo(s.db, [id, coffee], [...days, days[0]!]); // un jour ne reçoit qu'une copie
  assert.deepEqual([created.length, pending], [6, 0]);
  for (const day of days) {
    const { entries } = await dayView(s.db, day);
    assert.deepEqual(entries.map((e) => [e.title, e.entry.time, e.entry.meal, e.entry.portions]), [
      ['Oeuf, riz blanc, lait', '12:30', 'snack', 2],
      ['Café', '13:10', 'lunch', 1],
    ]);
    near(entries[0]!.total.kcal, 2 * (464.5 + 150));
  }
  assert.deepEqual(await dayView(s.db, D23), before);
  await removeEntries(s.db, created); // « Annuler »
  assert.equal((await dayView(s.db, days[0]!)).entries.length, 0);
});

test('I16 une entrée en attente ne se copie pas et se compte une fois, quel que soit le nombre de jours', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const waiting = await createEntry(s.db, NOON);
  const { created, pending } = await copyTo(s.db, [id, waiting], [D22, D24]);
  assert.deepEqual([created.length, pending], [2, 1]);
});

test('J22 copier vers plusieurs jours : tout ou rien', async () => {
  const s = await fresh();
  const { id } = await lunch(s);
  const before = await dump(s.db);
  await assert.rejects(copyTo(s.db, [id], [D24, '2026-02-30']));
  assert.deepEqual(await dump(s.db), before);
});

test('J27 de quoi montrer un repas : sa photo, sinon celle de sa recette, sinon son emballage', async () => {
  const { db, rice, egg } = await fresh();
  const picture = async (id: number) => (await view(db, id)).picture;
  const id = await createEntry(db, { ...NOON, from_recipe: 'mealdb:53006' });
  await addFood(db, id, rice, q(100));
  assert.deepEqual(await picture(id), { photo: null, dish: 'mealdb:53006', pack: null });
  await db.run("UPDATE entry SET photo_file = 'a.jpg' WHERE id = ?", [id]);
  assert.equal((await picture(id)).photo, 'a.jpg');

  // Une recette de la bibliothèque que j'ai modifiée garde la photo de l'originale ; la mienne passe devant.
  await db.run("INSERT INTO recipe (id, name, photo_file, source, source_ref) VALUES (12, 'Moussaka', 'b.jpg', 'mealdb', '53006')");
  const mine = await createEntry(db, { ...NOON, from_recipe: 'recipe:12' });
  await addFood(db, mine, rice, q(100));
  assert.deepEqual(await picture(mine), { photo: 'b.jpg', dish: 'mealdb:53006', pack: null });

  // Un produit noté tel quel, puis un emballage décomposé : la photo du produit dans les deux cas.
  await db.run("UPDATE food SET image_url = 'https://a/pack.jpg' WHERE id = ?", [egg]);
  const product = await createEntry(db, NOON);
  await addFood(db, product, egg, q(100));
  assert.equal((await picture(product)).pack, 'https://a/pack.jpg');
  const parts = await createEntry(db, NOON);
  await addFoods(db, parts, [{ foodId: rice, q: q(50) }, { foodId: rice, q: q(20) }], { from: egg });
  assert.equal((await picture(parts)).pack, 'https://a/pack.jpg');
  await addFood(db, product, rice, q(10)); // à deux, ce n'est plus la photo du repas
  assert.equal((await picture(product)).pack, null);
});
