import type { Budget } from './budget.ts';
import { addDays } from './day.ts';
import { roundTo } from './numbers.ts';
import { averages, counts, type DayFact } from './progress.ts';
import { macroKcal, shares, type Macro } from './shares.ts';

/** Un jour dont le total n'est qu'un « au moins » : un repas en attente, ou des calories inconnues. */
export const isPartial = (fact: DayFact): boolean => fact.pending > 0 || fact.kcal_unknown > 0;

/** null : rien de connu ce jour-là, donc rien à dessiner (règle 3). */
export const eatenOf = (fact: DayFact | undefined): number | null =>
  !fact || (isPartial(fact) && fact.kcal === 0) ? null : fact.kcal;

export interface Weighing {
  day: string;
  kg: number;
  /** En %. Absente ou null : pas mesurée ce jour-là, jamais zéro (S25, règle 3). */
  body_fat?: number | null;
}

/** Ce qui se suit et se vise, sous le nom de sa colonne : le poids, ou la masse grasse (S25). */
export type Measure = 'kg' | 'body_fat';

/** Un point d'une courbe. */
export interface Reading {
  day: string;
  value: number;
}

/** Les pesées qui portent cette mesure, et elle seule. */
export const readings = (list: readonly Weighing[], measure: Measure): Reading[] =>
  list.flatMap(({ day, [measure]: value }) => (value == null ? [] : [{ day, value }]));

/** La part du chemin faite, de la première mesure à celle qui est visée. null : elle était déjà atteinte au départ. */
export function goalShare(first: number, last: number, goal: number): number | null {
  if (first === goal) return null;
  return Math.min(Math.max((last - first) / (goal - first), 0), 1);
}

/** Ce qu'on accorde à une période, en jours de plus : au-delà, l'écart porterait un nom qui n'est pas le sien. */
const SLACK = { 7: 3, 30: 7, 90: 15 } as const;
type Period = keyof typeof SLACK;

/** L'écart entre la dernière mesure et celle d'il y a `days` jours. null : pas de mesure d'alors, ni assez près pour en tenir lieu. */
export function change(list: readonly Reading[], days: Period, today: string): number | null {
  const last = list.at(-1);
  const from = list.findLast(({ day }) => day <= addDays(today, -days));
  if (!last || !from || from === last || from.day < addDays(today, -days - SLACK[days])) return null;
  return roundTo(last.value - from.value, 1);
}

/** « Variations » : 7, 30, 90 jours et depuis le début. */
export function changes(list: readonly Reading[], today: string): { label: string; by: number | null }[] {
  const whole = list.length > 1 ? roundTo(list.at(-1)!.value - list[0]!.value, 1) : null;
  return [
    ...([7, 30, 90] as const).map((days) => ({ label: `${days}\u00a0jours`, by: change(list, days, today) })),
    { label: 'Depuis le début', by: whole },
  ];
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Une courbe lisse qui passe par chaque point, donnée en `d` de <path> : cubique monotone (Fritsch et Carlson). Entre deux
 * pesées elle ne sort jamais de leurs deux valeurs : ni creux ni bosse que personne n'a mesurés (S2). `x` croissants.
 */
export function smoothPath(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return '';
  const slopes = points.slice(1).map(({ x, y }, i) => (y - points[i]!.y) / (x - points[i]!.x));
  const tangents = points.map(({ x }, i) => {
    const [before, after] = [slopes[i - 1], slopes[i]];
    if (before === undefined || after === undefined || before * after <= 0) return 0; // un sommet reste où il est mesuré
    const [h0, h1] = [x - points[i - 1]!.x, points[i + 1]!.x - x];
    const mean = Math.abs(before * h1 + after * h0) / (h0 + h1);
    return Math.sign(after) * Math.min(2 * Math.abs(before), 2 * Math.abs(after), mean);
  });
  const last = points.length - 1;
  // Aux deux bouts, la pente qui ne plie pas la courbe.
  if (last > 0) {
    tangents[0] = last > 1 ? (3 * slopes[0]! - tangents[1]!) / 2 : slopes[0]!;
    tangents[last] = last > 1 ? (3 * slopes[last - 1]! - tangents[last - 1]!) / 2 : slopes[0]!;
  }
  return points.slice(1).reduce((path, { x, y }, i) => {
    const from = points[i]!;
    const third = (x - from.x) / 3;
    return `${path} C${from.x + third},${from.y + third * tangents[i]!} ${x - third},${y - third * tangents[i + 1]!} ${x},${y}`;
  }, `M${first.x},${first.y}`);
}

/** Les parts d'une barre, de 0 à 1 : elles se partagent les kcal mesurées, sans en changer la somme. */
export interface Shares extends Record<Macro, number> {
  /** Kcal qu'une macro inconnue empêche de répartir. */
  rest: number;
}

export type Eaten = Pick<DayFact, 'kcal' | 'protein' | 'carbs' | 'fat'> &
  Partial<Pick<DayFact, 'pending' | 'protein_unknown' | 'carbs_unknown' | 'fat_unknown'>>;

export function split(eaten: Eaten): Shares {
  const sum = macroKcal(eaten);
  if (!sum) return { fat: 0, carbs: 0, protein: 0, rest: 1 };
  const unknown = eaten.protein_unknown || eaten.carbs_unknown || eaten.fat_unknown;
  const whole = unknown ? Math.max(sum, eaten.kcal) : sum;
  return { ...shares(eaten, whole), rest: (whole - sum) / whole };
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

/** Les jours à comparer à une moyenne mangée : les siens. Sans jour complet, tous. */
export function comparedDays(days: readonly string[], facts: readonly DayFact[]): readonly string[] {
  const counted = new Set(facts.filter(counts).map(({ day }) => day));
  const kept = days.filter((day) => counted.has(day));
  return kept.length ? kept : days;
}

/** Les 90 derniers jours finis en treize semaines, chacune sa moyenne par jour complet (S3). La première n'a que six jours. */
export function weekBars(facts: readonly DayFact[], budgets: Budgets, today: string): Bar[] {
  const first = addDays(today, -90);
  const kept = facts.filter(({ day }) => day >= first);
  return Array.from({ length: 13 }, (_, i) => {
    const end = addDays(today, 7 * (i - 12));
    const mean = averages(kept, 7, end);
    const week = Array.from({ length: 7 }, (_, n) => addDays(end, n - 7)).filter((day) => day >= first);
    const budget = meanOf(comparedDays(week, kept).map((day) => budgets.get(day)?.kcal));
    return { day: week[0]!, kcal: mean?.kcal ?? null, partial: false, budget, eaten: mean };
  });
}

/** La moyenne de ce qui est connu ; null : rien ne l'est. */
export function meanOf(values: readonly (number | null | undefined)[]): number | null {
  const known = values.filter((value) => value != null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}
