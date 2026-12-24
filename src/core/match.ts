import type { AiLine } from './ai.ts';
import { baseUnit } from './measure.ts';
import { fold, prepare, search, stateOf, type Hit, type Prepared } from './search.ts';
import type { Basis, FoodItem, FoodUnit, Quantity } from './types.ts';

const LIMIT = 8;
/** « sec », « liquide » et « inconnu » n'excluent rien (I6). */
const STATES: Record<AiLine['etat'], 'cru' | 'cuit' | null> = {
  ...{ cru: 'cru', cuit: 'cuit', frit: 'cuit' },
  ...{ sec: null, liquide: null, inconnu: null },
};
const UNIT_LABELS: Record<AiLine['unite'], string> = {
  ...{ g: 'g', ml: 'ml', piece: 'pièce', tranche: 'tranche', verre: 'verre', bol: 'bol', poignee: 'poignée' },
  ...{ cuillere_a_soupe: 'cuillère à soupe', cuillere_a_cafe: 'cuillère à café' },
};

/** Le nom donné par l'IA, réduit à ses mots : la clé de food_match (I10). */
export const nameKey = (text: string): string => (fold(text).match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

/** L'état de l'IA et celui du libellé se contredisent-ils ? */
export function otherState(etat: AiLine['etat'], label: string): boolean {
  const [wanted, own] = [STATES[etat], stateOf(label)];
  return !!wanted && !!own && wanted !== own;
}

const isProductOf = (brand: string, { source, label }: FoodItem) =>
  source !== 'ciqual' && !!nameKey(brand) && ` ${nameKey(label)} `.includes(` ${nameKey(brand)} `);

/** Tous les mots cherchés, écrits en entier, et tout le nom de l'aliment : palier 0, couverture 1. */
export function covers(text: string, item: FoodItem | { label: string; group: null; subgroup: null }): boolean {
  const [hit] = search(text, [prepare(item)], 1);
  return !!hit && !hit.close && hit.key[0] === 0 && hit.key[4] === -1; // la clé d'un résultat proche est décalée d'un cran
}

const inState = (etat: AiLine['etat'], { item }: Hit<FoodItem>) => !STATES[etat] || stateOf(item.label) === STATES[etat];
const isWhole = ({ close, key }: Hit) => !close && key[0] === 0 && key[4] === -1;

/**
 * « Œuf » cuit : « Oeuf cru » porte tout le nom mais pas l'état, « Oeuf, blanc, cuit » l'inverse. Ce qui est plus précis que
 * le même aliment dans un autre état en est une partie ou une variante : l'état seul ne le fait pas retenir.
 */
function narrowed(etat: AiLine['etat'], hits: readonly Hit<FoodItem>[]): { partial: Set<Hit<FoodItem>>; whole: Hit<FoodItem> | undefined } {
  const precision = ({ key }: Hit) => key[8] as number;
  const named = hits.filter(isWhole);
  const [whole] = named.filter((hit) => !inState(etat, hit)).sort((a, b) => precision(a) - precision(b));
  return { partial: new Set(whole && named.filter((hit) => inState(etat, hit) && precision(hit) > precision(whole))), whole };
}

/** Huit candidats au plus, même état d'abord (I6). `used` : aliments déjà notés. */
export function candidates(line: AiLine, foods: readonly Prepared<FoodItem>[], used: ReadonlySet<number>): Hit<FoodItem>[] {
  const found = new Map<number, Hit<FoodItem>>();
  const keep = (hits: readonly (Hit<FoodItem> | undefined)[]) => {
    for (const hit of hits) if (hit && !found.has(hit.item.id)) found.set(hit.item.id, hit);
  };
  if (line.marque) {
    const own = foods.filter(({ item }) => used.has(item.id) && isProductOf(line.marque, item));
    keep(search(line.nom, own, LIMIT));
    keep(search(line.marque, own, LIMIT));
  }
  const products = found.size;
  // Une limite large : le tri par état vient après. À tour de rôle, le nom ne prend pas les huit places.
  const lists = [line.nom, ...line.termes, ...line.alternatives].map((text) => search(text, foods, 40));
  for (const close of [false, true]) {
    const kept = lists.map((hits) => hits.filter((hit) => hit.close === close));
    for (let rank = 0; rank < 40; rank++) keep(kept.map((hits) => hits[rank]));
  }
  const wanted = STATES[line.etat];
  const distance = ({ item }: Hit<FoodItem>) => {
    const own = stateOf(item.label);
    return !wanted || own === wanted ? 0 : own ? 2 : 1;
  };
  const all = [...found.values()];
  const { partial, whole } = narrowed(line.etat, all.slice(products));
  const others = all
    .slice(products)
    .toSorted((a, b) => Number(a.close) - Number(b.close) || distance(a) - distance(b) || Number(partial.has(a)) - Number(partial.has(b)));
  const kept = [...all.slice(0, products), ...others].slice(0, LIMIT);
  // Il garde une place : sans lui, `sure` ne verrait plus que l'autre n'est qu'une partie.
  if (partial.size && whole && !kept.includes(whole)) kept[LIMIT - 1] = whole;
  return kept;
}

/** Le candidat qui se retient sans IA : le produit de la marque, sinon même état, palier 0, couverture 1 (I6). */
export function sure(line: AiLine, hits: readonly Hit<FoodItem>[]): FoodItem | null {
  const { partial } = narrowed(line.etat, hits);
  const items = hits.map(({ item }) => item);
  const general = hits.filter((hit) => inState(line.etat, hit) && !partial.has(hit)).map(({ item }) => item);
  const first = (items: FoodItem[], texts: string[]) => {
    for (const text of texts) {
      const item = items.find((item) => covers(text, item));
      if (item) return item;
    }
    return null;
  };
  // Une alternative est un autre aliment : elle se propose, elle ne se retient pas d'office.
  return (
    first(items.filter((item) => isProductOf(line.marque, item) && !otherState(line.etat, item.label)), [line.nom, line.marque]) ??
    first(general, [line.nom, ...line.termes])
  );
}

/** La quantité à noter (I8). `odd` : hors de 1 à 2 000 g, à faire confirmer. */
export function toQuantity(line: AiLine, basis: Basis, units: readonly FoodUnit[]): { quantity: Quantity; odd: boolean } {
  const quantity = quantityOf(line, basis, units);
  const weight = quantity.quantity * quantity.unit_amount;
  return { quantity, odd: basis !== 'piece' && (weight < 1 || weight > 2000) };
}

function quantityOf({ quantite, unite, grammes, origine }: AiLine, basis: Basis, units: readonly FoodUnit[]): Quantity {
  const measure = (quantity: number, unit_label: string, unit_amount = 1): Quantity => ({ quantity, unit_label, unit_amount });
  const known = units.filter(({ kind }) => kind === unite).toSorted((a, b) => a.position - b.position)[0];
  if (quantite > 0) {
    if (known && (origine === 'donnee' || basis === 'piece')) return measure(quantite, known.label, known.amount);
    if (unite === 'ml' && basis === 'ml') return measure(quantite, 'ml');
    if (unite === 'g' && (origine === 'donnee' || !(grammes > 0)) && basis !== 'piece') return measure(quantite, 'g');
  }
  // Sans poids pour une pièce, comme en changeant d'aliment à la main (J13) : une seule.
  if (basis === 'piece') return measure(unite === 'piece' && quantite > 0 ? quantite : 1, baseUnit(basis).label);
  if (!(grammes > 0)) return measure(0.01, 'g'); // la base refuse zéro ; « poids à confirmer » le signale
  if (unite === 'g' || !(quantite > 0)) return measure(grammes, 'g');
  return measure(quantite, UNIT_LABELS[unite], grammes / quantite);
}
