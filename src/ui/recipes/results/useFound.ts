import { useDeferredValue, useMemo } from 'react';
import { applyFilters, searchRecipes, sortCards, type FilterContext, type Filters, type RecipeCard } from '../../../core/recipeSearch.ts';
import { isFeasible } from '../../../core/stock.ts';
import { useLibrary } from '../../library.ts';
import type { Screen } from '../../nav.ts';
import { useChoice, useFilterContext, useFilters } from '../choice.ts';

export interface Found {
  /** Le texte auquel répondent `cards` : la lettre tapée s'affiche d'abord, les résultats la rattrapent (R19). */
  asked: string;
  filters: Filters;
  /** Ce qui reste aujourd'hui et le frigo ; undefined : pas encore lu. */
  context: FilterContext | undefined;
  /** Avant les filtres : de quoi dire lequel bloque (R20). */
  hits: readonly RecipeCard[];
  /** Après, et triées ; les versions low FODMAP en dernier (R17). undefined : pas encore de quoi répondre. */
  cards: readonly RecipeCard[] | undefined;
}

/**
 * Ce que la recherche et les filtres laissent : la liste des résultats, et le compte de la feuille Filtres. `on` : l'écran qu'ils servent.
 * Le texte ne vaut que là où il se voit, dans les résultats ; sur « Avec mon frigo », rien d'autre que le faisable (F7).
 */
export function useFound(on: Screen['name'] | undefined): Found {
  const fridge = on === 'feasible';
  const { cards: all, index, state } = useLibrary(true);
  const { query, sort } = useChoice();
  const asked = useDeferredValue(on === 'results' ? query : '');
  const filters = useFilters();
  const context = useFilterContext();
  const hits = useMemo(() => searchRecipes(asked, index), [asked, index]);
  const found = useMemo(() => {
    if (!context) return { hits, cards: undefined };
    const possible = fridge ? hits.filter(({ bases }) => isFeasible(bases, context.stock)) : hits;
    return { hits: possible, cards: sortCards(applyFilters(possible, filters, context), sort) };
  }, [hits, filters, context, sort, fridge]);
  return { asked, filters, context, hits: found.hits, cards: all.length || state === 'ready' ? found.cards : undefined };
}
