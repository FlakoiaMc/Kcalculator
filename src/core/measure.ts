import { fmt, plural } from './format.ts';
import { round, roundTo } from './numbers.ts';
import type { Basis, FoodUnit, Quantity, Unit } from './types.ts';

const BASE_LABELS: Record<Basis, string> = { g: 'g', ml: 'ml', piece: 'pièce' };
const SPOKEN: Record<Basis, string> = { g: 'gramme', ml: 'millilitre', piece: 'pièce' };

const isWeight = (label: string): label is 'g' | 'ml' => label === 'g' || label === 'ml';

const inOrder = (units: readonly FoodUnit[]): Unit[] =>
  units.toSorted((a, b) => a.position - b.position).map(({ label, amount }) => ({ label, amount }));

const quantityOf = (quantity: number, { label, amount }: Unit): Quantity => ({
  quantity,
  unit_label: label,
  unit_amount: amount,
});

export function baseUnit(basis: Basis): Unit {
  return { label: BASE_LABELS[basis], amount: 1 };
}

/** L'unité de base, puis les mesures de la fiche. Celle de la ligne y est toujours, avec son poids figé. */
export function unitChoices(basis: Basis, units: readonly FoodUnit[], current?: Unit): Unit[] {
  const choices = new Map([baseUnit(basis), ...inOrder(units)].map((unit) => [unit.label, unit]));
  if (current) choices.set(current.label, current);
  return [...choices.values()];
}

/** Ce qu'ajoute le + d'un résultat (A11). */
export function quantityToAdd(basis: Basis, units: readonly FoodUnit[], last?: Quantity): Quantity {
  if (last) return last;
  // Le contenu entier d'un paquet se choisit, il ne se propose pas : le + du Nutella n'ajoute pas 400 g.
  const [first] = inOrder(units.filter(({ label, origin }) => !(origin === 'package' && label.startsWith('paquet'))));
  return first ? quantityOf(1, first) : quantityOf(basis === 'piece' ? 1 : 100, baseUnit(basis));
}

/** Un nombre qu'on tape ou qu'on règle par deux boutons. Se passe tel quel à Stepper : `{...counterOf(unit)}`. */
export interface Counter {
  min: number;
  max: number;
  /** null : bouton grisé. Une valeur déjà hors bornes, née d'un calcul, peut toujours y revenir. */
  step: (x: number, direction: 1 | -1) => number | null;
}

/** `small` : jusqu'à tant, un à la fois. */
const counter = (size: number, min: number, max: number, small = 0): Counter => ({
  min,
  max,
  step(x, direction) {
    const next = x + direction * (direction === 1 ? (x < small ? 1 : size) : x <= small ? 1 : size);
    return (direction === 1 ? next <= max : next >= min) ? next : null;
  },
});

export const PORTIONS = counter(0.5, 0.05, 50); // J3
// J12. La base refuse zéro : un centième est la plus petite quantité qui se voit à l'écran.
const WEIGHT = counter(10, 0.01, 5000, 20); // 9 g d'œuf dans un plat : dix de plus n'aurait pas de sens
const MEASURE = counter(0.5, 0.01, 100);
export const counterOf = (unit: Unit): Counter => (isWeight(unit.label) ? WEIGHT : MEASURE);

/** La même quantité dans une autre mesure : le poids ne change pas (J12, J13), et 1 ml vaut 1 g (A13). */
export function changeUnit(q: Quantity, to: Unit): Quantity {
  return quantityOf((q.quantity * q.unit_amount) / to.amount, to);
}

/** « 150 g » à l'écran, « 150 grammes » à voix haute. */
function fmtAmount(x: number, basis: Basis, aloud: boolean): string {
  // Trois chiffres utiles suffisent à un poids : 129 g (J20), 12,5 g (partie 16), 0,25 g.
  const decimals = basis === 'piece' || x < 10 ? 2 : x < 100 ? 1 : 0;
  const unit = aloud || basis === 'piece' ? plural(roundTo(x, decimals), SPOKEN[basis]) : basis;
  return `${fmt(x, decimals)}${aloud ? ' ' : '\u00a0'}${unit}`;
}

/** « part (300 g) », « paquet (500 g) » (P4) : leur poids s'écrit derrière, comme pour une part de recette. */
const PACKED = /^(part|paquet) \(/;

/** Combien de mesures : « 2 × œuf sans coquille », « 1 part ». */
export function countText({ quantity, unit_label }: Quantity, aloud = false): string {
  const packed = PACKED.exec(unit_label)?.[1];
  const words = packed ? [plural(roundTo(quantity, 2), packed)] : [aloud ? 'fois' : '×', unit_label];
  return [fmt(quantity, 2), ...words].join(aloud ? ' ' : '\u00a0');
}

function parts(q: Quantity, basis: Basis, aloud: boolean): string[] {
  const weight = fmtAmount(q.quantity * q.unit_amount, basis, aloud);
  // Moins d'un centième de mesure s'écrirait « 0 × » : le poids seul est plus juste.
  if (q.unit_label === BASE_LABELS[basis] || roundTo(q.quantity, 2) === 0) return [weight];
  // L'IA peut compter en ml un aliment dont la fiche est en grammes (I8).
  if (isWeight(q.unit_label)) return [fmtAmount(q.quantity, q.unit_label, aloud), weight];
  const count = countText(q, aloud);
  return PACKED.test(q.unit_label) && !aloud ? [`${count}, ${weight}`] : [count, weight];
}

/** « 150 g », « 2 × œuf sans coquille · 100 g », « 1 part, 300 g », « 1 pièce ». */
export function fmtQuantity(q: Quantity, basis: Basis): string {
  return parts(q, basis, false).join(' · ');
}

/** Ce que lit VoiceOver : « Riz blanc, 150 grammes, 233 kilocalories ». `kcal` est celui de la ligne. */
export function spokenLine(name: string, q: Quantity, basis: Basis, kcal: number | null): string {
  const energy = kcal === null ? 'calories inconnues' : `${fmt(kcal)} ${plural(round(kcal), 'kilocalorie')}`;
  return [name, ...parts(q, basis, true), energy].join(', ');
}
