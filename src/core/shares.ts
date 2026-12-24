import type { Totals } from './types.ts';

type Macro = 'protein' | 'carbs' | 'fat';

/** La part de chaque macro dans les calories d'un repas, de 0 à 1. null : une macro manque, ou il n'y en a aucune. */
export function macroShares(total: Pick<Totals, Macro | `${Macro}_unknown`>): Record<Macro, number> | null {
  const kcal = 4 * total.protein + 4 * total.carbs + 9 * total.fat;
  if (kcal <= 0 || total.protein_unknown + total.carbs_unknown + total.fat_unknown > 0) return null;
  return { protein: (4 * total.protein) / kcal, carbs: (4 * total.carbs) / kcal, fat: (9 * total.fat) / kcal };
}
