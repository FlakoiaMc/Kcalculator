import { search, type Prepared } from '../../core/search.ts';
import type { FoodItem } from '../../core/types.ts';

const MOST = 20;
const MOST_USED = 3;

/** La recherche part à deux lettres (A9). */
export const searchable = (query: string) => (query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2;

/**
 * « Déjà utilisés », puis le reste. `recent` : tous les aliments notés, le dernier d'abord. On cherche sans limite :
 * un aliment déjà utilisé compte même s'il répond au-delà du vingtième (A10).
 */
export function sortFoods(
  query: string,
  foods: readonly Prepared<FoodItem>[],
  recent: readonly number[],
): { used: FoodItem[]; others: FoodItem[] } {
  const asked = searchable(query);
  const items = asked ? search(query, foods, Infinity).map((hit) => hit.item) : foods.map((food) => food.item);
  const byId = new Map(items.map((item) => [item.id, item]));
  const used = recent.flatMap((id) => byId.get(id) ?? []).slice(0, asked ? MOST_USED : MOST);
  const others = asked ? items.filter((item) => !used.includes(item)).slice(0, MOST - used.length) : [];
  return { used, others };
}
