import { addDays } from './day.ts';
import { round } from './numbers.ts';
import type { Totals } from './types.ts';

const MEANS = ['kcal', 'protein', 'carbs', 'fat'] as const;

/** Ce qu'un jour a d'utile au suivi. Un jour sans entrée n'en a pas. */
export interface DayFact extends Totals {
  day: string;
  entries: number;
  pending: number;
}

export type Span = 7 | 30 | 90;

/** null : aucun jour ne compte. `skipped` : jours laissés de côté, vides, en attente ou incomplets (S3). */
export interface Averages {
  days: number;
  skipped: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** L'anneau d'un jour dans le bandeau (J24) : rien noté, de 90 à 110 % du budget, au-dessus, en dessous ou incomplet. */
export type DayStatus = 'empty' | 'good' | 'over' | 'under';

/** Un jour qui compte dans une moyenne. Une macro inconnue l'écarte aussi : elle la baisserait (S3). */
export const counts = (f: DayFact): boolean => f.entries > 0 && !f.pending && !MEANS.some((nutrient) => f[`${nutrient}_unknown`]);

/** Jours finis seulement, jamais aujourd'hui (S3). */
export function averages(facts: readonly DayFact[], span: Span, today: string): Averages | null {
  const from = addDays(today, -span);
  const kept = facts.filter((f) => f.day >= from && f.day < today && counts(f));
  const days = kept.length;
  if (!days) return null;
  const mean = (nutrient: (typeof MEANS)[number]) => kept.reduce((sum, f) => sum + f[nutrient], 0) / days;
  return {
    ...{ days, skipped: span - days },
    ...{ kcal: mean('kcal'), protein: mean('protein'), carbs: mean('carbs'), fat: mean('fat') },
  };
}

/** Le point d'un jour (J24). `budget` null : sans cible, gris dès qu'une entrée existe. */
export function dayStatus(fact: DayFact | undefined, budget: number | null): DayStatus {
  if (!fact?.entries) return 'empty';
  if (budget === null || fact.pending || fact.kcal_unknown) return 'under';
  const eaten = round(fact.kcal);
  // En entiers : 1,1 × budget tomberait parfois juste sous la borne.
  if (10 * eaten < 9 * budget) return 'under';
  return 10 * eaten > 11 * budget ? 'over' : 'good';
}

/** Indice de masse corporelle, non arrondi (S2). */
export function bmi(kg: number, cm: number): number {
  return kg / (cm / 100) ** 2;
}
