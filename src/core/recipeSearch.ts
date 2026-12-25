/** Choisir une recette : la chercher (R19), la filtrer (R20), la trier et la dire en deux catégories (R21). */
import { CATEGORIES, type Category, type Dish, type DishLine, type Kind } from './dish.ts';
import { round } from './numbers.ts';
import { fold, prepare, search, type Hit, type Prepared } from './search.ts';
import { isFeasible, type Stock } from './stock.ts';
import type { Searchable } from './types.ts';

/** Un plat proposé : ce que montre sa carte, ce que lisent la recherche et les filtres. Pour une part ; null : inconnu. */
export interface RecipeCard {
  /** 'mealdb:53006', 'recipe:12' */
  ref: string;
  title: string;
  kcal: number | null;
  protein: number | null;
  grams: number | null;
  minutes: number | null;
  /** null : une de mes recettes, sans genre. */
  kind: Kind | null;
  categories: readonly Category[];
  /** Les noms de ses aliments, et leur `base` au même rang ; null : la table ne le connaît pas, il manque toujours (R23). */
  ingredients: readonly string[];
  bases: readonly (string | null)[];
  /** Ce que change sa version low FODMAP, d'un à trois (R17). Vide : la recette telle quelle. */
  changes: readonly { from: string; to: string | null }[];
}

/** La carte d'un plat. Une seule ligne inconnue, et le total l'est aussi (règle 3). */
export function cardOf(ref: string, dish: Dish, categories: readonly Category[], changes: RecipeCard['changes'] = []): RecipeCard {
  const { title, minutes, kind, lines } = dish;
  const sum = (valueOf: (line: DishLine) => number | null) =>
    lines.map(valueOf).reduce((all, one) => (all === null || one === null ? null : all + one), 0);
  return {
    ...{ ref, title, minutes, kind, categories, changes },
    kcal: sum(({ amounts }) => amounts.kcal),
    protein: sum(({ amounts }) => amounts.protein),
    grams: sum(({ grams }) => grams),
    ingredients: lines.map(({ name }) => name),
    bases: lines.map(({ ingredient }) => ingredient?.base ?? null),
  };
}

export type CategoryNames = Readonly<Record<Category, string>>;

interface Entry extends Searchable {
  card: RecipeCard;
}

/** Les plats prêts à chercher, à trois profondeurs : le titre ; ses ingrédients en plus ; ses catégories en plus. */
export type RecipeIndex = readonly (readonly Prepared<Entry>[])[];

/** Chaque nom ne se découpe qu'une fois : recette par recette, les mêmes 900 ingrédients prendraient 90 ms. */
const known = new Map<string, Prepared>();
function split(name: string): Prepared {
  const parts = known.get(name) ?? prepare({ label: name, group: null, subgroup: null });
  known.set(name, parts);
  return parts;
}
/** Ce qu'une carte a donné, gardé avec elle : une recette de plus ne refait pas les 700 autres. */
const levels = new WeakMap<RecipeCard, readonly Prepared<Entry>[]>();

/** Une carte, prête à chercher : son titre ; avec ses ingrédients ; avec ses catégories. */
export function prepareCard(card: RecipeCard, names: CategoryNames): readonly Prepared<Entry>[] {
  const done = levels.get(card);
  if (done) return done;
  // Un plat se lit comme « Yaourt ou lait fermenté » : plusieurs noms, chacun avec son premier mot et sa couverture. L'ingrédient
  // « Pomme » répond ainsi mieux à « pomme » que « Pomme de terre ». Et « en poudre » ne met pas tout un plat à part.
  const join = (parts: readonly string[]): Prepared<Entry> => ({
    item: { card, label: card.title, group: null, subgroup: null },
    words: parts.flatMap((name) => split(name).words),
    heads: parts.flatMap((name) => split(name).heads),
    state: null,
    apart: false,
    rank: [card.ingredients.length, fold(card.title)],
  });
  // Des spaghettis sont aussi des pâtes : la base se cherche, si le nom ne la dit pas déjà.
  const bases = card.bases.filter((base, i): base is string => !!base && !fold(card.ingredients[i] ?? '').includes(fold(base)));
  const foods = [...card.ingredients, ...new Set(bases)];
  const row = [
    join([card.title]),
    join([card.title, ...foods]),
    join([card.title, ...foods, ...card.categories.map((category) => names[category])]),
  ];
  levels.set(card, row);
  return row;
}

/** À faire une fois au chargement, comme pour les aliments (A8). */
export function prepareCards(cards: readonly RecipeCard[], names: CategoryNames): RecipeIndex {
  const rows = cards.map((card) => prepareCard(card, names));
  return [0, 1, 2].map((level) => rows.map((row) => row[level]!));
}

/** Tous les mots ; tous, à une faute près ; sinon le plus de mots possible : la clé d'un résultat proche commence par ce qui manque. */
const gradeOf = ({ close, key }: Hit): number => (close ? 10 + (key[0] as number) : key[0] === 2 ? 1 : 0);

/**
 * Les plats qui répondent, par pertinence (R19) : par leur titre, puis par leurs ingrédients, puis par leurs catégories. Une faute ou
 * un mot absent ne se tolère que si rien ne répond mieux. Sous deux lettres, on ne cherche pas encore : tous, dans l'ordre reçu.
 */
export function searchRecipes(query: string, index: RecipeIndex): RecipeCard[] {
  if ((query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 2) return (index[0] ?? []).map(({ item }) => item.card);
  const hits = index.flatMap((level) => search(query, level, Infinity));
  const best = Math.min(...hits.map(gradeOf));
  return [...new Set(hits.filter((hit) => gradeOf(hit) === best).map(({ item }) => item.card))];
}

/** Les filtres de l'onglet (R20). Ils s'ajoutent : un plat les passe tous, ou ne se montre pas. */
export interface Filters {
  /** « Low FODMAP strict » et « De saison » en sont. */
  categories: readonly Category[];
  /** Au plus ; null : peu importe. */
  minutes: number | null;
  /** « Tient dans ce qu'il me reste ». */
  fits: boolean;
  /** « Faisable avec mon frigo » (F6). */
  feasible: boolean;
  /** Les genres du moment (R22) ; vide : tous. */
  kinds: readonly Kind[];
}

export const NO_FILTERS: Filters = { categories: [], minutes: null, fits: false, feasible: false, kinds: [] };

export interface FilterContext {
  /** Calories qui restent ce jour ; null : pas de cible, rien à quoi comparer. */
  remaining: number | null;
  stock: Stock;
}

export type FilterKey = Category | 'minutes' | 'fits' | 'feasible' | 'kinds';

/** Ceux qui sont allumés : une puce chacun, et leur nombre sur le bouton. */
export const activeFilters = ({ categories, minutes, fits, feasible, kinds }: Filters): FilterKey[] => [
  ...categories,
  ...(minutes === null ? [] : (['minutes'] as const)),
  ...(fits ? (['fits'] as const) : []),
  ...(feasible ? (['feasible'] as const) : []),
  ...(kinds.length ? (['kinds'] as const) : []),
];

export const withoutFilter = (filters: Filters, key: FilterKey): Filters =>
  key in NO_FILTERS
    ? { ...filters, [key]: NO_FILTERS[key as keyof Filters] }
    : { ...filters, categories: filters.categories.filter((category) => category !== key) };

/** Une valeur inconnue ne passe pas le filtre qui la lit. */
function passes(card: RecipeCard, key: FilterKey, { minutes, kinds }: Filters, { remaining, stock }: FilterContext): boolean {
  if (key === 'minutes') return card.minutes !== null && card.minutes <= (minutes ?? Infinity);
  // Tels qu'ils s'affichent : 920,4 tient dans « 920 kcal au plus ».
  if (key === 'fits') return remaining === null || (card.kcal !== null && round(card.kcal) <= round(remaining));
  if (key === 'feasible') return isFeasible(card.bases, stock);
  if (key === 'kinds') return card.kind !== null && kinds.includes(card.kind);
  return card.categories.includes(key) || (key === 'low_fodmap' && card.changes.length > 0);
}

/** Une version adaptée ne se montre qu'avec « Low FODMAP strict » (R17). */
export function applyFilters(cards: readonly RecipeCard[], filters: Filters, context: FilterContext): RecipeCard[] {
  const keys = activeFilters(filters);
  const strict = keys.includes('low_fodmap');
  return cards.filter((card) => (strict || !card.changes.length) && keys.every((key) => passes(card, key, filters, context)));
}

/**
 * À zéro résultat, le filtre dont le retrait en rend le plus, et combien : « Sans “15 min” : 8 recettes » (R20).
 * null : il y a des résultats, ou aucun filtre ne bloque à lui seul.
 */
export function blocking(
  cards: readonly RecipeCard[],
  filters: Filters,
  context: FilterContext,
): { filter: FilterKey; count: number } | null {
  if (applyFilters(cards, filters, context).length) return null;
  const strict = (key: FilterKey) => Number(key === 'low_fodmap');
  const [most] = activeFilters(filters)
    .map((filter) => ({ filter, count: applyFilters(cards, withoutFilter(filters, filter), context).length }))
    // À égalité, « Low FODMAP strict » reste : c'est une santé, pas une envie.
    .sort((a, b) => b.count - a.count || strict(a.filter) - strict(b.filter));
  return most?.count ? most : null;
}

export type SortKey = 'relevance' | 'kcal' | 'protein' | 'minutes';

/**
 * Les plus légères, les plus riches en protéines ou les plus rapides d'abord ; une valeur inconnue en dernier ; à égalité, l'ordre
 * reçu, celui de la recherche (R21). Les versions adaptées suivent toujours les recettes qui passent telles quelles (R17).
 */
export function sortCards(cards: readonly RecipeCard[], by: SortKey): RecipeCard[] {
  const rank = (card: RecipeCard) => {
    const value = by === 'relevance' ? 0 : card[by];
    return value === null ? Infinity : by === 'protein' ? -value : value;
  };
  const adapted = ({ changes }: RecipeCard) => Number(changes.length > 0);
  return cards.toSorted((a, b) => adapted(a) - adapted(b) || rank(a) - rank(b) || 0); // deux inconnues : NaN, donc 0
}

/** Deux catégories au plus, celle du filtre d'abord (R21). `adapted` : « Low FODMAP adaptée », jamais « Low FODMAP » (R17). */
export function shownCategories({ categories, changes }: RecipeCard, asked: readonly Category[]): (Category | 'adapted')[] {
  const first = asked.filter((category) => categories.includes(category));
  const others = CATEGORIES.filter((category) => categories.includes(category) && !asked.includes(category));
  return [...(changes.length ? (['adapted'] as const) : []), ...first, ...others].slice(0, 2);
}
