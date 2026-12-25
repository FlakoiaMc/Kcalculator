import { counterOf, PORTIONS } from './measure.ts';
import { totals } from './nutrition.ts';
import type { Basis, Quantity, Values } from './types.ts';

type Line = Values & Quantity & { basis: Basis };

/** Les portions possibles, au moins et au plus. Une ligne seule prend les portions à son compte (J4) : ses bornes à elle. */
function portionLimits(lines: readonly Line[]): { min: number; max: number } {
  const [line] = lines;
  if (lines.length !== 1 || !line) return PORTIONS;
  const { min, max } = counterOf({ label: line.unit_label, amount: line.unit_amount });
  return { min: min / line.quantity, max: max / line.quantity };
}

/** Les calories qu'on peut demander à une entrée (J20). `lines` : dans ma part (J3), faite de `portions`. null : somme nulle ou inconnue, le champ est bloqué. */
export function kcalLimits(lines: readonly Line[], portions = 1): { min: number; max: number } | null {
  const { kcal, kcal_unknown } = totals(lines);
  if (!(kcal > 0) || kcal_unknown) return null;
  const { min, max } = portionLimits(lines);
  return { min: (min / portions) * kcal, max: (max / portions) * kcal };
}

/** Les portions qui donnent les calories voulues (J20). À écrire par setEntry, qui les fait absorber à une ligne seule. */
export function portionsFor(lines: readonly Line[], wanted: number, portions = 1): number | null {
  if (!kcalLimits(lines)) return null;
  const { min, max } = portionLimits(lines);
  return Math.min(Math.max((portions * wanted) / totals(lines).kcal, min), max);
}
