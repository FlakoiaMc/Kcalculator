import type { Macro } from '../kit/Macros.tsx';

const PER_GRAM: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };

/** Les calories d'une macro ; null : quantité inconnue. */
export const kcalOf = (macro: Macro, grams: number | null): number | null => (grams === null ? null : grams * PER_GRAM[macro]);

/** La part de chaque macro dans la barre tricolore, de 0 à 1. */
export function shares(grams: Record<Macro, number | null>): Record<Macro, number> {
  const [protein, carbs, fat] = (['protein', 'carbs', 'fat'] as const).map((macro) => kcalOf(macro, grams[macro]) ?? 0) as [number, number, number];
  const total = protein + carbs + fat || 1;
  return { protein: protein / total, carbs: carbs / total, fat: fat / total };
}
