import { search, type Prepared } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';
import type { RecipeItem } from '../../db/recipes.ts';

const MOST = 20;
const MOST_USED = 3;

/** Un résultat : une recette se cherche et s'ajoute comme un aliment (R4). */
export type Item = FoodItem | RecipeItem;
export const isRecipe = (item: Item): item is RecipeItem => 'yield_portions' in item;
/** Un aliment et une recette peuvent porter le même numéro. */
export const keyOf = (item: Item) => `${isRecipe(item) ? 'recipe' : 'food'} ${item.id}`;

/** La recherche part à deux lettres (A9). */
export const searchable = (query: string) => (query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2;

/**
 * « Déjà utilisés », favoris en tête (R6), puis le reste. `recent` : tout ce qui a été noté, le dernier d'abord. On
 * cherche sans limite : un aliment déjà utilisé compte même s'il répond au-delà du vingtième (A10).
 */
export function sortItems(
  query: string,
  index: readonly Prepared<Item>[],
  recent: readonly string[],
): { used: Item[]; others: Item[] } {
  const asked = searchable(query);
  const items = asked ? search(query, index, Infinity).map((hit) => hit.item) : index.map(({ item }) => item);
  const byKey = new Map(items.map((item) => [keyOf(item), item]));
  const noted = recent.flatMap((key) => byKey.get(key) ?? []);
  const seen = new Set(noted);
  const starred = items.filter((item) => item.is_favorite && !seen.has(item));
  // Jamais notés, les favoris suivent l'ordre des réponses ; sans recherche, celui des noms.
  if (!asked) starred.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const used = [
    ...noted.filter((item) => item.is_favorite),
    ...starred,
    ...noted.filter((item) => !item.is_favorite),
  ].slice(0, asked ? MOST_USED : MOST);
  const others = asked ? items.filter((item) => !used.includes(item)).slice(0, MOST - used.length) : [];
  return { used, others };
}

/** Les listes du champ vide. « Récents » est `sortItems` sans recherche. */
export type Tab = 'recent' | 'favorites' | 'recipes' | 'own';

const BELONGS: Record<Exclude<Tab, 'recent'>, (item: Item) => boolean> = {
  favorites: (item) => !!item.is_favorite,
  recipes: isRecipe,
  own: (item) => !isRecipe(item) && item.source === 'personal',
};

/** Les favoris, les recettes ou les fiches de l'utilisateur, en entier : le dernier noté d'abord, puis par nom. */
export function listOf(tab: Exclude<Tab, 'recent'>, index: readonly Prepared<Item>[], recent: readonly string[]): Item[] {
  const rank = new Map(recent.map((key, i) => [key, i]));
  const at = (item: Item) => rank.get(keyOf(item)) ?? recent.length;
  return index
    .map(({ item }) => item)
    .filter(BELONGS[tab])
    .sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name, 'fr'));
}

const STATED = { cru: /(^| )crue?s?$/, cuit: /(^| )cuite?s?$/ };

/**
 * Le nom montré : « Riz blanc », puis « sans sel ajouté ». Ce que l'étiquette dit déjà n'est pas répété (A11), ni les mots de
 * Ciqual qui ne disent rien de l'aliment. VoiceOver, lui, lit le nom entier. La virgule d'un nombre, sans espace, ne coupe pas.
 */
export function shortName(name: string, state?: 'cru' | 'cuit' | null): [name: string, rest: string] {
  const plain = name.replace(/ \(aliment moyen\)$/, '').replace(/,? sans précision(?=,|$| \()/, '');
  const [first = '', ...others] = plain.split(', ');
  if (!state) return [first, others.join(', ')];
  const strip = (part: string) => part.replace(STATED[state], '');
  return [strip(first) || first, others.map(strip).filter(Boolean).join(', ')];
}
