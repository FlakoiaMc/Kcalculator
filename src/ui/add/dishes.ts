/** Les plats dont l'appli connaît la composition, vus de la feuille d'ajout (A16 à A18) : mes recettes d'abord, puis la bibliothèque. */
import type { DishLine } from '../../core/dish.ts';
import { fmtGrams, fmtKcal } from '../../core/format.ts';
import { dishKey } from '../../core/phrase.ts';
import { search } from '../../core/search.ts';
import type { Totals } from '../../core/types.ts';
import type { KnownDish } from '../../db/phrase.ts';
import { noteIn, ownId } from '../dish/log.ts';
import { shownOf } from '../dish/shown.ts';
import type { Library, ShelfDish } from '../library.ts';
import { searchable } from './results.ts';

const MOST = 4;
const PICTURED = 4;

/** « Low FODMAP strict » vaut partout où l'appli propose une recette (R20) : admise, ou adaptée. Les miennes, je les ai choisies. */
const allowed = (dish: ShelfDish) => ownId(dish) !== null || dish.check?.ok || dish.adapted !== null;

/** Celles dont le titre porte tous ces mots, dans l'index déjà fait (R19). Une faute ne se tolère que si aucun ne les porte tels quels. */
export function dishesFor(query: string, { index: [titles = []], byRef, strict = false }: Pick<Library, 'index' | 'byRef'> & { strict?: boolean }): ShelfDish[] {
  if (!searchable(query)) return [];
  const hits = search(query, titles, Infinity).filter(({ close }) => !close);
  const exact = hits.filter(({ key: [tier] }) => tier !== 2);
  const found = [...new Set((exact.length ? exact : hits).map(({ item }) => item.card.ref))].flatMap((ref) => byRef.get(ref) ?? []).filter((dish) => !strict || allowed(dish));
  return found.toSorted((a, b) => Number(ownId(a) === null) - Number(ownId(b) === null)).slice(0, MOST);
}

/** Ce que son + ajoute : une part, telle que sa fiche s'ouvrirait, adaptée avec « Low FODMAP strict » (R17). */
export interface Part {
  adapted: boolean;
  totals: Totals;
  /** null : inconnu. */
  grams: number | null;
  /** Combien d'aliments, une fois notés. */
  count: number;
  /** Quatre à montrer en petit : les plus lourds, ce sont eux qu'on voit dans l'assiette. */
  pictured: readonly DishLine[];
}

export function partOf(dish: ShelfDish, strict: boolean): Part {
  const { adapted, totals, lines } = shownOf(dish, strict);
  const weights = lines.map(({ grams }) => grams);
  const own = ownId(dish) !== null;
  return {
    ...{ adapted, totals },
    grams: !adapted ? dish.grams : weights.includes(null) ? null : weights.reduce<number>((sum, grams) => sum + grams!, 0),
    // De la bibliothèque, le même aliment à deux endroits de la recette ne fait qu'une ligne (src/db/dishes.ts).
    count: own ? lines.length : new Set(lines.map(({ ingredient }) => ingredient?.served)).size,
    pictured: lines.toSorted((a, b) => (b.grams ?? 0) - (a.grams ?? 0)).slice(0, PICTURED),
  };
}

/** « 1 part, 300 g ». */
export const partText = ({ grams }: Pick<Part, 'grams'>): string => (grams === null ? '1 part' : `1 part, ${fmtGrams(grams)}`);

/** Une valeur inconnue se dit (règle 3) : « au moins 600 kcal », ou « ? kcal » quand rien n'est connu. */
export function partKcal({ totals: { kcal, kcal_unknown } }: Pick<Part, 'totals'>): string {
  if (!kcal_unknown) return fmtKcal(kcal);
  return kcal ? `au moins ${fmtKcal(kcal)}` : fmtKcal(null);
}

/** Par leur nom entier, pour une phrase (A16). Deux du même nom : la mienne, sinon la première. */
export function knownDishes({ dishes, strict }: Pick<Library, 'dishes' | 'strict'>): Map<string, KnownDish> {
  const known = new Map<string, KnownDish>();
  for (const dish of dishes) {
    const { ref, title } = dish;
    const key = dishKey(title);
    if (!key || known.has(key)) continue;
    const { adapted, grams } = partOf(dish, strict);
    known.set(key, { ref, title, grams, note: (tx, to) => noteIn(tx, dish, adapted, to) });
  }
  return known;
}
