import { search, type Prepared } from '../../core/search.ts';
import type { FoodCard } from '../../db/foods.ts';
import type { Noted } from '../../db/recent.ts';

const MOST = 20;
const MOST_USED = 3;
/** Entrées et plats composés, chez Ciqual (A4). */
const COMPOSED = '01';

/** La recherche part à deux lettres (A9). */
export const searchable = (query: string) => (query.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2;

export interface Sorted {
  used: FoodCard[];
  others: FoodCard[];
  /** « Aliment par aliment » passe devant (A18) : la meilleure fiche est un plat composé, ou aucune ne répond à tous les mots. */
  dishesFirst: boolean;
}

/**
 * Les aliments qui répondent : trois déjà utilisés au plus, favoris en tête (R6), puis le reste, vingt en tout. `recent` : ceux qui ont été notés,
 * le dernier d'abord. On cherche sans limite : un aliment déjà utilisé compte même s'il répond au-delà du vingtième (A10).
 */
export function sortItems(query: string, index: readonly Prepared<FoodCard>[], recent: readonly number[]): Sorted {
  if (!searchable(query)) return { used: [], others: [], dishesFirst: false };
  const hits = search(query, index, Infinity);
  const items = hits.map((hit) => hit.item);
  const byId = new Map(items.map((item) => [item.id, item]));
  const noted = recent.flatMap((id) => byId.get(id) ?? []);
  const seen = new Set(noted);
  const used = [
    ...noted.filter((item) => item.is_favorite),
    ...items.filter((item) => item.is_favorite && !seen.has(item)), // jamais notés, ils suivent l'ordre des réponses
    ...noted.filter((item) => !item.is_favorite),
  ].slice(0, MOST_USED);
  const others = items.filter((item) => !used.includes(item)).slice(0, MOST - used.length);
  const [best] = hits;
  return { used, others, dishesFirst: !best || best.close || best.item.group === COMPOSED };
}

/** Les listes du champ vide (A14). */
export type Tab = 'recent' | 'favorites' | 'recipes' | 'own';

/** Une rangée de « Récents » : un aliment, un repas qui compte pour un plat, ou une de mes recettes par son numéro. */
export type Recent = { kind: 'food'; food: FoodCard } | { kind: 'entry'; id: number; ref: string | null } | { kind: 'recipe'; ref: string };

/** Une de mes recettes, pour la ranger parmi les récents. */
interface Named {
  ref: string;
  title: string;
}

/**
 * « Récents » (A10) : les favoris d'abord (R6), notés puis jamais notés, par nom ; ensuite tout ce qui a été noté, le dernier d'abord. Vingt en
 * tout. `mine` : mes recettes, dans l'ordre, et leurs étoiles ; null, quand on ne choisit que des aliments : ni recettes, ni plats.
 */
export function recentsOf(noted: readonly Noted[], index: readonly Prepared<FoodCard>[], stars: ReadonlySet<string>, mine: readonly Named[] | null): Recent[] {
  const foods = new Map(index.map(({ item }) => [item.id, item]));
  const known = new Set(mine?.map(({ ref }) => ref));
  const rows = noted.flatMap(({ kind, id, ref, starred }): (Recent & { starred: boolean })[] => {
    if (kind === 'food') {
      const food = foods.get(id);
      return food ? [{ kind, food, starred: !!food.is_favorite }] : []; // fiche supprimée
    }
    if (!mine) return [];
    if (kind === 'entry') return [{ kind, id, ref, starred: !!starred }];
    return known.has(ref!) ? [{ kind, ref: ref!, starred: !!starred }] : [];
  });
  const seen = new Set(noted.map(({ kind, id, ref }) => (kind === 'food' ? id : ref)));
  const fresh = [
    ...index.filter(({ item }) => item.is_favorite && !seen.has(item.id)).map(({ item }) => ({ name: item.name, row: { kind: 'food', food: item } as Recent })),
    ...(mine ?? []).filter(({ ref }) => stars.has(ref) && !seen.has(ref)).map(({ ref, title }) => ({ name: title, row: { kind: 'recipe', ref } as Recent })),
  ].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const plain = ({ starred, ...row }: Recent & { starred: boolean }): Recent => row;
  return [...rows.filter(({ starred }) => starred).map(plain), ...fresh.map(({ row }) => row), ...rows.filter(({ starred }) => !starred).map(plain)].slice(0, MOST);
}

/** Les aliments favoris, ou les fiches de l'utilisateur, en entier : le dernier noté d'abord, puis par nom. */
export function listOf(tab: 'favorites' | 'own', index: readonly Prepared<FoodCard>[], recent: readonly number[]): FoodCard[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  const at = ({ id }: FoodCard) => rank.get(id) ?? recent.length;
  return index
    .map(({ item }) => item)
    .filter((item) => (tab === 'own' ? item.source === 'personal' : item.is_favorite))
    .sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name, 'fr'));
}

/** Un nom coupé à ses virgules, sauf dans une parenthèse : « Pain blanc (par ex. : baguette, boule…) ». */
export const segments = (name: string): string[] => name.split(/, (?![^(]*\))/);

const STATED = { cru: /(^| )crue?s?$/, cuit: /(^| )cuite?s?$/ };

/**
 * Le nom montré : « Riz blanc », puis « sans sel ajouté ». Ce que l'étiquette dit déjà n'est pas répété (A11), ni les mots de
 * Ciqual qui ne disent rien de l'aliment. VoiceOver, lui, lit le nom entier. La virgule d'un nombre ou d'une parenthèse ne coupe pas.
 */
export function shortName(name: string, state?: 'cru' | 'cuit' | null): [name: string, rest: string] {
  const plain = name.replace(/ \(aliment moyen\)$/, '').replace(/,? sans précision(?=,|$| \()/, '');
  const [first = '', ...others] = segments(plain);
  if (!state) return [first, others.join(', ')];
  const strip = (part: string) => part.replace(STATED[state], '');
  return [strip(first) || first, others.map(strip).filter(Boolean).join(', ')];
}
