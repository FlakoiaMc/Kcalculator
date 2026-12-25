import type { Totals } from './types.ts';

export type Macro = 'protein' | 'carbs' | 'fat';

const PER_GRAM: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };

/** Les calories d'une macro ; null : quantité inconnue. */
export const kcalOf = (macro: Macro, grams: number | null): number | null => (grams === null ? null : grams * PER_GRAM[macro]);

/** Les calories des trois. Une quantité inconnue compte pour rien. */
export const macroKcal = ({ protein, carbs, fat }: Record<Macro, number | null>): number =>
  kcalOf('protein', protein ?? 0)! + kcalOf('carbs', carbs ?? 0)! + kcalOf('fat', fat ?? 0)!;

/** La part de chaque macro dans la barre tricolore, de 0 à 1 ; toutes à zéro s'il n'y a rien à partager. */
export function shares(grams: Record<Macro, number | null>, whole = macroKcal(grams)): Record<Macro, number> {
  const part = (macro: Macro) => (kcalOf(macro, grams[macro]) ?? 0) / (whole || 1);
  return { protein: part('protein'), carbs: part('carbs'), fat: part('fat') };
}

/** La part de chaque macro dans les calories d'un repas. null : une macro manque, ou il n'y en a aucune. */
export function macroShares(total: Pick<Totals, Macro | `${Macro}_unknown`>): Record<Macro, number> | null {
  if (total.protein_unknown + total.carbs_unknown + total.fat_unknown > 0 || macroKcal(total) <= 0) return null;
  return shares(total);
}
