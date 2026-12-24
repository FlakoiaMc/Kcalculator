import type { Budget } from './budget.ts';
import { addDays } from './day.ts';
import { roundTo } from './numbers.ts';
import { averages, type DayFact } from './progress.ts';

/** Un jour dont le total n'est qu'un « au moins » : un repas en attente, ou des calories inconnues. */
export const isPartial = (fact: DayFact): boolean => fact.pending > 0 || fact.kcal_unknown > 0;

/** null : rien de connu ce jour-là, donc rien à dessiner (règle 3). */
export const eatenOf = (fact: DayFact | undefined): number | null =>
  !fact || (isPartial(fact) && fact.kcal === 0) ? null : fact.kcal;

export interface Weighing {
  day: string;
  kg: number;
}

/** La part du chemin faite, de la première pesée au poids visé. null : il était déjà atteint au départ. */
export function goalShare(first: number, last: number, goal: number): number | null {
  if (first === goal) return null;
  return Math.min(Math.max((last - first) / (goal - first), 0), 1);
}

/** L'écart entre la dernière pesée et celle d'il y a `days` jours. null : pas de pesée d'alors, ni assez près pour en tenir lieu. */
export function change(list: readonly Weighing[], days: number, today: string): number | null {
  const last = list.at(-1);
  const from = list.findLast(({ day }) => day <= addDays(today, -days));
  if (!last || !from || from === last || from.day < addDays(today, -2 * days)) return null;
  return roundTo(last.kg - from.kg, 1);
}

/** « Variations » : 7, 30, 90 jours et depuis le début. */
export function changes(list: readonly Weighing[], today: string): { label: string; kg: number | null }[] {
  const whole = list.length > 1 ? roundTo(list.at(-1)!.kg - list[0]!.kg, 1) : null;
  return [
    ...[7, 30, 90].map((days) => ({ label: `${days}\u00a0jours`, kg: change(list, days, today) })),
    { label: 'Depuis le début', kg: whole },
  ];
}

/** Les parts d'une barre, de 0 à 1 : elles se partagent les kcal mesurées, sans en changer la somme. */
export interface Shares {
  fat: number;
  carbs: number;
  protein: number;
  /** Kcal qu'une macro inconnue empêche de répartir. */
  rest: number;
}

type Eaten = Pick<DayFact, 'kcal' | 'protein' | 'carbs' | 'fat'> &
  Partial<Pick<DayFact, 'protein_unknown' | 'carbs_unknown' | 'fat_unknown'>>;

export function split(eaten: Eaten): Shares {
  const { kcal, protein, carbs, fat } = eaten;
  const sum = 4 * protein + 4 * carbs + 9 * fat;
  if (!sum) return { fat: 0, carbs: 0, protein: 0, rest: 1 };
  const unknown = eaten.protein_unknown || eaten.carbs_unknown || eaten.fat_unknown;
  const whole = unknown ? Math.max(sum, kcal) : sum;
  return { fat: (9 * fat) / whole, carbs: (4 * carbs) / whole, protein: (4 * protein) / whole, rest: (whole - sum) / whole };
}

export interface Bar {
  /** Le jour, ou le premier de la semaine. */
  day: string;
  /** null : rien de connu, donc rien à dessiner (règle 3). */
  kcal: number | null;
  partial: boolean;
  budget: number | null;
  /** Ce qui est mangé ; null : jour vide, ou semaine sans jour complet. */
  eaten: Eaten | null;
}

type Budgets = ReadonlyMap<string, Budget | null>;

export function dayBars(days: readonly string[], facts: ReadonlyMap<string, DayFact>, budgets: Budgets): Bar[] {
  return days.map((day) => {
    const fact = facts.get(day);
    return { day, kcal: eatenOf(fact), partial: !!fact && isPartial(fact), budget: budgets.get(day)?.kcal ?? null, eaten: fact ?? null };
  });
}

/** Les 90 derniers jours finis en treize semaines, chacune sa moyenne par jour complet (S3). La première n'a que six jours. */
export function weekBars(facts: readonly DayFact[], budgets: Budgets, today: string): Bar[] {
  const first = addDays(today, -90);
  const kept = facts.filter(({ day }) => day >= first);
  return Array.from({ length: 13 }, (_, i) => {
    const end = addDays(today, 7 * (i - 12));
    const mean = averages(kept, 7, end);
    const week = Array.from({ length: 7 }, (_, n) => addDays(end, n - 7)).filter((day) => day >= first);
    const budget = meanOf(week.map((day) => budgets.get(day)?.kcal));
    return { day: week[0]!, kcal: mean?.kcal ?? null, partial: false, budget, eaten: mean };
  });
}

/** La moyenne de ce qui est connu ; null : rien ne l'est. */
export function meanOf(values: readonly (number | null | undefined)[]): number | null {
  const known = values.filter((value) => value != null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}
