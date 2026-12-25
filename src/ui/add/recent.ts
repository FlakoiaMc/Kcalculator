import { dayLong, daysBetween } from '../../core/day.ts';
import { SECTION_LABELS, sectionOf } from '../../core/meal.ts';
import type { Meal } from '../../core/types.ts';

/** Quand un plat de « Récents » a été noté (A10) : « Ce matin », « Hier midi », « Mardi soir », « 3 décembre ». */
export function whenText(day: string, meal: Meal, today: string): string {
  const section = SECTION_LABELS[sectionOf(meal)].toLowerCase();
  const [weekday = '', ...date] = dayLong(day, today).split(' ');
  const ago = daysBetween(day, today);
  if (ago === 0) return `Ce ${section}`;
  if (ago === 1) return `Hier ${section}`;
  return ago > 1 && ago < 7 ? `${weekday[0]!.toUpperCase()}${weekday.slice(1)} ${section}` : date.join(' ');
}
