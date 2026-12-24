import { PACE } from '../../core/activities.ts';
import { round } from '../../core/numbers.ts';

/** « 5:30 » pour 5,5 minutes par km. */
export function fmtPace(minutes: number): string {
  const seconds = round(minutes * 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** « 5:30 », « 5,30 » et « 530 » disent la même allure : le clavier à chiffres n'a pas de deux-points. Hors bornes : null. */
export function parsePace(text: string): number | null {
  const [, minutes, seconds = '0'] = text.trim().match(/^(\d{1,2})(?:[:.,]?([0-5]\d))?$/) ?? [];
  if (minutes === undefined) return null;
  const pace = Number(minutes) + Number(seconds) / 60;
  return pace >= PACE.min && pace <= PACE.max ? pace : null;
}

/** L'allure suivante, par cinq secondes ; null au bout. */
export function nextPace(pace: number, direction: 1 | -1): number | null {
  const next = (round(pace * 12) + direction) / 12;
  return next >= PACE.min && next <= PACE.max ? next : null;
}
