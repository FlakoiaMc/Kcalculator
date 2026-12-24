import { round } from './numbers.ts';
import type { Target } from './types.ts';

/** Ce qu'il reste pour les glucides une fois protéines et lipides comptés, jamais négatif (C1, C5). */
export function carbsFor(kcal: number, protein: number, fat: number): number {
  return round(Math.max(0, kcal - 4 * protein - 9 * fat) / 4);
}

/** Change un des quatre nombres et recalcule celui qui en dépend : les glucides, ou les calories si ce sont eux (C1). */
export function link(target: Target, field: keyof Target, value: number): Target {
  const next = { ...target, [field]: round(value) };
  if (next[field] === target[field]) return target; // sinon, retaper les mêmes glucides ferait passer 2 000 kcal à 2 002
  return field === 'carbs'
    ? { ...next, kcal: 4 * next.protein + 9 * next.fat + 4 * next.carbs }
    : { ...next, carbs: carbsFor(next.kcal, next.protein, next.fat) };
}

/** Ce que protéines et lipides comptent de trop, et combien de grammes de l'un ou de l'autre retirer (C2). */
export function excess({ kcal, protein, fat }: Target): { kcal: number; protein: number; fat: number } | null {
  const over = 4 * protein + 9 * fat - kcal;
  return over > 0 ? { kcal: over, protein: Math.ceil(over / 4), fat: Math.ceil(over / 9) } : null;
}

const GRAMS = { min: 0, max: 1000 };
/** Les bornes de chaque nombre (C3). Se passent telles quelles à NumberField. */
export const TARGET_LIMITS = { kcal: { min: 800, max: 10_000 }, protein: GRAMS, carbs: GRAMS, fat: GRAMS };

/** Quatre nombres entiers, dans leurs bornes (C3). */
export function withinBounds(target: Target): boolean {
  return (['kcal', 'protein', 'carbs', 'fat'] as const).every((field) => {
    const { min, max } = TARGET_LIMITS[field];
    return Number.isInteger(target[field]) && target[field] >= min && target[field] <= max;
  });
}
