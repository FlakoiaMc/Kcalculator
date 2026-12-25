/** Ce qu'on dit d'une recette, calculé depuis ses lignes (R15 à R18) : ses catégories, son contrôle low FODMAP, sa version adaptée. */
import { categoriesOf, CATEGORY_LABELS } from '../core/categories.ts';
import type { Category, Dish } from '../core/dish.ts';
import { adapt, checkFodmap, type FodmapCheck, type FodmapChoices, type FodmapVersion, type SwapFood } from '../core/fodmap.ts';
import { cardOf, prepareCard, prepareCards, type RecipeCard, type RecipeIndex } from '../core/recipeSearch.ts';
import type { RecipeTables } from './tables.ts';

export interface Classified {
  categories: readonly Category[];
  card: RecipeCard;
  /** Ingrédient par ingrédient (R16). null : la table n'est pas là. */
  check: FodmapCheck | null;
  /** Sa version low FODMAP (R17). null : elle passe telle quelle, ou trois changements n'y suffisent pas. */
  adapted: { version: FodmapVersion; categories: readonly Category[]; card: RecipeCard } | null;
}

export interface ClassifyContext {
  tables: RecipeTables;
  foods: ReadonlyMap<string, SwapFood>;
  /** De 1 à 12. */
  month: number;
  /** Ce que l'utilisateur écarte ou réadmet (R16). */
  choices: FodmapChoices;
}

export function classify(ref: string, dish: Dish, { tables, foods, month, choices }: ClassifyContext): Classified {
  const { seasons, fodmap, swaps } = tables;
  const check = checkFodmap(dish, fodmap, choices);
  const categories = categoriesOf(dish, { month, seasons, lowFodmap: check.ok });
  const version = check.ok ? null : adapt(dish, fodmap, swaps, foods, choices);
  // Une version adaptée ne porte jamais « Low FODMAP » : sa carte dit ce qui change (R17).
  const its = version && categoriesOf(version.dish, { month, seasons, lowFodmap: false });
  return {
    ...{ categories, check, card: cardOf(ref, dish, categories) },
    adapted: version && { version, categories: its!, card: cardOf(ref, version.dish, its!, version.changes) },
  };
}

/** La même, ses cartes prêtes à chercher : indexOf n'a plus qu'à les ranger. */
export function classifyReady(...asked: Parameters<typeof classify>): Classified {
  const done = classify(...asked);
  for (const card of [done.card, done.adapted?.card]) if (card) prepareCard(card, CATEGORY_LABELS);
  return done;
}

/** Toutes les cartes à chercher et à filtrer, versions adaptées comprises : « Low FODMAP strict » est seul à les montrer (R17, R19). */
export function indexOf(dishes: readonly Classified[]): { cards: RecipeCard[]; index: RecipeIndex } {
  const cards = dishes.flatMap(({ card, adapted }) => (adapted ? [card, adapted.card] : [card]));
  return { cards, index: prepareCards(cards, CATEGORY_LABELS) };
}
