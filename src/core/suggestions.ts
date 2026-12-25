/** Ce que propose l'onglet Recettes (R7, R22) : ce qui va au moment d'abord, dans un ordre qui change chaque jour. */
import { daysBetween } from './day.ts';
import type { Category, Dish, Kind } from './dish.ts';
import { applyFilters, NO_FILTERS, sortCards, type Filters, type RecipeCard } from './recipeSearch.ts';
import type { Section } from './types.ts';

/** Ils se cherchent, mais ne se proposent pas (R22). */
export const NOT_OFFERED: readonly (Kind | null)[] = ['pain', 'sauce', 'boisson'];

/** « Selon ton envie » : huit tuiles, dans l'ordre de la maquette (R7). */
export const MOODS: readonly Category[] = [
  'protein', 'mediterranean', 'low_fodmap', 'light', 'quick', 'vegetarian', 'fish', 'dessert',
];

/** Un jour quelconque, d'où se comptent les autres. Celui des maquettes, le 25 décembre 2026, tombe ainsi sur « Protéiné ». */
const START = '2021-01-01';

/** L'envie qui a sa rangée ce jour-là : les huit, chacune son tour. */
export const moodOf = (day: string): Category => MOODS.at(daysBetween(START, day) % MOODS.length)!;

export const kindsFor = (section: Section): readonly Kind[] =>
  section === 'breakfast' ? ['petit-déjeuner'] : ['plat', 'soupe', 'salade', 'entrée'];

export interface Moment {
  day: string;
  section: Section;
  /** Calories qui restent ce jour ; null : pas de cible. */
  remaining: number | null;
}

/** Les filtres de « Recettes sous 920 kcal » ; sans cible ou sans reste, le genre seul, « Recettes » (R22, J34). */
export const filtersFor = ({ section, remaining }: Moment): Filters => ({
  ...NO_FILTERS,
  fits: remaining !== null && remaining > 0,
  kinds: kindsFor(section),
});

/** De 0 à 1, toujours le même pour une recette. Deux numéros qui se suivent n'y sont pas voisins. */
function placeOf(ref: string): number {
  let hash = 0;
  for (const char of ref) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x9e3779b1);
    hash ^= hash >>> 15;
  }
  return (hash >>> 0) / 2 ** 32;
}

/**
 * Chaque recette a sa place sur une roue, qui tourne de √2 par jour : les premières changent toutes, et chacune finit par y passer.
 * Sa place ne dépend que d'elle et du jour : ni le reste qui baisse ni une recette de plus ne dérangent l'ordre de la journée.
 */
export function ofTheDay<T extends { ref: string }>(dishes: readonly T[], day: string): T[] {
  const turn = daysBetween(START, day) * Math.SQRT2;
  const at = new Map(dishes.map((dish) => [dish, (placeOf(dish.ref) + turn) % 1]));
  return dishes.toSorted((a, b) => at.get(a)! - at.get(b)!);
}

/** Une rangée : les plats qui ont ces catégories, ceux du moment d'abord, puis les autres, pour qu'elle ne soit pas vide le matin. */
export function suggest(cards: readonly RecipeCard[], moment: Moment, asked: readonly Category[] = []): RecipeCard[] {
  const context = { remaining: moment.remaining, stock: { fridge: new Set<string>(), cupboard: new Set<string>() } };
  const offered = ofTheDay(applyFilters(cards, { ...NO_FILTERS, categories: asked }, context).filter(({ kind }) => !NOT_OFFERED.includes(kind)), moment.day);
  const today = sortCards(offered, 'relevance'); // les versions adaptées après les autres (R17)
  return [...new Set([...applyFilters(today, { ...filtersFor(moment), categories: asked }, context), ...today])];
}

/** Ce que demande une rangée : son envie et, allumé, « Low FODMAP strict », qui vaut partout (R20). */
export const askedFor = (category: Category, strict: boolean): Category[] => [...new Set<Category>(strict ? ['low_fodmap', category] : [category])];

/** L'assiette de chaque envie (R7) : la première de sa rangée, sauf si une autre tuile la montre déjà. Sans recette, une tuile n'en a pas. */
export function moodPlates(cards: readonly RecipeCard[], moment: Moment, strict: boolean): { mood: Category; card: RecipeCard | undefined }[] {
  const shown = new Set<string>();
  return MOODS.map((mood) => {
    const found = suggest(cards, moment, askedFor(mood, strict));
    const card = found.find(({ ref }) => !shown.has(ref)) ?? found[0];
    if (card) shown.add(card.ref);
    return { mood, card };
  });
}

/** Les fruits et légumes du mois (R7), d'abord ceux qu'une recette proposée emploie : les toucher mène quelque part. */
export function usedFirst(names: readonly string[], dishes: readonly Pick<Dish, 'lines'>[]): string[] {
  const used = new Set(dishes.flatMap(({ lines }) => lines.map(({ ingredient }) => ingredient?.season)));
  return [...names.filter((name) => used.has(name)), ...names.filter((name) => !used.has(name))];
}
