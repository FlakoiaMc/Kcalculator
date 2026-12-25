import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knownIn, parsePhrase } from '../core/phrase.ts';
import { prepare, search } from '../core/search.ts';
import { foodItems } from './foods.ts';
import { entryView } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { notePhrase } from './phrase.ts';
import { applyReference, readReference } from './reference.ts';

async function read(text: string) {
  const db = openNode();
  await openSchema(db);
  const file = openNode('public/ciqual.sqlite');
  await applyReference(db, await readReference(file));
  const foods = (await foodItems(db)).map((item) => prepare(item));
  const lines = parsePhrase(text, knownIn(foods)).map((said) => ({ said, foodId: search(said.name, foods, 1)[0]?.item.id ?? null }));
  return (await entryView(db, await notePhrase(db, { day: '2026-12-24', time: '12:30' }, lines)))!;
}

test('A16 une phrase devient une entrée marquée « ≈ », nommée par ses aliments (J8)', async () => {
  const { entry, title, lines } = await read('2 œufs, 150 g de riz et une tomate');
  assert.deepEqual([entry.needs_review, entry.name, title], [1, '', 'Oeuf cru, riz blanc, tomate sans précision']);
  assert.deepEqual(lines.map(({ quantity, unit_amount, origin }) => [quantity, unit_amount, origin]), [[2, 50, 'given'], [150, 1, 'given'], [1, 120, 'given']]);
  assert.ok(lines.every(({ kcal }) => kcal !== null));
});

test('A16 I11 un aliment introuvable reste une ligne à compléter, à son poids, valeurs inconnues', async () => {
  const { lines, total } = await read('150 g de xyzzy et une banane');
  const [line] = lines;
  assert.deepEqual([line!.name, line!.food_id, line!.quantity, line!.unit_label, line!.kcal, line!.origin], ['Xyzzy', null, 150, 'g', null, 'given']);
  assert.equal(total.kcal_unknown, 1);
});

test('A16 une quantité tue prend la mesure habituelle, signalée comme supposée', async () => {
  const { lines } = await read('steak frites');
  assert.deepEqual(lines.map(({ name }) => name.split(' ')[0]), ['Boeuf,', 'Frites']);
  assert.ok(lines.every(({ origin }) => origin === 'assumed'));
});
