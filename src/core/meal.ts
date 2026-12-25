import { type Meal, SECTIONS, type Section } from './types.ts';

export const SECTION_LABELS: Record<Section, string> = { breakfast: 'Matin', lunch: 'Midi', dinner: 'Soir' };

/** Les choix d'un écran, dans l'ordre du jour. */
export const SECTION_OPTIONS = SECTIONS.map((value) => ({ value, label: SECTION_LABELS[value] }));

/** Un ancien goûter reste un goûter dans la base ; il s'affiche dans Midi (J6). */
export const sectionOf = (meal: Meal): Section => (meal === 'snack' ? 'lunch' : meal);

/** La section d'une heure 'HH:MM' (J6). */
export function mealAt(time: string): Section {
  if (time < '11:00') return 'breakfast';
  return time < '17:00' ? 'lunch' : 'dinner';
}

const USUAL: Record<Section, string> = { breakfast: '08:00', lunch: '12:30', dinner: '19:30' };

/** L'heure de ce qui s'ajoute à une section : celle du moment si elle y tombe, sinon son heure habituelle (J31). */
export const timeIn = (section: Section, now: string): string => (mealAt(now) === section ? now : USUAL[section]);
