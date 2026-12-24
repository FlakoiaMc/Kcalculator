import type { Meal } from './types.ts';

export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: 'Petit-déjeuner',
  lunch: 'Déjeuner',
  snack: 'Goûter',
  dinner: 'Dîner',
};

/** Le repas d'une heure 'HH:MM' (J6). */
export function mealAt(time: string): Meal {
  if (time < '11:00') return 'breakfast';
  if (time < '15:00') return 'lunch';
  return time < '18:00' ? 'snack' : 'dinner';
}
