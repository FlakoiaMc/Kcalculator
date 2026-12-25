import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { letterAnswer } from '../../../e2e/bibliotheque.ts';
import type { FodmapChoices, FodmapLine, SwapFood } from '../../core/fodmap.ts';
import { classify } from '../../recipes/classify.ts';
import { buildRecipe, readMeals } from '../../recipes/library.ts';
import type { RecipeTables } from '../../recipes/tables.ts';
import type { ShelfDish } from '../library.ts';
import { addedText, changesText, cookText, labelsText, leftText, nextPortions, reasonText, rowsOf, shownOf, siteOf } from './shown.ts';

/** Les vraies tables et les vraies fiches Ciqual, sur la bibliothèque inventée des essais. */
const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
const foods = new Map(db.prepare('SELECT * FROM food').all().map((food) => [food.code as string, food as unknown as SwapFood]));
db.close();
const meals = [...'abcdefghijklmnopqrstuvwxyz'].flatMap((letter) => readMeals(letterAnswer(letter)));
function dishOf(id: string, choices: FodmapChoices = {}): ShelfDish {
  const { recipe } = buildRecipe(meals.find((meal) => meal.id === id)!, tables, foods);
  return { ...recipe!, photo_file: null, mealId: id, ...classify(recipe!.ref, recipe!, { tables, foods, month: 12, choices }) };
}
const SALAD = dishOf('53011'); // quinoa et poulet : seul l'ail est à retirer

test('R11 la fiche montre une part ; ses poids à cuisiner, crus, suivent les portions', () => {
  const moussaka = dishOf('53006');
  const shown = shownOf(moussaka, false);
  assert.equal(shown.totals.kcal.toFixed(), '463');
  const rows = rowsOf(moussaka, shown).map(({ name, raw }) => `${name} ${cookText(raw, 4)}`);
  assert.deepEqual(rows.slice(0, 3), ['Bœuf 500\u00a0g', 'Aubergine 300\u00a0g', 'Yaourt à la grecque 150\u00a0g']);
  assert.equal(cookText(125, 2), '250\u00a0g');
  assert.equal(cookText(null, 2), '?\u00a0g');
  assert.equal(cookText(0.004, 1), '0,01\u00a0g'); // un trait de vanille pour trente biscuits : jamais zéro
});

test('R17 la version low FODMAP refait calories et catégories ; ce qui change passe en tête, ancien nom compris', () => {
  const [plain, adapted] = [shownOf(SALAD, false), shownOf(SALAD, true)];
  const garlic = SALAD.lines.find(({ name }) => name === 'Ail')!;
  assert.ok(Math.abs(plain.totals.kcal - garlic.amounts.kcal! - adapted.totals.kcal) < 1e-9);
  assert.equal(adapted.totals.kcal_unknown, 0);
  assert.deepEqual([plain.check!.ok, adapted.check!.ok, adapted.categories.includes('low_fodmap')], [false, true, false]);
  const [first, ...rest] = rowsOf(SALAD, adapted);
  assert.deepEqual(first, { key: 'garlic clove', before: 'Ail', name: null, raw: null });
  assert.deepEqual(rest.map(({ name }) => name), SALAD.lines.filter((line) => line !== garlic).map(({ name }) => name));
  assert.ok(rest.every((row) => row.before === undefined));
});

test('R17 un aliment remplacé garde son image et dit son nouveau poids ; sans version, la fiche reste celle de la recette', () => {
  const pie = dishOf('53489'); // deux changements : le lait et l'oignon
  const [milk, onion] = rowsOf(pie, shownOf(pie, true));
  assert.deepEqual([milk!.before, milk!.name, milk!.key, cookText(milk!.raw, 6)], ['Lait demi-écrémé', 'Lait sans lactose', 'milk', '412\u00a0g']);
  assert.deepEqual([onion!.before, onion!.name], ['Oignon', null]);
  assert.equal(dishOf('52915').adapted, null);
  assert.equal(shownOf(dishOf('52915'), true).adapted, false);
});

test('R17 ce que les étapes d’origine ne savent pas : ce qui change, dans l’ordre de la liste ; l’originale n’a rien à dire', () => {
  assert.equal(changesText(shownOf(SALAD, true).changes), 'À changer : ail, retiré.');
  const pie = dishOf('53489');
  assert.equal(changesText(shownOf(pie, true).changes), 'À changer : lait demi-écrémé, lait sans lactose ; oignon, retiré.');
  assert.deepEqual([shownOf(pie, false).changes, shownOf(dishOf('52915'), true).changes], [[], []]);
  const gone = (...names: string[]) => changesText(names.map((from) => ({ from, to: null, raw: null, grams: null })));
  assert.equal(gone('Échalotes', 'Tête d’ail', 'Mélange d’épices à l’ail'), 'À changer : échalotes, retirées ; tête d’ail, retirée ; mélange d’épices à l’ail, retiré.');
  assert.equal(gone('Oignon, cru'), 'À changer : oignon, retiré.'); // une des miennes : le nom de Ciqual
});

test('R16 une puce dit pourquoi son ingrédient est refusé, ou quoi lire', () => {
  const said = (reason: FodmapLine['reason'], served: number | null = null, cap: number | null = null) =>
    reasonText({ line: SALAD.lines[0]!, ok: false, reason, served, cap });
  assert.deepEqual([said('excluded'), said('unlisted'), said('weightless')], ['écarté', 'pas dans la liste', 'poids inconnu']);
  assert.equal(said('label'), "vérifie l'emballage");
  assert.equal(said('over', 90, 65), '90\u00a0g, plus de 65');
  assert.equal(said('over', 60.4, 60), '60,4\u00a0g, plus de 60'); // « 60 g, plus de 60 » ne dirait rien
  assert.deepEqual([said('listed'), said('capped', 50, 60)], ['', '']);
});

test('R16 le rappel réunit les emballages à lire', () => {
  assert.equal(labelsText(['moutarde']), 'Vérifie : moutarde sans ail ni oignon');
  assert.equal(labelsText(['jambon', 'moutarde', 'curry en poudre']), 'Vérifie : jambon, moutarde et curry en poudre sans ail ni oignon');
  assert.equal(labelsText([]), '');
});

test('R11 l’annonce dit la section et s’accorde avec le plat', () => {
  assert.equal(addedText('Moussaka', 'dinner'), 'Moussaka ajoutée au soir');
  assert.equal(addedText('Saumon au four, fenouil et tomates', 'lunch'), 'Saumon au four, fenouil et tomates ajouté à midi');
  assert.equal(addedText('Œufs brouillés', 'breakfast'), 'Œufs brouillés ajoutés au matin');
  const word = (title: string) => addedText(title, 'dinner').slice(title.length + 1).split(' ')[0];
  for (const title of ['Salade niçoise au thon', 'Épaule de porc', 'Pizza']) assert.equal(word(title), 'ajoutée', title);
  for (const title of ['Crêpes', 'Aubergines farcies', 'Lasagnes']) assert.equal(word(title), 'ajoutées', title);
  for (const title of ['Couscous', 'Mijoté de bœuf', 'Cheesecake', 'Tajine d’agneau', 'Potage', 'Riz cantonais', 'Bœuf bourguignon', 'Crumble']) assert.equal(word(title), 'ajouté', title);
  for (const title of ['Haricots noirs', 'Poivrons farcis']) assert.equal(word(title), 'ajoutés', title);
});

test('R11 ce qu’il restera : au plus, si la recette ou le jour a des valeurs inconnues', () => {
  assert.deepEqual(leftText({ kcal: 297, unknown: false }), ['Il te restera ', '297\u00a0kcal']);
  assert.deepEqual(leftText({ kcal: 297, unknown: true }), ['Il te restera au plus ', '297\u00a0kcal']);
  assert.deepEqual(leftText({ kcal: -120, unknown: false }), ['', '120 de trop']);
  assert.deepEqual(leftText({ kcal: -1120, unknown: true }), ['au moins ', '1\u202f120 de trop']);
  assert.deepEqual(leftText({ kcal: 0, unknown: false }), ['Il te restera ', '0\u00a0kcal']);
});

test('R11 combien on cuisine : d’une portion à cinquante, une à la fois', () => {
  assert.deepEqual([nextPortions(2, 1), nextPortions(2, -1), nextPortions(1, -1), nextPortions(50, 1)], [3, 1, null, null]);
  assert.deepEqual([nextPortions(2.5, 1), nextPortions(2.5, -1), nextPortions(0.5, 1), nextPortions(0.5, -1)], [3, 2, 1, null]);
});

test('R13 le nom d’un site, sans son « www »', () => {
  assert.equal(siteOf('https://www.marmiton.org/recettes/x.aspx'), 'marmiton.org');
  assert.equal(siteOf('https://cuisine.journaldesfemmes.fr/a'), 'cuisine.journaldesfemmes.fr');
  assert.equal(siteOf('pas une adresse'), 'pas une adresse');
});
