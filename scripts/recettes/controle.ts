/** Ce que « npm run recettes » contrôle dans les deux tables (R9), avec les fonctions de l'appli. Ni fichier ni réseau ici. */
import type { Kind } from '../../src/core/dish.ts';
import { adapt, checkFodmap } from '../../src/core/fodmap.ts';
import { fmt, plural } from '../../src/core/format.ts';
import { buildRecipe, type Foods, type Meal, type Recipe } from '../../src/recipes/library.ts';
import { missingFor } from '../../src/recipes/measure.ts';
import type { RecipeTables } from '../../src/recipes/tables.ts';

export const LOT = 100;

/** Le lot numéro `lot` : cent noms, dans l'ordre alphabétique. */
export function lotOf(names: Iterable<string>, lot: number): string[] {
  const sorted = [...new Set(names)].sort();
  const lots = Math.ceil(sorted.length / LOT);
  if (!(lot >= 1 && lot <= lots)) throw new Error(`lot ${lot} : il y en a ${lots}`);
  return sorted.slice((lot - 1) * LOT, lot * LOT);
}

/** Ce que la bibliothèque demande d'un ingrédient : `measures`, chaque quantité vue et son compte. */
export interface Use {
  key: string;
  recipes: number;
  measures: Map<string, number>;
}

export function usesOf(meals: readonly Meal[]): Map<string, Use> {
  const uses = new Map<string, Use>();
  for (const { ingredients } of meals) {
    const seen = new Set<string>();
    for (const { key, measure } of ingredients) {
      const use = uses.get(key) ?? { key, recipes: 0, measures: new Map() };
      if (!seen.has(key)) use.recipes++;
      seen.add(key);
      use.measures.set(measure, (use.measures.get(measure) ?? 0) + 1);
      uses.set(key, use);
    }
  }
  return uses;
}

/** `times` : combien de recettes ou de quantités sont touchées. Le plus fréquent se corrige d'abord. */
export interface Fault {
  times: number;
  text: string;
}
const byWeight = (faults: Fault[]) => faults.sort((a, b) => b.times - a.times || (a.text < b.text ? -1 : 1));

/** Au-delà, ce n'est plus une cuisson : l'un des deux codes désigne un autre aliment. Le riz double, les champignons fondent de moitié. */
const SHRINK = 0.3;
const SWELL = 5;

/** Les lignes d'ingredients.csv, face à ce que la bibliothèque en demande. `uses` peut n'être qu'un lot. */
export function checkIngredients(uses: ReadonlyMap<string, Use>, tables: RecipeTables, foods: Foods): Fault[] {
  const faults: Fault[] = [];
  const rows = new Map(tables.ingredients.map((row) => [row.key, row]));
  const listed = new Set(tables.fodmap.map(({ name }) => name));
  for (const { key, recipes, measures } of uses.values()) {
    const row = rows.get(key);
    const say = (text: string, times = recipes) => faults.push({ times, text: `${key} : ${text}` });
    if (!row) {
      say('absent de ingredients.csv');
      continue;
    }
    for (const [measure, times] of measures) {
      const missing = missingFor(measure, row);
      if (missing) say(`« ${measure} » ne se lit pas, il manque ${missing}`, times);
    }
    const [raw, served] = (['raw', 'served'] as const).map((column) => {
      const [code, name] = [row[column], column === 'raw' ? 'cru' : 'servi'];
      const food = foods.get(code);
      if (!food) say(`${name} ${code} n’est pas dans Ciqual`);
      else if (food.kcal === null) say(`${name} ${code} « ${food.name} » n’a pas de calories`);
      return food?.kcal ?? null;
    });
    if (raw != null && served != null && raw !== served) {
      const ratio = served ? raw / served : Infinity;
      if (ratio < SHRINK || ratio > SWELL) say(`1 g cru ferait ${fmt(ratio, 1)} g ${plural(ratio, 'servi')} : est-ce le même aliment ?`);
    }
    if (row.season && !tables.seasons[row.season]) say(`saison « ${row.season} » absente de saisons.json`);
    if (row.fodmap && !listed.has(row.fodmap)) say(`fodmap « ${row.fodmap} » absent de fodmap.csv`);
  }
  return byWeight(faults);
}

/** Les lignes qui ne servent à rien : une faute de frappe dans la clé, le plus souvent. */
export const unknownIngredients = (uses: ReadonlyMap<string, Use>, { ingredients }: RecipeTables): Fault[] =>
  ingredients.filter(({ key }) => !uses.has(key)).map(({ key }) => ({ times: 1, text: `${key} : aucun ingrédient de TheMealDB ne porte ce nom` }));

const KCAL = [80, 1300] as const;
const DENSITY = [0.3, 6] as const;
/** Une cuillère de sauce, un verre d'infusion : ni minimum, ni densité. Seul le plafond de calories leur reste. */
const LIGHT: readonly Kind[] = ['sauce', 'boisson'];

/** Pourquoi une part n'est pas plausible ; null : elle l'est. */
export function outOfBounds({ kind, totals: { kcal }, grams }: Pick<Recipe, 'kind' | 'totals' | 'grams'>): string | null {
  if (kcal > KCAL[1]) return `une part de ${fmt(kcal)} kcal, au plus ${fmt(KCAL[1])}`;
  if (LIGHT.includes(kind)) return null;
  if (kcal < KCAL[0]) return `une part de ${fmt(kcal)} kcal, au moins ${fmt(KCAL[0])}`;
  const density = kcal / grams;
  if (density >= DENSITY[0] && density <= DENSITY[1]) return null;
  return `${fmt(density, 2)} kcal par gramme, de ${fmt(DENSITY[0], 1)} à ${fmt(DENSITY[1])}`;
}

/** Ce que l'anglais appelle ail, oignon, échalote ou poireau : dans les étapes, puis dans la liste d'ingrédients. */
const ALLIUMS: readonly (readonly [name: string, steps: RegExp, listed: RegExp])[] = [
  ['ail', /\bgarlic/i, /garlic/],
  ['oignon', /(?<!\b(?:spring|green) )\bonions?\b/i, /onion/],
  ['oignon nouveau', /\b(?:spring|green) onions?\b|\bscallions?\b/i, /(?:spring|green) onion|scallion/],
  ['échalote', /\bshallots?\b/i, /shallot|challot/],
  ['poireau', /\bleeks?\b/i, /leek/],
];

/** Ce que les étapes demandent et que la liste d'ingrédients oublie : rien ne le retirerait de la version low FODMAP, rien ne le dirait (R16, R17). */
const forgotten = ({ steps, ingredients }: Meal): string[] =>
  ALLIUMS.filter(([, said, listed]) => said.test(steps) && !ingredients.some(({ key }) => listed.test(key))).map(([name]) => name);

export interface RecipeCheck {
  /** Ce que l'appli affichera. */
  shown: Recipe[];
  /** Pas de ligne dans recettes.csv : c'est aussi la façon d'en écarter une. */
  absent: Meal[];
  /** Ingrédients qui bloquent une recette de la table. À corriger dans ingredients.csv. */
  waiting: Fault[];
  /** À corriger dans recettes.csv. */
  faults: Fault[];
}

export function checkRecipes(meals: readonly Meal[], tables: RecipeTables, foods: Foods): RecipeCheck {
  const check: RecipeCheck = { shown: [], absent: [], waiting: [], faults: [] };
  const blocked = new Map<string, number>();
  const titles = new Map(tables.recipes.map(({ id, title }) => [id, title]));
  for (const meal of meals) {
    const { recipe, refusals } = buildRecipe(meal, tables, foods);
    if (recipe) {
      check.shown.push(recipe);
      const odd = outOfBounds(recipe);
      if (odd) check.faults.push({ times: 1, text: `${meal.id} ${recipe.title} : ${odd}` });
      const missing = forgotten(meal);
      if (missing.length && (checkFodmap(recipe, tables.fodmap).ok || adapt(recipe, tables.fodmap, tables.swaps, foods)))
        check.faults.push({ times: 1, text: `${meal.id} ${recipe.title} : les étapes demandent ${missing.join(', ')}, que la liste d’ingrédients oublie` });
    } else if (refusals.some(({ reason }) => reason === 'unlisted')) check.absent.push(meal);
    else {
      const keys = new Set(refusals.flatMap((refusal) => ('key' in refusal ? refusal.key : [])));
      for (const key of keys) blocked.set(key, (blocked.get(key) ?? 0) + 1);
      if (!keys.size) check.faults.push({ times: 1, text: `${meal.id} ${titles.get(meal.id)} : la recette n’a aucun ingrédient` });
    }
  }
  const known = new Set(meals.map(({ id }) => id));
  for (const { id, title } of tables.recipes)
    if (!known.has(id)) check.faults.push({ times: 1, text: `${id} ${title} : aucune recette de TheMealDB ne porte ce numéro` });
  check.waiting = byWeight([...blocked].map(([key, times]) => ({
    times, text: `${key} : ${times} ${plural(times, 'recette')} ${times > 1 ? 'attendent' : 'attend'} cet ingrédient`,
  })));
  byWeight(check.faults);
  return check;
}
