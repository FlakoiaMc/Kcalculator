import { useMemo } from 'react';
import { create } from 'zustand';
import { activeFilters, NO_FILTERS, type FilterContext, type Filters, type SortKey } from '../../core/recipeSearch.ts';
import { remainingOn } from '../../db/budget.ts';
import { writeState } from '../../db/state.ts';
import { stockNow } from '../../db/stock.ts';
import { FODMAP_STRICT, libraryNow, useLibrary } from '../library.ts';
import { useLive, write } from '../live.ts';
import { closeSheet, goTab, push, useNav, type Screen } from '../nav.ts';

/**
 * Ce qu'on cherche dans Recettes : partagé par l'onglet, les résultats, la feuille Filtres et le frigo (R19, R20, F7). S'oublie en quittant
 * l'onglet, sauf « Low FODMAP strict », qui vit dans la base et vaut partout.
 */
interface Choice {
  query: string;
  /** Sans « Low FODMAP strict », que useFilters ajoute. Avec 'low_fodmap', c'est une envie de passage : elle s'oublie comme les autres. */
  filters: Filters;
  sort: SortKey;
  /** « Low FODMAP strict » tel qu'on vient de le régler : le compte suit le doigt, la base répond après. undefined : celui de la base. */
  strict: boolean | undefined;
  /** Rien de demandé encore : les résultats s'ouvrent avec le clavier. Eux seuls le lisent, une fois. */
  typing: boolean;
}

const FRESH: Choice = { query: '', filters: NO_FILTERS, sort: 'relevance', strict: undefined, typing: true };
export const useChoice = create<Choice>()(() => FRESH);
useNav.subscribe((now, before) => {
  if (before.tab === 'recipes' && now.tab !== 'recipes') useChoice.setState(FRESH);
});

export const setQuery = (query: string): void => useChoice.setState({ query });
export const setSort = (sort: SortKey): void => useChoice.setState({ sort });

const isLow = ({ categories }: Filters) => categories.includes('low_fodmap');
const withStrict = (filters: Filters, strict: boolean): Filters =>
  strict && !isLow(filters) ? { ...filters, categories: ['low_fodmap', ...filters.categories] } : filters;

/** Les filtres qui valent, « Low FODMAP strict » compris. */
export function useFilters(): Filters {
  const { strict: kept } = useLibrary();
  const { filters, strict = kept } = useChoice();
  return useMemo(() => withStrict(filters, strict), [filters, strict]);
}

const strictNow = () => useChoice.getState().strict ?? libraryNow().strict;
export const filtersNow = (): Filters => withStrict(useChoice.getState().filters, strictNow());

/** Change les filtres. « Low FODMAP strict », ajouté ou retiré comme un autre, se garde pour la suite. */
export function setFilters(next: Filters): void {
  const strict = isLow(next);
  const others = { ...next, categories: next.categories.filter((category) => category !== 'low_fodmap') };
  // C'est un autre filtre qui change : une envie « Low FODMAP » reste une envie.
  if (strict === isLow(filtersNow())) return useChoice.setState({ filters: isLow(useChoice.getState().filters) ? next : others });
  if (strict !== strictNow()) write((db) => writeState(db, FODMAP_STRICT, strict)).catch(() => useChoice.setState({ strict: undefined }));
  useChoice.setState({ filters: others, strict });
}

/** « Enlever les filtres ». « Low FODMAP strict » est une santé, pas une envie : il ne part que s'il reste seul. */
export function clearFilters(): void {
  const filters = filtersNow();
  const strict = isLow(filters) && activeFilters(filters).length > 1;
  setFilters(strict ? { ...NO_FILTERS, categories: ['low_fodmap'] } : NO_FILTERS);
}

/**
 * Ouvre les résultats, dans l'onglet Recettes, d'où qu'on vienne (R22) : « Recettes sous 920 kcal », « Tout voir », une envie, un aliment.
 * Sans rien : le champ de l'onglet, et le clavier s'ouvre.
 */
export function openResults(filters: Partial<Filters> = {}, query = ''): void {
  if (useNav.getState().tab !== 'recipes') goTab('recipes');
  const typing = !query && !Object.keys(filters).length;
  useChoice.setState({ query, filters: { ...NO_FILTERS, ...filters }, sort: 'relevance', typing });
  push({ name: 'results' });
}

/** L'écran que couvre la feuille Filtres ; undefined : l'onglet. */
export const screenUnder = (): Screen['name'] | undefined =>
  useNav.getState().layers.findLast((layer) => layer.kind === 'screen')?.screen.name;

/** « Voir 12 recettes » : revient aux résultats, ou à « Avec mon frigo » (F7). De l'onglet, qui ne montre aucun texte, les ouvre sans texte. */
export function seeResults(): void {
  const under = screenUnder();
  closeSheet();
  if (under === 'results' || under === 'feasible') return;
  useChoice.setState({ query: '', typing: false });
  push({ name: 'results' });
}

/** Ce que lisent les filtres : ce qui reste aujourd'hui, le frigo et les placards. undefined : pas encore lu. */
export function useFilterContext(): FilterContext | undefined {
  const today = useNav((state) => state.today);
  return useLive(async (db) => ({ remaining: await remainingOn(db, today), stock: await stockNow(db) }), [today]);
}
