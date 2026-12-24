import type { Budget } from './budget.ts';
import { GUIDES } from './guides.ts';
import { round } from './numbers.ts';
import type { Totals } from './types.ts';

const COUNTED = ['kcal', 'protein', 'fiber', 'sugars', 'salt'] as const;
type Counted = (typeof COUNTED)[number];
/** Sans elles, pas de score. Fibres, sucres et sel manquent souvent dans la table : leur part sort alors du compte. */
const NEEDED = ['kcal', 'protein'] as const;

/** Une part du score : ce qu'elle regarde, ses points, et combien elle en vaut. */
export interface ScorePart {
  key: Counted;
  label: string;
  points: number;
  of: number;
  /** Mangé, en kcal ou en grammes. */
  amount: number;
  /** Le budget, la cible ou le repère. */
  goal: number;
  /** Des valeurs manquent : ni zéro, ni tous les points, la part ne compte pas (règle 3). */
  unknown: boolean;
}

export interface DayScore {
  /** De 0 à 100 : les points gagnés sur ceux des parts connues. */
  score: number;
  parts: ScorePart[];
}

/** Ce qui empêche un score : pas de cible, rien de noté, un repas en attente, calories ou protéines inconnues (règle 3). */
export type ScoreGap = 'target' | 'entry' | 'pending' | (typeof NEEDED)[number];

export function scoreGaps(total: Totals | null, budget: Budget | null, pending: number): ScoreGap[] {
  return [
    ...(budget ? [] : ['target' as const]),
    ...(total ? [] : ['entry' as const]),
    ...(pending ? ['pending' as const] : []),
    ...NEEDED.filter((key) => total?.[`${key}_unknown`]),
  ];
}

/** Un depuis `full`, zéro à `none`, en ligne droite entre les deux. */
const between = (x: number, full: number, none: number) => Math.min(1, Math.max(0, (none - x) / (none - full)));

/** Le score d'un jour, d'après les cibles et les repères ; null : voir scoreGaps. */
export function dayScore(total: Totals | null, budget: Budget | null, pending: number): DayScore | null {
  if (!total || !budget || scoreGaps(total, budget, pending).length) return null;
  const { protein, fiber, sugars, salt } = total;
  const kcal = round(total.kcal);
  const share = kcal / budget.kcal;
  const part = (key: Counted, label: string, of: number, amount: number, goal: number, ratio: number): ScorePart => ({
    ...{ key, label, of, amount, goal, unknown: total[`${key}_unknown`] > 0 },
    points: total[`${key}_unknown`] > 0 ? 0 : round(of * ratio),
  });
  const parts = [
    part('kcal', 'Calories', 40, kcal, budget.kcal, share < 1 ? between(share, 0.9, 0.5) : between(share, 1.1, 1.5)),
    part('protein', 'Protéines', 25, protein, budget.protein, budget.protein ? between(protein, 0.9 * budget.protein, 0) : 1),
    part('fiber', 'Fibres', 15, fiber, GUIDES.fiber.grams, between(fiber, GUIDES.fiber.grams, 0)),
    part('sugars', 'Sucres', 10, sugars, GUIDES.sugars.grams, between(sugars, GUIDES.sugars.grams, 2 * GUIDES.sugars.grams)),
    part('salt', 'Sel', 10, salt, GUIDES.salt.grams, between(salt, GUIDES.salt.grams, 2 * GUIDES.salt.grams)),
  ];
  const known = parts.filter(({ unknown }) => !unknown);
  const sum = (of: 'points' | 'of') => known.reduce((all, one) => all + one[of], 0);
  return { score: round((100 * sum('points')) / sum('of')), parts };
}

/** La part qui a le moins de ses points ; null si toutes sont pleines. */
export function lowestPart(parts: readonly ScorePart[]): ScorePart | null {
  const [lowest] = parts.filter(({ unknown }) => !unknown).sort((a, b) => a.points / a.of - b.points / b.of);
  return lowest && lowest.points < lowest.of ? lowest : null;
}
