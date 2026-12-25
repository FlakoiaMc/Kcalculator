import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Basis, FoodInput, Quantity } from '../core/types.ts';
import type { Db } from './db.ts';
import { createFood, deleteFood, foodById, foodItems, quantitiesToAdd, recentFoodIds, setUserUnit, updateFood } from './foods.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';

const fresh = async () => {
  const db = openNode();
  await openSchema(db);
  return db;
};
const input = (name: string, rest: Partial<FoodInput> = {}): FoodInput => ({
  ...{ name, basis: 'g', unit: null },
  ...{ kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null },
  ...rest,
});
const q = (quantity: number, unit_label = 'g', unit_amount = 1): Quantity => ({ quantity, unit_label, unit_amount });

/** Une fiche qui ne vient pas de l'utilisateur. */
const reference = async (db: Db, name: string, source: 'ciqual' | 'off' = 'ciqual', kcal = 100, brand: string | null = null) =>
  (await db.run('INSERT INTO food (source, source_code, name, brand, food_group, food_subgroup, kcal) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    ...[source, name, name, brand, '04', 'oeufs', kcal],
  ])).lastId;

/** Une ligne écrite au journal, dans sa propre entrée. */
const note = async (db: Db, foodId: number, quantity = q(100), { day = '2026-12-24', basis = 'g' as Basis } = {}) => {
  const entry = await db.run("INSERT INTO entry (day, time, meal) VALUES (?, '12:30', 'lunch')", [day]);
  await db.run(
    `INSERT INTO entry_line (entry_id, position, food_id, name, quantity, unit_label, unit_amount, basis, kcal)
     VALUES (?, 0, ?, 'noté', ?, ?, ?, ?, 50)`,
    [entry.lastId, foodId, quantity.quantity, quantity.unit_label, quantity.unit_amount, basis],
  );
};

test('A9 A19 l’index de recherche : « nom, marque », groupes de Ciqual, calories corrigées, de quoi montrer une image', async () => {
  const db = await fresh();
  const egg = await reference(db, 'Oeuf, cru', 'ciqual', 140);
  await reference(db, 'Yaourt nature', 'off', 60, 'Marque test');
  await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'kcal', 142)", [egg]);
  await db.run("UPDATE food SET is_favorite = 1, quality_note = 'sucres > glucides', image_url = 'https://exemple.org/yaourt.jpg' WHERE source = 'off'");
  const bar = await createFood(db, input('Barre maison', { basis: 'piece' }));
  assert.deepEqual(await foodItems(db), [
    {
      ...{ id: egg, source: 'ciqual', source_code: 'Oeuf, cru', name: 'Oeuf, cru', brand: null, image_url: null },
      ...{ basis: 'g', kcal: 142, is_favorite: 0, quality_note: null },
      ...{ label: 'Oeuf, cru', group: '04', subgroup: 'oeufs' },
    },
    {
      ...{ id: 2, source: 'off', source_code: 'Yaourt nature', name: 'Yaourt nature', brand: 'Marque test', image_url: 'https://exemple.org/yaourt.jpg' },
      ...{ basis: 'g', kcal: 60, is_favorite: 1 },
      ...{ quality_note: 'Plus de sucres que de glucides.', label: 'Yaourt nature, Marque test', group: '04', subgroup: 'oeufs' },
    },
    {
      ...{ id: bar, source: 'personal', source_code: null, name: 'Barre maison', brand: null, image_url: null },
      ...{ basis: 'piece', kcal: null, is_favorite: 0 },
      ...{ quality_note: null, label: 'Barre maison', group: null, subgroup: null },
    },
  ]);
});

test('A10 les derniers aliments écrits d’abord, quel que soit le jour noté, chacun une fois', async () => {
  const db = await fresh();
  const [egg, rice, bar] = [await reference(db, 'Oeuf'), await reference(db, 'Riz'), await createFood(db, input('Barre'))];
  await reference(db, 'Jamais noté');
  assert.deepEqual(await recentFoodIds(db), []);
  await note(db, egg);
  await note(db, rice, q(1), { day: '2026-12-01' });
  await note(db, bar);
  await note(db, egg, q(2), { day: '2025-01-01' });
  assert.deepEqual(await recentFoodIds(db), [egg, bar, rice]);
  assert.deepEqual(await recentFoodIds(db, 2), [egg, bar]);
  await deleteFood(db, bar);
  assert.deepEqual(await recentFoodIds(db), [egg, rice]);
});

test('A10 champ vide : les vingt derniers', async () => {
  const db = await fresh();
  for (let i = 0; i < 25; i++) await note(db, await reference(db, `Aliment ${i}`));
  assert.deepEqual(await recentFoodIds(db), Array.from({ length: 20 }, (_, i) => 25 - i));
});

test('A11 le + ajoute la dernière quantité notée, sinon la première mesure, sinon 100 g, 100 ml ou 1 pièce', async () => {
  const db = await fresh();
  const [rice, tomato, egg] = [await reference(db, 'Riz'), await reference(db, 'Tomate'), await reference(db, 'Oeuf')];
  await db.batch("INSERT INTO food_unit (food_id, label, kind, amount, position, origin) VALUES (?, ?, 'piece', ?, ?, 'reference')", [
    ...[[tomato, 'quartier', 30, 2], [tomato, 'tomate', 120, 1], [rice, 'bol', 150, 1]],
  ]);
  const [soup, pizza] = [await createFood(db, input('Soupe', { basis: 'ml' })), await createFood(db, input('Pizza', { basis: 'piece' }))];
  await note(db, rice, q(200));
  await note(db, rice, q(1.5, 'bol', 150), { day: '2026-12-01' });
  await note(db, egg, q(80));
  assert.deepEqual(await quantitiesToAdd(db, [pizza, rice, soup, tomato, egg]), new Map([
    [pizza, q(1, 'pièce')],
    [rice, q(1.5, 'bol', 150)],
    [soup, q(100, 'ml')],
    [tomato, q(1, 'tomate', 120)],
    [egg, q(80)],
  ]));
  assert.deepEqual(await quantitiesToAdd(db, []), new Map());
});

test('A11 la dernière quantité suit la fiche : mesure corrigée, ou aliment désormais compté à la pièce', async () => {
  const db = await fresh();
  const bread = await createFood(db, input('Pain maison', { unit: { label: 'tranche', amount: 30 } }));
  await note(db, bread, q(2, 'tranche', 30));
  await updateFood(db, bread, input('Pain maison', { unit: { label: 'tranche', amount: 45 } }));
  assert.deepEqual((await quantitiesToAdd(db, [bread])).get(bread), q(2, 'tranche', 45));

  const pizza = await createFood(db, input('Pizza'));
  await note(db, pizza, q(350));
  await updateFood(db, pizza, input('Pizza', { basis: 'piece' }));
  assert.deepEqual((await quantitiesToAdd(db, [pizza])).get(pizza), q(1, 'pièce')); // et non 350 pizzas
});

test('A12 créer un aliment : seul le nom est obligatoire, un champ vide est inconnu', async () => {
  const db = await fresh();
  const id = await createFood(db, input(' Quinoua ')); // iOS ajoute une espace après une suggestion
  assert.deepEqual(await foodById(db, id), {
    food: {
      ...{ id, source: 'personal', source_code: null, name: 'Quinoua', brand: null, food_group: null, food_subgroup: null },
      ...{ basis: 'g', kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null },
      ...{ quality_note: null, is_favorite: 0, corrections: 0 },
      ...{ family: null, image_url: null, is_dish: 0, parts_at: null },
    },
    units: [],
  });
  assert.equal(await foodById(db, id + 1), null);
});

test('A12 créer un aliment avec ses valeurs et sa mesure', async () => {
  const db = await fresh();
  const id = await createFood(db, input('Barre maison', { kcal: 400, protein: 8, carbs: 60, fat: 14.2, unit: { label: 'barre ', amount: 40 } }));
  const { food, units } = (await foodById(db, id))!;
  assert.deepEqual([food.kcal, food.protein, food.carbs, food.fat, food.fiber], [400, 8, 60, 14.2, null]);
  assert.deepEqual(units, [{ label: 'barre', kind: 'autre', amount: 40, position: 0, origin: 'user' }]);
});

test('A12 une création refusée ne laisse pas un aliment sans sa mesure', async () => {
  const db = await fresh();
  await assert.rejects(createFood(db, input('Barre', { unit: { label: 'barre', amount: 0 } })), /constraint/i);
  await assert.rejects(createFood(db, input('  ')), /constraint/i);
  assert.deepEqual(await foodItems(db), []);
});

test('A12 modifier un aliment créé remplace valeurs et mesure, sans toucher aux repas notés', async () => {
  const db = await fresh();
  const id = await createFood(db, input('Barre', { kcal: 400, protein: 8, unit: { label: 'barre', amount: 40 } }));
  await note(db, id, q(1, 'barre', 40));
  const lines = await db.all('SELECT * FROM entry_line');

  await updateFood(db, id, input('Barre choco', { kcal: 450, unit: { label: 'part', amount: 25 } }));
  const { food, units } = (await foodById(db, id))!;
  assert.deepEqual([food.name, food.kcal, food.protein, food.basis], ['Barre choco', 450, null, 'g']);
  assert.deepEqual(units.map((u) => [u.label, u.amount]), [['part', 25]]);
  assert.deepEqual(await db.all('SELECT * FROM entry_line'), lines);

  await updateFood(db, id, input('Barre choco', { basis: 'piece', kcal: 180 }));
  const changed = (await foodById(db, id))!;
  assert.deepEqual([changed.food.basis, changed.food.kcal, changed.units], ['piece', 180, []]);
});

test('A12 supprimer un aliment créé laisse les repas intacts', async () => {
  const db = await fresh();
  const id = await createFood(db, input('Barre', { unit: { label: 'barre', amount: 40 } }));
  await note(db, id, q(1, 'barre', 40));
  const total = await db.all('SELECT * FROM day_total');
  const [line] = await db.all('SELECT * FROM entry_line');
  await deleteFood(db, id);
  assert.equal(await foodById(db, id), null);
  assert.deepEqual(await db.all('SELECT * FROM day_total'), total);
  assert.deepEqual(await db.all('SELECT * FROM entry_line'), [{ ...line, food_id: null }]);
});

test('A12 une fiche Ciqual ou un produit ne se modifie ni ne se supprime ainsi', async () => {
  const db = await fresh();
  const [egg, yogurt] = [await reference(db, 'Oeuf'), await reference(db, 'Yaourt', 'off')];
  const bar = await createFood(db, input('Barre'));
  const before = await db.all("SELECT * FROM food WHERE source <> 'personal'");
  for (const id of [egg, yogurt]) {
    await assert.rejects(updateFood(db, id, input('Autre', { unit: { label: 'part', amount: 30 } })), /personnel/);
  }
  for (const id of [egg, yogurt, bar, bar]) await deleteFood(db, id); // « Supprimer » touché deux fois : sans effet
  assert.deepEqual(await db.all('SELECT * FROM food'), before);
  assert.deepEqual(await db.all('SELECT * FROM food_unit'), []);
});

test('P7 une fiche créée d’après l’emballage garde le code du produit inconnu', async () => {
  const db = await fresh();
  const id = await createFood(db, { ...input('Biscuits', { kcal: 450 }), barcode: '3000000000001' });
  assert.equal((await foodById(db, id))!.food.source_code, '3000000000001');
  const plain = await createFood(db, input('Pain'));
  assert.equal((await foodById(db, plain))!.food.source_code, null);
});

test('P6 une mesure ajoutée à une fiche Ciqual laisse les siennes, et se retire', async () => {
  const db = await fresh();
  const id = await reference(db, 'Oeuf');
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, origin) VALUES (?, 'œuf', 'piece', 50, 'reference')", [id]);
  const labels = async () => (await foodById(db, id))!.units.map(({ label }) => label).toSorted();
  await setUserUnit(db, id, { label: 'gros œuf', amount: 65 });
  await setUserUnit(db, id, { label: 'petit œuf', amount: 40 });
  assert.deepEqual(await labels(), ['petit œuf', 'œuf']);
  await setUserUnit(db, id, null);
  assert.deepEqual(await labels(), ['œuf']);
});
