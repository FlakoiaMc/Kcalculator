import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { round } from '../core/numbers.ts';
import { portionsFor } from '../core/recipe.ts';
import type { FoodInput } from '../core/types.ts';
import { createFood, foodById, updateFood } from './foods.ts';
import { addFood, copyDay, createEntry, dayView, entryView, setEntry, setQuantity } from './journal.ts';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { addRecipeFood, createRecipe, logRecipe, recipeView, setRecipe } from './recipes.ts';
import { applyReference, type Reference } from './reference.ts';
import { budgetOn, saveTargets, targetOn } from './targets.ts';

/** Rejoue scenario-schema.py avec les fonctions de l'appli, mêmes nombres : étapes 1 à 5, 8, 10 et 11. */

const [BEFORE, YESTERDAY, TODAY, LATER] = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-27'];
const KEEP = { kcal: 2451, protein: 144, carbs: 271, fat: 88 };
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const BAR: FoodInput = {
  ...{ name: 'Barre maison', basis: 'g', unit: null },
  ...{ kcal: 400, protein: 8, carbs: 60, fat: 14.2, fiber: null, sugars: null, salt: null },
};
const grams = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const near = (actual: number, expected: number, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} au lieu de ${expected}`);

const corpus = JSON.parse(
  readFileSync(new URL('../../doc/specs/reference/base/corpus_reel_2025.json', import.meta.url), 'utf8'),
).aliments as Record<string, string & number>[];
const V1: Reference = {
  version: '1',
  foods: corpus.map((a) => ({
    ...{ code: a.code!, name: a.libelle!, food_group: a.groupe!, food_subgroup: a.sous_groupe ?? null, family: null },
    ...{ kcal: a.kcal!, protein: a.proteines!, carbs: a.glucides!, fat: a.lipides! },
    ...{ fiber: a.fibres ?? null, sugars: a.sucres ?? null, salt: null },
  })),
  units: [
    { code: '22000', label: 'œuf', kind: 'piece', amount: 50, position: 0 },
    { code: '20385', label: 'tomate', kind: 'piece', amount: 120, position: 1 },
    { code: '9104', label: 'bol', kind: 'bol', amount: 150, position: 2 },
  ],
};

test('scénario de référence, étapes 1 à 5, 8, 10 et 11', async (t) => {
  const db = openNode();
  await openSchema(db);
  await applyReference(db, V1);
  const food = async (code: string) => (await db.get<{ id: number }>('SELECT id FROM food WHERE source_code = ?', [code]))!.id;
  const [egg, rice, tomato] = [await food('22000'), await food('9104'), await food('20385')];
  const total = async (id: number) => (await entryView(db, id))!.total;
  const kcalOn = async (day: string) => (await dayView(db, day)).total!.kcal;
  let bar = 0;
  let lunch = 0;
  let riceLine = 0;

  await t.test('1. ajouter un aliment personnel', async () => {
    bar = await createFood(db, BAR);
    assert.equal((await foodById(db, bar))!.food.kcal, 400);
  });

  await t.test('2. créer hier une entrée à trois lignes : 2 œufs, 150 g de riz cuit, 1 tomate', async () => {
    await saveTargets(db, KEEP, YESTERDAY);
    lunch = await createEntry(db, { day: YESTERDAY, time: '12:30', name: 'Œufs, riz, tomate' });
    await addFood(db, lunch, egg, { quantity: 2, unit_label: 'œuf', unit_amount: 50 });
    riceLine = await addFood(db, lunch, rice, grams(150));
    await addFood(db, lunch, tomato, { quantity: 1, unit_label: 'tomate', unit_amount: 120 });
    const { kcal, protein, carbs, fat } = await total(lunch);
    near(kcal, 395.54);
    near(protein, 18.245);
    near(carbs, 54.288);
    near(fat, 10.88);
  });

  await t.test('3. changer les portions, puis les calories', async () => {
    await setEntry(db, lunch, { portions: 2 });
    near((await total(lunch)).kcal, 791.08);
    assert.equal((await entryView(db, lunch))!.lines.find((line) => line.id === riceLine)!.quantity, 300); // dans ma part (J3)
    const one = (await total(lunch)).kcal / 2;
    await setEntry(db, lunch, { portions: 600 / one });
    near((await total(lunch)).kcal, 600);
    near((await total(lunch)).portions, 1.5169, 1e-4);
    assert.equal(round(1.52 * one), 601); // d'où des portions gardées exactes
    await setEntry(db, lunch, { portions: 1 });

    const alone = await createEntry(db, { day: BEFORE, time: '12:00' });
    await addFood(db, alone, rice, grams(100));
    await setEntry(db, alone, { portions: 200 / (await total(alone)).kcal });
    near((await entryView(db, alone))!.lines[0]!.quantity, 129.0323, 1e-4);
    near((await total(alone)).kcal, 200);
  });

  await t.test('4. copier le jour', async () => {
    await addFood(db, await createEntry(db, { day: YESTERDAY, time: '16:30', name: 'Barre maison' }), bar, grams(40));
    const yesterday = (await dayView(db, YESTERDAY)).total!;
    near(yesterday.kcal, 555.54);
    near(yesterday.fiber, 3.324);
    assert.equal(yesterday.fiber_unknown, 1);
    const { created, pending } = await copyDay(db, YESTERDAY, TODAY);
    assert.deepEqual([created.length, pending], [2, 0]);
    near(await kcalOn(TODAY), 555.54);
    await setQuantity(db, (await entryView(db, created[0]!))!.lines[1]!.id, grams(200));
    near(await kcalOn(TODAY), 633.04);
    near(await kcalOn(YESTERDAY), 555.54);
  });

  await t.test('5. changer de cible', async () => {
    await saveTargets(db, CUT, TODAY); // modifie « Mes cibles », celui d'hier
    const kcal = async (day: string) => (await targetOn(db, day))!.kcal;
    assert.deepEqual([await kcal(TODAY), await kcal(YESTERDAY), await kcal(BEFORE)], [1961, 2451, 2451]);
    await db.run('DELETE FROM setup'); // aucun écran ne le fait encore : étape 5
    const { setup_id, setup_name, ...yesterday } = (await targetOn(db, YESTERDAY))!;
    assert.deepEqual([yesterday.kcal, setup_name, setup_id], [2451, 'Mes cibles', null]);
    assert.equal((await budgetOn(db, TODAY))!.kcal - round(await kcalOn(TODAY)), 1328);
  });

  await t.test('8. fiche corrigée, puis nouvelle version de Ciqual : la copie en profite, le passé non', async () => {
    await updateFood(db, bar, { ...BAR, kcal: 450 });
    await copyDay(db, YESTERDAY, LATER);
    const barOn = async (day: string) => (await dayView(db, day)).entries.at(-1)!.total.kcal;
    near(await barOn(YESTERDAY), 160);
    near(await barOn(LATER), 180);

    await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'protein', 3.5)", [rice]); // P6, étape 3
    const foods = V1.foods.map((f) => (f.code === '9104' ? { ...f, kcal: 150, protein: 3.15 } : f));
    await applyReference(db, { ...V1, version: '2', foods });
    const { id, kcal, protein } = (await foodById(db, await food('9104')))!.food;
    assert.deepEqual([id, kcal, protein], [rice, 150, 3.5]);
    const line = (await entryView(db, lunch))!.lines.find(({ id }) => id === riceLine)!;
    near(line.amounts.kcal!, 232.5);
  });

  await t.test('10. R3 recette : 2 400 kcal pour 4 portions, 1 200 g cuits, 250 g dans l’assiette', async () => {
    const all = await createFood(db, { ...BAR, name: 'Tout', basis: 'piece', kcal: 100 });
    const chili = await createRecipe(db, { name: 'Chili' });
    await addRecipeFood(db, chili, all, { quantity: 24, unit_label: 'part', unit_amount: 1 });
    await setRecipe(db, chili, { yield_portions: 4, cooked_weight: 1200 });
    near((await recipeView(db, chili))!.total.kcal, 2400);
    const portions = portionsFor({ yield_portions: 4, cooked_weight: 1200 }, 250);
    near(portions, 0.8333, 1e-4);
    near((await total(await logRecipe(db, chili, { day: '2027-01-10', time: '20:00', portions }))).kcal, 500);
  });

  await t.test('11. ce que la base refuse, sans rien laisser', async () => {
    await db.run("INSERT INTO food (source, source_code, name) VALUES ('off', '3000000000001', 'Yaourt test')"); // étape 3
    await saveTargets(db, CUT, TODAY);
    const tables = ['food', 'food_unit', 'entry', 'entry_line', 'setup', 'target_period'];
    const dump = () => Promise.all(tables.map((table) => db.all(`SELECT * FROM ${table}`)));
    const before = await dump();
    const refused: Record<string, () => Promise<unknown>> = {
      'cible incohérente': () => saveTargets(db, { kcal: 2964, protein: 175, carbs: 300, fat: 95 }, TODAY),
      'nom de setup en double, casse différente': () =>
        db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('mes CIBLES', 2000, 150, 193, 70)"),
      'nombre écrit avec une virgule': () => createFood(db, { ...BAR, name: 'Virgule', kcal: '12,5' as unknown as number }),
      'portions à zéro': () => setEntry(db, lunch, { portions: 0 }),
      'date impossible': () => createEntry(db, { day: '2026-02-30', time: '12:00' }),
      'heure impossible': () => createEntry(db, { day: TODAY, time: '29:00' }),
      'valeur négative': () => createFood(db, { ...BAR, name: 'Négatif', kcal: -1 }),
      'même code-barres deux fois': () =>
        db.run("INSERT INTO food (source, source_code, name) VALUES ('off', '3000000000001', 'Doublon')"),
    };
    for (const [what, attempt] of Object.entries(refused)) await assert.rejects(attempt, /constraint|cannot store/i, what);
    assert.deepEqual(await dump(), before);
  });
});
