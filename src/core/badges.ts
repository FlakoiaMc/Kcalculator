import { addDays } from './day.ts';
import { roundTo } from './numbers.ts';

/** Les jalons, par famille : combien il en faut pour chacun. */
export const BADGE_STEPS = {
  streak: [3, 7, 14, 30, 100, 365],
  meals: [1, 10, 50, 100, 500],
  photos: [1, 10, 50],
  budget: [1, 7, 30],
  weighings: [1, 10, 52],
  recipes: [1, 5],
  water: [10, 100],
} as const;
export type BadgeFamily = keyof typeof BADGE_STEPS;
export const BADGE_FAMILIES = Object.keys(BADGE_STEPS) as BadgeFamily[];

/** Ce que la base dit d'une famille : où on en est, et le jour où chaque palier a été atteint. */
export interface Progress {
  count: number;
  days: readonly (string | null)[];
}
export type Records = Partial<Record<BadgeFamily, Progress>>;

export interface BadgeView {
  family: BadgeFamily;
  step: number;
  /** Jours, repas, litres… : la série en cours pour « d'affilée », le total ailleurs. */
  count: number;
  /** Le jour où il a été atteint ; null : à venir. */
  day: string | null;
}

export function badgesOf(records: Records): BadgeView[] {
  return BADGE_FAMILIES.flatMap((family) => {
    const read = records[family];
    return read ? BADGE_STEPS[family].map((step, i) => ({ family, step, count: read.count, day: read.days[i] ?? null })) : [];
  });
}

/** Pour chaque longueur, le premier jour où une série l'a atteinte. */
export function streakDays(days: readonly string[], steps: readonly number[]): (string | null)[] {
  const first = new Map<number, string>();
  let run = 0;
  let before = '';
  for (const day of [...new Set(days)].sort()) {
    run = before && addDays(before, 1) === day ? run + 1 : 1;
    before = day;
    if (!first.has(run)) first.set(run, day);
  }
  return steps.map((step) => first.get(step) ?? null);
}

/** Les atteints, du plus récent au plus ancien ; le même jour, le plus haut d'abord. */
export function latest(badges: readonly BadgeView[]): BadgeView[] {
  return badges
    .filter(({ day }) => day)
    .sort((a, b) => (a.day === b.day ? b.step - a.step : a.day! < b.day! ? 1 : -1));
}

/** Le plus avancé de ceux qui restent, puis le plus petit ; null : tous sont atteints. */
export function nextOf(badges: readonly BadgeView[]): BadgeView | null {
  const [next] = badges.filter(({ day }) => !day).sort((a, b) => b.count / b.step - a.count / a.step || a.step - b.step);
  return next ?? null;
}

/** Ce qu'il reste, au dixième et par excès : jamais « encore 0 litre ». */
export function missingTo({ step, count }: BadgeView): number {
  return Math.ceil(roundTo(10 * (step - count), 3)) / 10;
}
