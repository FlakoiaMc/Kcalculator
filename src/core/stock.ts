/**
 * Le frigo et les placards (partie 12, étape 16) : la fiche d'un aliment vu, ce qui manque à une recette, celles qui se font.
 * Ce qu'on a se dit par `base` : « cuisse de poulet » et « blanc de poulet » sont « poulet ».
 */
import type { AiLine } from './ai.ts';
import type { Dish, DishLine } from './dish.ts';
import { candidates, sure } from './match.ts';
import type { Prepared } from './search.ts';
import type { FoodItem } from './types.ts';

/** Les `base` de la table `stock`, par endroit (F4, F5). */
export interface Stock {
  fridge: ReadonlySet<string>;
  cupboard: ReadonlySet<string>;
}

type Place = 'fridge' | 'cupboard' | 'missing';

/** Toujours dans les placards, sans les y avoir mis (F5). */
export const ALWAYS: ReadonlySet<string> = new Set(['sel', 'poivre', 'eau']);
/** Au-delà, une recette n'est plus faisable (F6). */
const MOST_MISSING = 2;

/** D'où vient chaque aliment, une base ne comptant qu'une fois. Sans base, la table ne le connaît pas : il manque (R23). */
function placesOf<T>(foods: readonly T[], baseOf: (food: T) => string | null, { fridge, cupboard }: Stock): Record<Place, T[]> {
  const places: Record<Place, T[]> = { fridge: [], cupboard: [], missing: [] };
  const placeOf = (base: string): Place => {
    if (fridge.has(base)) return 'fridge';
    return cupboard.has(base) || ALWAYS.has(base) ? 'cupboard' : 'missing';
  };
  const seen = new Set<string>();
  for (const food of foods) {
    const base = baseOf(food);
    if (base === null) places.missing.push(food);
    else if (!seen.has(base)) places[placeOf(base)].push(food);
    if (base !== null) seen.add(base);
  }
  return places;
}

const linesOf = ({ lines }: Pick<Dish, 'lines'>, have: Stock) => placesOf(lines, ({ ingredient }) => ingredient?.base ?? null, have);

/** Les noms de ce qu'il faut acheter (F5, F6). */
export const missing = (dish: Pick<Dish, 'lines'>, have: Stock): string[] => linesOf(dish, have).missing.map(({ name }) => name);

/** Une recette faisable, et d'où viennent ses aliments. `missing` vide : « Tout est là » ; sinon une ou deux choses, à nommer. */
export interface Feasible<T> extends Record<Place, DishLine[]> {
  item: T;
}

/**
 * Rien à acheter d'abord, puis une chose, puis deux ; à égalité, le plus d'aliments du frigo, sinon l'ordre reçu (F6).
 * Une version low FODMAP est un plat comme un autre : son remplaçant peut manquer (F7).
 */
export function feasible<T extends Pick<Dish, 'lines'>>(items: readonly T[], have: Stock): Feasible<T>[] {
  return items
    .map((item) => ({ item, ...linesOf(item, have) }))
    .filter(({ missing }) => missing.length <= MOST_MISSING)
    .sort((a, b) => a.missing.length - b.missing.length || b.fridge.length - a.fridge.length);
}

/** La même règle, sur les bases d'une carte : le filtre « Faisable avec mon frigo » (R20). */
export const isFeasible = (bases: readonly (string | null)[], have: Stock): boolean =>
  placesOf(bases, (base) => base, have).missing.length <= MOST_MISSING;

/** Ce que Claude dit d'un aliment du frigo : son nom, jamais un poids ni des calories (F2). */
export type SeenFood = Pick<AiLine, 'nom' | 'termes' | 'alternatives' | 'marque'>;

/** Sa fiche, qui donne ses calories pour 100 g ; null : pas de correspondance sûre, « ? » (F2, I6). `used` : aliments déjà notés. */
export function foodOf(seen: SeenFood, foods: readonly Prepared<FoodItem>[], used: ReadonlySet<number>): FoodItem | null {
  const line: AiLine = { ...seen, ligne: 0, etat: 'inconnu', quantite: 0, unite: 'g', grammes: 0, origine: 'vue' };
  return sure(line, candidates(line, foods, used));
}
