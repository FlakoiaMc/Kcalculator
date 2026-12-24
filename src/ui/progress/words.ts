import { addDays } from '../../core/day.ts';
import { fmt, fmtKcal, plural } from '../../core/format.ts';
import type { Averages, DayFact, Span } from '../../core/progress.ts';

const NBSP = '\u00a0';
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export const fmtKg = (kg: number) => `${fmt(kg, 1)}${NBSP}kg`;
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

export const isPartial = (fact: DayFact): boolean => fact.pending > 0 || fact.kcal_unknown > 0;

/** null : rien de connu ce jour-là, donc rien à dessiner (règle 3). */
export const eatenOf = (fact: DayFact | undefined): number | null =>
  !fact || (isPartial(fact) && fact.kcal === 0) ? null : fact.kcal;

export function eatenText(fact: DayFact | undefined): string {
  if (!fact) return 'rien noté';
  const eaten = fmtKcal(eatenOf(fact));
  return isPartial(fact) && fact.kcal > 0 ? `au moins ${eaten}` : eaten;
}

/** « 17 déc. », sous un axe ; avec l'année si ce n'est pas celle d'aujourd'hui. */
export function shortDay(day: string, today: string): string {
  const [year, month, date] = day.split('-');
  const text = `${date === '01' ? '1er' : Number(date)}${NBSP}${MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? text : `${text} ${year}`;
}
