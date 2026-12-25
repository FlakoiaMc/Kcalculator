import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { dayOf, addDays, timeOf } from '../core/day.ts';
import type { FoodInput } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { createFood } from '../db/foods.ts';
import { addFood, createEntry, dayView, setEntry } from '../db/journal.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { recipeView } from '../db/recipes.ts';
import { copyInto, copyYesterday, deleteEntry, deleteLine, noteAgain, saveAsRecipe } from './journal.ts';
import { connect, write } from './live.ts';
import { useNav } from './nav.ts';
import { undoToast, useToast } from './toast.ts';

const RICE: FoodInput = {
  ...{ name: 'Riz blanc, cuit', basis: 'g', unit: null },
  ...{ kcal: 155, protein: 3, carbs: 34, fat: 0, fiber: null, sugars: 0, salt: 0 },
};
const today = dayOf(new Date());
const yesterday = addDays(today, -1);

let db: Db;
let rice: number;
beforeEach(async () => {
  db = openNode();
  await openSchema(db);
  connect(db);
  rice = await createFood(db, RICE);
});

const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
/** Une entrée, avec une ligne de riz par quantité donnée. */
async function entry(day: string, time: string, ...grams: number[]) {
  const id = await createEntry(db, { day, time });
  for (const quantity of grams) await addFood(db, id, rice, g(quantity));
  return id;
}
const kcal = async (day: string) => (await dayView(db, day)).entries.map(({ total }) => total.kcal);
const said = () => useToast.getState().current?.text;
const undo = async () => {
  undoToast();
  await new Promise((resolve) => setTimeout(resolve, 20));
};

test('J17 « Copier d’hier » recopie la veille du jour affiché, l’annonce, et s’annule', async () => {
  await entry(yesterday, '08:00', 100);
  await entry(yesterday, '12:30', 200);
  await entry(today, '07:00', 10);
  await copyYesterday(today);
  assert.deepEqual(await kcal(today), [15.5, 155, 310]);
  assert.equal(said(), '2 entrées copiées');
  await undo();
  assert.deepEqual(await kcal(today), [15.5]);
  assert.deepEqual(await kcal(yesterday), [155, 310]);
});

test('I16 une entrée en attente reste où elle est, et l’annonce le dit', async () => {
  const day = addDays(today, 9);
  const from = addDays(day, -1);
  await entry(from, '08:00', 100);
  await entry(from, '12:30', 200);
  await entry(from, '19:00');
  await copyYesterday(day);
  assert.deepEqual(await kcal(day), [155, 310]);
  assert.equal(said(), '2 entrées copiées, 1 en attente laissée');
  await undo();
  assert.deepEqual(await kcal(day), []);
  await entry(from, '20:00');
  await new Promise((resolve) => setTimeout(resolve, 450));
  await copyYesterday(day);
  assert.equal(said(), '2 entrées copiées, 2 en attente laissées');
});

test('J17 un double toucher ne copie qu’une fois ; une seule entrée s’annonce au singulier', async () => {
  const day = addDays(today, 5);
  await entry(addDays(day, -1), '08:00', 100);
  await Promise.all([copyYesterday(day), copyYesterday(day)]);
  await copyYesterday(day);
  assert.deepEqual(await kcal(day), [155]);
  assert.equal(said(), '1 entrée copiée');
});

test('J18 « Noter à nouveau » copie à aujourd’hui, à l’heure du moment, et s’annule', async () => {
  const id = await entry(yesterday, '08:00', 100);
  const before = timeOf(new Date());
  await noteAgain(id);
  const [copy] = (await dayView(db, today)).entries;
  assert.ok([before, timeOf(new Date())].includes(copy!.entry.time));
  assert.equal(said(), `Noté aujourd'hui à ${copy!.entry.time}.`);
  await undo();
  assert.deepEqual(await kcal(today), []);
});

test('J15 supprimer une entrée agit tout de suite, « Annuler » la rétablit', async () => {
  const id = await entry(today, '12:30', 100, 50);
  const before = await dayView(db, today);
  await deleteEntry(id);
  assert.deepEqual(await kcal(today), []);
  assert.equal(said(), 'Entrée supprimée');
  await undo();
  assert.deepEqual(await dayView(db, today), before);
});

test('J15 J1 retirer une ligne dit laquelle ; la dernière emporte l’entrée, et le dit', async () => {
  const id = await entry(today, '12:30', 100, 50);
  const [first, second] = (await dayView(db, today)).entries[0]!.lines;
  assert.equal(await deleteLine(first!), false);
  assert.deepEqual(await kcal(today), [77.5]);
  assert.equal(said(), 'Riz blanc supprimé');
  await undo();
  assert.deepEqual(await kcal(today), [232.5]);
  await new Promise((resolve) => setTimeout(resolve, 450)); // le même geste, plus tard : ce n'est plus un double toucher
  await deleteLine(first!);
  assert.equal(await deleteLine(second!), true);
  assert.equal(said(), 'Entrée supprimée');
  await undo();
  assert.deepEqual((await dayView(db, today)).entries.map((e) => e.entry.id), [id]);
});

test('J22 « Copier vers… » vise plusieurs jours, aux mêmes heures, l’annonce, et s’annule partout', async () => {
  const ids = [await entry(today, '08:00', 100), await entry(today, '12:30', 200)];
  const [first, second] = [addDays(today, 1), addDays(today, 3)];
  await entry(second, '07:00', 10);
  await copyInto(ids, [first, second]);
  assert.deepEqual(await kcal(first), [155, 310]);
  assert.deepEqual(await kcal(second), [15.5, 155, 310]);
  assert.deepEqual((await dayView(db, first)).entries.map((e) => e.entry.time), ['08:00', '12:30']);
  assert.equal(said(), '2 entrées copiées sur 2 jours');
  await undo();
  assert.deepEqual(await kcal(first), []);
  assert.deepEqual(await kcal(second), [15.5]);
  assert.deepEqual(await kcal(today), [155, 310]);
});

test('I16 J22 vers plusieurs jours, une entrée en attente reste et ne se compte qu’une fois', async () => {
  const from = addDays(today, 20);
  const ids = [await entry(from, '08:00', 100), await entry(from, '19:00')];
  await copyInto(ids, [addDays(from, 1), addDays(from, 2)]);
  assert.equal(said(), '1 entrée copiée sur 2 jours, 1 en attente laissée');
  await new Promise((resolve) => setTimeout(resolve, 450));
  await copyInto(ids, [addDays(from, 3)]);
  assert.equal(said(), '1 entrée copiée, 1 en attente laissée');
  assert.deepEqual(await kcal(addDays(from, 3)), [155]);
});

test('R5 « Enregistrer comme recette » reprend nom et lignes, puis ouvre la recette', async () => {
  const id = await entry(today, '12:30', 100, 50);
  void write((tx) => setEntry(tx, id, { name: 'Riz deux fois' })); // tapé à l'instant : l'écran ne l'a pas encore relu
  await saveAsRecipe(id);
  const top = useNav.getState().layers.at(-1);
  assert.ok(top?.kind === 'screen' && top.screen.name === 'recipe');
  const view = await recipeView(db, top.screen.recipeId);
  assert.equal(view!.recipe.name, 'Riz deux fois');
  assert.equal(view!.recipe.yield_portions, 1);
  assert.deepEqual(view!.lines.map(({ name, quantity }) => [name, quantity]), [['Riz blanc, cuit', 100], ['Riz blanc, cuit', 50]]);
  assert.deepEqual(await kcal(today), [232.5]);
});
