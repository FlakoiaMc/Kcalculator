import { dayLong } from '../../../core/day.ts';
import { fmt, plural } from '../../../core/format.ts';
import { round } from '../../../core/numbers.ts';
import { shownCategories, type RecipeCard } from '../../../core/recipeSearch.ts';
import type { Category } from '../../../core/dish.ts';
import { categoryName } from '../CategoryTags.tsx';

/** « décembre », dans « De saison en décembre ». */
export const monthName = (day: string): string => dayLong(day, day).split(' ')[2]!;

/** Ce que VoiceOver lit d'une carte : tout ce qu'elle montre, et le nom entier, que deux lignes coupent parfois. */
export function spokenCard(card: RecipeCard, asked: readonly Category[] = []): string {
  const { title, kcal, minutes } = card;
  return [
    title,
    kcal === null ? 'calories inconnues' : `${fmt(kcal)} ${plural(round(kcal), 'kilocalorie')}`,
    minutes === null ? 'durée inconnue' : `${minutes} ${plural(minutes, 'minute')}`,
    ...shownCategories(card, asked).map(categoryName),
  ].join(', ');
}
