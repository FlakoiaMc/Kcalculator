/**
 * De la réponse de TheMealDB à une part prête à afficher et à noter (R9, R10, R23). Tout est pur : l'appli donne les fiches de
 * sa base, « npm run recettes » celles de public/ciqual.sqlite.
 */
import { z } from 'zod';
import type { Dish, DishLine, Ingredient, Kind } from '../core/dish.ts';
import type { Family } from '../core/family.ts';
import { covers, nameKey } from '../core/match.ts';
import { lineAmounts, totals } from '../core/nutrition.ts';
import type { Totals, Values } from '../core/types.ts';
import { gramsOf, missingFor } from './measure.ts';
import type { RecipeRow, RecipeTables } from './tables.ts';

/** Une recette de la bibliothèque, en anglais, telle que le site la donne. */
export interface Meal {
  id: string;
  title: string;
  category: string | null;
  area: string | null;
  steps: string;
  photo: string | null;
  source: string | null;
  ingredients: readonly { key: string; measure: string }[];
}

/** Une fiche Ciqual, valeurs pour 100 g. */
export interface RecipeFood extends Values {
  name: string;
  family: Family | null;
}
/** Par code Ciqual. */
export type Foods = ReadonlyMap<string, RecipeFood>;

/** Une part, prête à l'emploi. */
export interface Recipe extends Dish {
  /** « mealdb:53006 » : tout ce que la base garde d'elle (D16). */
  ref: string;
  kind: Kind;
  portions: number;
  photo: string | null;
  source: string | null;
  totals: Totals;
  /** Poids servi d'une part. */
  grams: number;
}

/** Pourquoi une recette ne s'affiche pas (R9). */
export type Refusal =
  | { reason: 'unlisted' }
  | { reason: 'empty' }
  | { reason: 'ingredient'; key: string }
  /** `missing` : la colonne à remplir, « ml », « piece », ou la mesure, « bunch= ». */
  | { reason: 'measure'; key: string; measure: string; missing: string }
  /** La fiche manque, ou n'a pas les calories qu'il faut pour passer du cru au servi. */
  | { reason: 'values'; key: string; code: string };

const text = z.string().nullish().transform((value) => value?.trim() ?? '');
/** Une adresse qui n'est pas du web ne s'ouvre pas. */
const url = text.transform((value) => (/^https?:\/\//i.test(value) ? value : null));
const optional = text.transform((value) => value || null);
const Listed = z.object({
  idMeal: z.string().regex(/^\d+$/),
  strMeal: z.string().trim().min(1),
  strCategory: optional,
  strArea: optional,
  strInstructions: text,
  strMealThumb: url,
  strSource: url,
});
const Cells = z.record(z.string(), z.unknown());
const Answer = z.object({ meals: z.array(z.unknown()).nullable() });
const RANKS = Array.from({ length: 20 }, (_, i) => i + 1);

/** Une réponse de TheMealDB. Une recette illisible se saute sans perdre les autres ; autre chose qu'une réponse lève une erreur. */
export function readMeals(json: unknown): Meal[] {
  return (Answer.parse(json).meals ?? []).flatMap((one) => {
    const meal = Listed.safeParse(one).data;
    const cells = Cells.safeParse(one).data;
    if (!meal || !cells) return [];
    const cell = (name: string) => text.safeParse(cells[name]).data ?? '';
    return {
      id: meal.idMeal,
      title: meal.strMeal,
      category: meal.strCategory,
      area: meal.strArea,
      steps: meal.strInstructions,
      photo: meal.strMealThumb,
      source: meal.strSource,
      ingredients: RANKS.flatMap((i) => {
        const key = cell(`strIngredient${i}`).toLowerCase();
        return key ? { key, measure: cell(`strMeasure${i}`) } : [];
      }),
    };
  });
}

interface Index {
  recipes: ReadonlyMap<string, RecipeRow>;
  byKey: ReadonlyMap<string, Ingredient>;
  byCode: ReadonlyMap<string, readonly Ingredient[]>;
  /** La base réduite à ses mots, et la ligne la plus simple qui la porte. */
  byBase: ReadonlyMap<string, Ingredient>;
  /** Les mêmes, sans pluriel ni article, et sous leurs autres noms. */
  byWords: ReadonlyMap<string, Ingredient>;
}

/** De deux lignes de même base, celle qui en porte le nom, sinon la plus simple : « tomate », pas « tomates cerises » (R23). */
const plainer = (a: Ingredient, b: Ingredient, base: string): boolean => {
  const named = (one: Ingredient) => Number(nameKey(one.name) === base);
  return named(a) - named(b) > 0 || (named(a) === named(b) && a.key.length < b.key.length);
};

/** Une fois par jeu de tables : la bibliothèque entière se calcule en moins de 300 ms (D16). */
const indexes = new WeakMap<RecipeTables, Index>();

function indexOf(tables: RecipeTables): Index {
  let index = indexes.get(tables);
  if (!index) {
    const byCode = new Map<string, Ingredient[]>();
    const byBase = new Map<string, Ingredient>();
    for (const ingredient of tables.ingredients) {
      for (const code of new Set([ingredient.raw, ingredient.served])) byCode.set(code, [...(byCode.get(code) ?? []), ingredient]);
      const base = nameKey(ingredient.base);
      const known = byBase.get(base);
      if (!known || plainer(ingredient, known, base)) byBase.set(base, ingredient);
    }
    index = {
      recipes: new Map(tables.recipes.map((row) => [row.id, row])),
      byKey: new Map(tables.ingredients.map((ingredient) => [ingredient.key, ingredient])),
      byCode,
      byBase,
      byWords: new Map([
        ...Object.entries(SAME).flatMap(([other, base]) => (byBase.has(nameKey(base)) ? [[wordsOf(other), byBase.get(nameKey(base))!] as const] : [])),
        ...[...byBase].map(([base, ingredient]) => [wordsOf(base), ingredient] as const),
      ]),
    };
    indexes.set(tables, index);
  }
  return index;
}

/** Ce que pèse une fois servi un gramme cru, à calories égales ; null : il manque une des deux. */
function served(raw: RecipeFood, cooked: RecipeFood): number | null {
  if (raw.kcal === null || cooked.kcal === null) return null;
  // L'eau et le sel n'ont de calories ni avant ni après : leur poids ne change pas.
  if (raw === cooked || raw.kcal === cooked.kcal) return 1;
  return raw.kcal && cooked.kcal ? raw.kcal / cooked.kcal : null;
}

/** Une part de la recette, ou toutes les raisons de ne pas l'afficher. */
export function buildRecipe(
  meal: Meal, tables: RecipeTables, foods: Foods,
): { recipe: Recipe; refusals?: undefined } | { recipe: null; refusals: Refusal[] } {
  const { recipes, byKey } = indexOf(tables);
  const row = recipes.get(meal.id);
  if (!row) return { recipe: null, refusals: [{ reason: 'unlisted' }] };
  if (!meal.ingredients.length) return { recipe: null, refusals: [{ reason: 'empty' }] };

  const refusals: Refusal[] = [];
  /** Grammes crus pour toute la recette. Un ingrédient cité deux fois fait une ligne : c'est elle que R16 compare à son plafond. */
  const weights = new Map<Ingredient, number>();
  for (const { key, measure } of meal.ingredients) {
    const ingredient = byKey.get(key);
    const grams = ingredient ? gramsOf(measure, ingredient) : null;
    if (!ingredient) refusals.push({ reason: 'ingredient', key });
    else if (grams === null) refusals.push({ reason: 'measure', key, measure, missing: missingFor(measure, ingredient)! });
    else weights.set(ingredient, (weights.get(ingredient) ?? 0) + grams);
  }

  const portion = [...weights].flatMap(([ingredient, grams]) => {
    const raw = foods.get(ingredient.raw);
    const cooked = foods.get(ingredient.served);
    const ratio = raw && cooked && served(raw, cooked);
    if (!ratio) {
      refusals.push({ reason: 'values', key: ingredient.key, code: raw?.kcal ? ingredient.served : ingredient.raw });
      return [];
    }
    const quantity = (grams / row.portions) * ratio;
    // Les valeurs de la fiche servie : ce que le journal notera (R11). À calories égales, le total est celui des ingrédients crus.
    return { ingredient, raw: grams / row.portions, values: { ...cooked, basis: 'g', quantity, unit_label: 'g', unit_amount: 1 } as const };
  });
  if (refusals.length) return { recipe: null, refusals };

  const lines = portion.map(({ ingredient, raw, values }): DishLine => ({
    name: ingredient.name, ingredient, raw, grams: values.quantity, family: values.family, amounts: lineAmounts(values),
  }));
  return {
    recipe: {
      ref: `mealdb:${meal.id}`,
      title: row.title,
      portions: row.portions,
      minutes: row.minutes,
      kind: row.kind,
      photo: meal.photo,
      source: meal.source,
      lines,
      totals: totals(portion.map(({ values }) => values)),
      grams: portion.reduce((sum, { values }) => sum + values.quantity, 0),
    },
  };
}

/**
 * La ligne d'ingredients.csv d'un aliment venu d'ailleurs (R23) : du frigo, d'un lien ou de mes recettes. `code` : celui de Ciqual.
 * Quand plusieurs conviennent, celle dont la base nomme l'aliment, et la plus précise : « concentré de tomate », pas « tomate ».
 * Un aliment composé n'est aucun de ses ingrédients (R16) : une pizza au jambon n'est pas du jambon.
 */
export function ingredientOf(tables: RecipeTables, food: { code: string | null; name: string; family?: Family | null }): Ingredient | null {
  const { byCode, byBase } = indexOf(tables);
  const rows = (food.code && byCode.get(food.code)) || [];
  if (rows.length) {
    const label = { label: food.name, group: null, subgroup: null };
    const named = rows.filter((row) => covers(row.name, label));
    const based = named.length ? named : rows.filter(({ base }) => covers(base, label));
    return (based.length ? based : rows).toSorted((a, b) => a.key.length - b.key.length)[0]!;
  }
  if (food.family === 'dish' && !/^bouillon/i.test(food.name)) return null;
  const found = byBase.get(nameKey(food.name)) ?? called(tables, food.name, food.code !== null);
  // Une charcuterie n'est pas sa viande : le bouillon d'un blanc de poulet en tranches a souvent de l'oignon.
  return found && food.family === 'cold_cuts' && /^(?:agneau|bœuf|canard|dinde|poulet|porc|veau)$/.test(found.base) ? null : found;
}

/** Ce qui peut suivre un ingrédient sans en faire autre chose, tel que `wordsOf` l'écrit : sans accent, ni pluriel, ni article. */
const PLAIN = new RegExp(`^(?:(?:${`
  jaune rouge blanc blanche vert verte noir noire rose blond blonde brun brune rou rousse dou douce demi sale salee entier entiere ecreme fraiche frai
  epai epaisse liquide leger legere allege allegee nature bio cru crue cuit cuite surgele surgelee congele appertise appertisee egoutte egouttee rape rapee
  hache hachee emince emincee tranche tranchee moulu moulue mur petit petite gro grosse grand jeune nouveau nouvelle mini basmati complet complete long fin
  fine extra fermier fermiere grenaille corail seche sec fume fumee roti rotie grille grillee poele poelee bouilli bouillie vapeur alimentaire standard
  minimum germon`.trim().split(/\s+/).join('|')}
  |demi sel|1 2 sel|(?:a )?\\d+\\p{L}*(?! (?:sel|tranche)\\b)|mg|kg|g|cl|ml|matiere grasse|aliment moyen|au four|a vapeur|a eau|avec peau|en (?:boite|branche|conserve|tube|sachet|des|tranche|morceau)
  |non (?:sale|sucre)e?|san precision sur teneur en matiere grasse|san (?:sel|peau|os|arete|noyau|pepin|assaisonnement|precision)(?: ajoute)?) )*$`
  .replace(/\n\s*/g, ''), 'u');
/** Ce qui ne va qu'à certains : l'aubergine à la grecque et le poulet à l'ancienne sont des plats. */
const STYLES: readonly (readonly [bases: RegExp, words: RegExp])[] = [
  [/^(?:yaourt|feta|olive)$/, /\b(?:a )?(?:grec|grecque) /],
  [/^(?:moutarde|jambon)$/, /\ba ancienne /],
  [/^(?:yaourt|pain|confiture|mayonnaise|vinaigrette|houmous|bouillon|sauce tomate)$/, /\bmaison /],
  [/^(?:tomate|banane)$/, /\b(?:cerise|grappe|roma|mure) /],
  [/^huile$/, /\b(?:colza|tournesol|arachide) /],
  [/^vinaigre$/, /\bbalsamique /],
  [/^pâtes$/, /\baux oeuf /],
  [/^graine de lin$/, /\bdore /],
  [/^boisson à l'amande$/, /\bsan sucre (?:ajoute )?/],
];
/** Des plats qui commencent comme un ingrédient. */
const DISHES = /^(?:salade (?!(?:verte|crue|fraiche|bio)\b)|beurre (?:blanc|rouge)\b|riz jaune\b)/;
/** Chez Ciqual, après la virgule : l'aliment n'est plus seul. */
const MADE = /\b(?:sauce|cuisinee?|farcie?|fourree?|panee?|beignet|marinee?|vin|(?:grillee|salee) (?:aromatisee|gout))\b/;
/** Un morceau : « pavé de saumon », « pousses d'épinards ». */
const CUT = /^(?:blanc|botte|branche|chair|coeur|cote|cotelette|cuisse|darne|dos|emince|escalope|feuille|filet mignon|filet|gousse|jarret|morceau|noi|pave|pilon|pousse|pulpe|reste|roti|tranche) (?:de|d) /;
/** Le même ingrédient sous un autre mot. */
const SAME: Readonly<Record<string, string>> = {
  ...{ salade: 'laitue', 'jeune pousse': 'laitue', mâche: 'laitue', mesclun: 'laitue', batavia: 'laitue', romaine: 'laitue', sucrine: 'laitue' },
  ...{ steak: 'bœuf', bifteck: 'bœuf', 'viande hachée': 'bœuf', entrecôte: 'bœuf', rumsteck: 'bœuf', bavette: 'bœuf', 'faux-filet': 'bœuf' },
  ...{ 'filet mignon': 'porc', chipolata: 'saucisse', merguez: 'saucisse', 'chair à saucisse': 'saucisse', 'pain de mie': 'pain', baguette: 'pain' },
  ...{ gambas: 'crevette', calmar: 'calamar', baudroie: 'lotte', 'boisson amande': "boisson à l'amande", 'lin brun graine': 'graine de lin' },
  ...{ céleri: 'céleri branche', butternut: 'courge butternut', potimarron: 'potiron', citrouille: 'potiron', 'abricot dénoyauté sec': 'abricot sec' },
  ...{ 'graine germée de haricot mungo': 'pousse de soja', 'double concentré de tomate': 'concentré de tomate', 'sauce tomate aux oignons': 'sauce tomate' },
  ...{ 'épinard haché ou purée ou en branches': 'épinard', 'crème ou spécialité à base de crème': 'crème', 'vanille, extrait alcoolique': 'vanille' },
};
/** Sans accent, ni pluriel. Un pâté n'est pas des pâtes : sans son accent, on les confondrait. */
const singular = (text: string) => nameKey(text.replace(/pâté/gi, 'terrine')).replace(/(?<=\p{L}{3})[sx](?= |$)/gu, '');
const bare = (words: string) => words.replace(/(?<= |^)(?:d|de|des|du|l|la|le|les) /g, '');
const wordsOf = (text: string) => bare(singular(text));

/** L'ingrédient que dit un nom, s'il commence par lui et que la suite n'en fait rien d'autre. Un mot inconnu arrête tout : mieux vaut rien. */
function called(tables: RecipeTables, name: string, ciqual: boolean): Ingredient | null {
  if (DISHES.test(wordsOf(name))) return null;
  // Ciqual écrit « Aliment ou son autre nom (précision), précisions » ; ailleurs, chaque mot compte.
  const [head = '', ...tail] = (ciqual ? name.replace(/\(([^)]*)\)?/g, ', $1,') : name).split(',').map(singular).filter(Boolean);
  if (ciqual && MADE.test(tail.join(' '))) return null;

  const { byWords } = indexOf(tables);
  /** Le plus long début connu ; le reste de `said` ne doit rien y changer. `free` : la suite, déjà jugée, où finit parfois l'ingrédient. */
  const find = (said: string, free = ''): Ingredient | null => {
    const [judged, words] = [bare(said).split(' ').length, bare(`${said} ${free}`).trim().split(' ')];
    for (let count = words.length; count; count--) {
      const found = byWords.get(words.slice(0, count).join(' '));
      if (!found) continue;
      const rest = words.slice(count, judged).map((word) => `${word} `).join('');
      return PLAIN.test(STYLES.reduce((left, [bases, style]) => (bases.test(found.base) ? left.replace(style, '') : left), rest)) ? found : null;
    }
    return null;
  };
  // « Tomate, concentré » est du concentré de tomate.
  const turned = tail.length ? find([tail[0], head, ...(ciqual ? [] : tail.slice(1))].join(' ')) : null;
  if (turned) return turned;
  const names = ciqual ? head.split(' ou ').filter((one) => one.split(' ')[0] === head.split(' ')[0]) : [[head, ...tail].join(' ')];
  for (const one of [...names, ...names.map((one) => one.replace(CUT, ''))]) {
    const found = find(one, ciqual ? tail.join(' ') : '');
    if (found) return found;
  }
  return null;
}
