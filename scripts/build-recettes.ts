/**
 * « npm run recettes » : contrôle data/ sur toute la bibliothèque de TheMealDB et écrit public/recettes.json (R9).
 * « npm run recettes -- ingredients 3 » ou « -- recettes 5 » : un lot de cent lignes, sans rien écrire. Mode d'emploi : data/LISEZMOI.md.
 */
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fmt, plural } from '../src/core/format.ts';
import { buildRecipe, type Meal, readMeals } from '../src/recipes/library.ts';
import { gramsOf } from '../src/recipes/measure.ts';
import { readFoods } from './recettes/ciqual.ts';
import { checkIngredients, checkRecipes, type Fault, LOT, lotOf, unknownIngredients, usesOf } from './recettes/controle.ts';
import { loadTables, toJson } from './recettes/donnees.ts';
import { download, readLetters } from './recettes/mealdb.ts';

const root = join(import.meta.dirname, '..');
const cache = join(root, '.cache/mealdb');
const [table, number] = process.argv.slice(2);
if (table && !['ingredients', 'recettes'].includes(table)) throw new Error('« ingredients 3 », « recettes 5 », ou rien');

await download(cache);
const meals = readLetters(cache).flatMap(readMeals).sort((a, b) => (a.id < b.id ? -1 : 1));
const uses = usesOf(meals);
const foods = readFoods();
const tables = load();

if (table === 'ingredients') checkIngredientLot(Number(number));
else if (table === 'recettes') checkRecipeLot(Number(number));
else checkAll();

function load() {
  try {
    // Un autre remplit son lot : son fichier à moitié écrit n'arrête pas le mien.
    return loadTables((file, error) => {
      if (!table || file === `${table}.csv` || file === `${table}-${Number(number)}.csv`) throw error;
      console.log(`${file} ne se lit pas encore : sauté.`);
    });
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}

function show(title: string, faults: readonly Fault[], limit = Infinity): number {
  console.log(`\n${faults.length ? `${title} : ${faults.length}` : `${title} : rien`}`);
  for (const { text, times } of faults.slice(0, limit)) console.log(`  ${text}${times > 1 ? ` (${times})` : ''}`);
  if (faults.length > limit) console.log(`  … et ${faults.length - limit} de plus`);
  return faults.length;
}

function finish(errors: number) {
  console.log(errors ? `\n${errors} ${plural(errors, 'erreur')}.` : '\nTout est bon.');
  process.exitCode = errors ? 1 : 0;
}

function checkIngredientLot(lot: number) {
  const keys = lotOf(uses.keys(), lot);
  const mine = new Map(keys.map((key) => [key, uses.get(key)!]));
  console.log(`Lot ${lot} : ${keys.length} ingrédients, de « ${keys[0]} » à « ${keys.at(-1)} »\n`);
  const rows = new Map(tables.ingredients.map((row) => [row.key, row]));
  const named = (code: string) => foods.get(code)?.name ?? '?';
  for (const { key, measures } of mine.values()) {
    const row = rows.get(key);
    if (!row) continue;
    const { raw, served } = row;
    const read = [...measures.keys()].map((measure) => {
      const grams = gramsOf(measure, row);
      return `« ${measure} » ${grams === null ? '?' : `${fmt(grams, 1)} g`}`;
    });
    console.log(`${key} = ${row.name} (${row.base}) : ${named(raw)}${raw === served ? '' : ` → ${named(served)}`}\n    ${read.join(' · ')}`);
  }
  finish(show('À corriger', checkIngredients(mine, tables, foods)));
}

/** Le poids cru de toute la recette ; null : une quantité au moins ne se lit pas encore. */
function raws({ ingredients }: Meal): number | null {
  const rows = new Map(tables.ingredients.map((row) => [row.key, row]));
  const grams = ingredients.map(({ key, measure }) => (rows.has(key) ? gramsOf(measure, rows.get(key)!) : null));
  return grams.includes(null) ? null : grams.reduce<number>((sum, one) => sum + one!, 0);
}

function checkRecipeLot(lot: number) {
  const ids = new Set(lotOf(meals.map(({ id }) => id), lot));
  const mine = meals.filter(({ id }) => ids.has(id));
  console.log(`Lot ${lot} : ${mine.length} recettes, de ${mine[0]!.id} à ${mine.at(-1)!.id}\n`);
  for (const meal of mine) {
    const { recipe, refusals } = buildRecipe(meal, tables, foods);
    if (recipe) {
      const { kcal, protein, carbs, fat } = recipe.totals;
      console.log(
        `${meal.id} ${recipe.title} (${meal.title}) : ${recipe.portions} × ${fmt(recipe.grams)} g, ${fmt(kcal)} kcal, ` +
          `P ${fmt(protein)}, G ${fmt(carbs)}, L ${fmt(fat)} ; ${recipe.minutes ?? '?'} min, ${recipe.kind}, ${fmt(raws(meal)!)} g crus`,
      );
    } else if (refusals[0]!.reason !== 'unlisted')
      console.log(`${meal.id} (${meal.title}) attend : ${[...new Set(refusals.flatMap((one) => ('key' in one ? one.key : one.reason)))].join(', ')}`);
  }
  // Les seules lignes du lot : celles des autres se contrôlent dans le leur.
  const own = { ...tables, recipes: tables.recipes.filter(({ id }) => ids.has(id)) };
  const { absent, waiting, faults } = checkRecipes(mine, own, foods);
  show('En attente d’ingredients.csv, pas une erreur de ce lot', waiting);
  const missing = absent.map(({ id, title }) => ({ times: 1, text: `${id} (${title}) : absente de recettes.csv` }));
  finish(show('À corriger', [...missing, ...faults]));
}

function checkAll() {
  const { shown, absent, waiting, faults } = checkRecipes(meals, tables, foods);
  const errors =
    show('Ingrédients à corriger', [...checkIngredients(uses, tables, foods), ...unknownIngredients(uses, tables)], 40) +
    show('Recettes à corriger', faults, 40);
  show('Ingrédients qui bloquent des recettes de la table', waiting, 40);
  console.log(`\nAffichées : ${shown.length} sur ${meals.length}. Absentes de recettes.csv, donc écartées : ${absent.length}.`);

  const file = join(root, 'public/recettes.json');
  writeFileSync(file, toJson(tables));
  console.log(`public/recettes.json : ${tables.ingredients.length} ingrédients, ${tables.recipes.length} recettes, ${Math.ceil(statSync(file).size / 1024)} Ko`);
  writeHelp();
  finish(errors);
}

/** Deux tableaux pour ceux qui remplissent data/. Ils contiennent des textes de TheMealDB : ils restent dans .cache/. */
function writeHelp() {
  const line = (cells: readonly (string | number)[]) => cells.map((cell) => String(cell).replace(/\s+/g, ' ').trim()).join('\t');
  const write = (name: string, rows: readonly (readonly (string | number)[])[]) => writeFileSync(join(cache, name), `${rows.map(line).join('\n')}\n`);

  write('ingredients.tsv', [
    ['lot', 'cle', 'recettes', 'quantites'],
    ...[...uses.values()].sort((a, b) => (a.key < b.key ? -1 : 1)).map(({ key, recipes, measures }, i) => [
      1 + Math.floor(i / LOT), key, recipes,
      [...measures].sort((a, b) => b[1] - a[1]).map(([measure, times]) => `${measure || '(vide)'}${times > 1 ? ` ×${times}` : ''}`).join(' | '),
    ]),
  ]);

  const PORTIONS = /\bserves? (?:about )?\d|\b\d+ (?:servings?|portions?|people|persons?|plates|bowls)\b|\b(?:into|between|among) (?:\w+ ){0,2}(?:\d+|two|three|four|five|six|eight|ten|twelve)\b|\bmakes (?:about |around )?\d/i;
  const DURATION = /\b(?:\d+(?:[.,]\d+)?|an?|half an)(?:\s*(?:-|–|to)\s*\d+)?\s*(?:min(?:ute)?s?|hours?|hrs?|h)\b(?:\s*(?:and\s*)?\d+\s*min(?:ute)?s?)?|\bovernight\b/gi;
  write('recettes.tsv', [
    ['lot', 'id', 'titre', 'categorie', 'pays', 'ingredients', 'grammes_crus', 'phrases_sur_les_portions', 'durees_citees'],
    ...meals.map((meal, i) => [
      1 + Math.floor(i / LOT), meal.id, meal.title, meal.category ?? '', meal.area ?? '', meal.ingredients.length,
      raws(meal)?.toFixed(0) ?? '',
      meal.steps.split(/(?<=[.!?])\s+|\r?\n/).filter((sentence) => PORTIONS.test(sentence)).slice(0, 3).map((sentence) => sentence.slice(0, 160)).join(' | '),
      (meal.steps.match(DURATION) ?? []).join(', '),
    ]),
  ]);
  console.log('.cache/mealdb/ingredients.tsv et recettes.tsv : refaits');
}
