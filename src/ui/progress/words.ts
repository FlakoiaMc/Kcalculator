import { addDays, dayLong } from '../../core/day.ts';
import { fmt, fmtGrams, fmtKcal, plural } from '../../core/format.ts';
import { roundTo } from '../../core/numbers.ts';
import type { Averages, DayFact, Span } from '../../core/progress.ts';
import { eatenOf, isPartial, type Eaten } from '../../core/trends.ts';

const NBSP = '\u00a0';
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export const fmtKg = (kg: number) => `${fmt(kg, 1)}${NBSP}kg`;
/** « +0,4 », « −1,2 », « 0 » : un écart se dit, il ne se juge pas. */
export const signed = (x: number, maxDecimals = 0) => `${x > 0 ? '+' : ''}${fmt(x, maxDecimals)}`;
export const daysText = (n: number) => `${fmt(n)}${NBSP}${plural(n, 'jour')}`;
export const skippedText = (n: number) => `${daysText(n)} ${plural(n, 'laissé')} de côté`;

/** « 2 100 kcal sur 2 jours ; 5 jours laissés de côté » (S3). */
export function averageText({ kcal, days, skipped }: Averages): string {
  const text = `${fmtKcal(kcal)} sur ${daysText(days)}`;
  return skipped ? `${text}${NBSP}; ${skippedText(skipped)}` : text;
}

/** Les derniers jours finis, du plus ancien à hier (S3). */
export const spanDays = (span: Span, today: string): string[] =>
  Array.from({ length: span }, (_, i) => addDays(today, i - span));

export function eatenText(fact: DayFact | undefined): string {
  if (!fact) return 'rien noté';
  const eaten = fmtKcal(eatenOf(fact));
  return isPartial(fact) && fact.kcal > 0 ? `au moins ${eaten}` : eaten;
}

/** Une macro mangée, avec les mêmes mots que les calories : un repas en attente la laisse aussi inconnue (règle 3, J19). */
export function macroIn(eaten: Eaten | null, key: 'protein' | 'carbs' | 'fat'): string {
  if (!eaten) return '?';
  const unknown = (eaten[`${key}_unknown`] ?? 0) + (eaten.pending ?? 0) > 0;
  if (unknown && eaten[key] === 0) return '?';
  return `${unknown ? 'au moins ' : ''}${fmtGrams(eaten[key])}`;
}

/** « 17 déc. », sous un axe ; avec l'année si ce n'est pas celle d'aujourd'hui. */
export function shortDay(day: string, today: string): string {
  const [year, month, date] = day.split('-');
  const text = `${date === '01' ? '1er' : Number(date)}${NBSP}${MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? text : `${text} ${year}`;
}

export const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** L'écart à la pesée précédente. */
export const stepText = (kg: number, before: number) => `${signed(roundTo(kg - before, 1), 1)}${NBSP}kg`;

interface MonthRow {
  day: string;
  kg: number;
  /** La pesée précédente ; null : c'est la première. */
  before: number | null;
}

/** Les pesées, reçues de la plus ancienne à la plus récente, rangées par mois dans l'autre sens. */
export function byMonth(list: readonly { day: string; kg: number }[]): { month: string; rows: MonthRow[] }[] {
  const months = new Map<string, MonthRow[]>();
  for (let i = list.length - 1; i >= 0; i--) {
    const { day, kg } = list[i]!;
    const name = dayLong(day, day).split(' ')[2]!;
    const month = `${capital(name)} ${day.slice(0, 4)}`;
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push({ day, kg, before: list[i - 1]?.kg ?? null });
  }
  return [...months].map(([month, rows]) => ({ month, rows }));
}
