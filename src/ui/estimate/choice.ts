import { GOALS, type Goal, type GoalId } from '../../core/activities.ts';
import { BODY_LIMITS } from '../../core/estimate.ts';
import { roundTo } from '../../core/numbers.ts';
import type { Setup } from '../../db/setups.ts';

/** Ce que l'écran garde en plus du corps et de la semaine. */
export interface EstimatorChoice {
  goal: GoalId;
  /** g/kg réglés à la main ; null : ceux de l'objectif (C14). */
  protein: number | null;
  fat: number | null;
  /** Poids tapé, pas encore pesé. Absent : la dernière pesée. */
  kg?: number | null;
}

/** La saisie laissée par « Fermer » (C18). Un poids tapé un autre jour n'est plus celui du jour. */
export type Kept = EstimatorChoice & { day: string };

export const goalOf = (id: GoalId): Goal => GOALS.find((goal) => goal.id === id)!;

/** Où l'écran s'ouvre : la saisie laissée, sinon le setup actif s'il vient d'une estimation. `goal` : choisi dans Setups. */
export function startChoice(goal: GoalId | undefined, kept: Kept | undefined, active: Setup | null, today: string): EstimatorChoice {
  if (kept) {
    const { day, kg, ...choice } = kept;
    return { ...choice, goal: goal ?? choice.goal, ...(day === today && typeof kg === 'number' && { kg }) };
  }
  if (active?.goal && active.estimate && (!goal || goal === active.goal)) {
    const advised = goalOf(active.goal);
    const { protein_per_kg, fat_per_kg } = active.estimate;
    return {
      goal: active.goal,
      protein: protein_per_kg === advised.proteinPerKg ? null : protein_per_kg,
      fat: fat_per_kg === advised.fatPerKg ? null : fat_per_kg,
    };
  }
  return { goal: goal ?? 'maintenance', protein: null, fat: null };
}

/** Ramène au cran le plus proche : 0,25 h, 0,1 g/kg… */
export const snap = (x: number, step: number): number => roundTo(roundTo(x / step, 0) * step, 2);

/** Le `step` d'un Stepper : le cran suivant, ou null au bout. */
export const stepBy =
  (step: number, { min, max }: { min: number; max: number }) =>
  (value: number, direction: 1 | -1): number | null => {
    const next = roundTo(value + direction * step, 2);
    return next >= min && next <= max ? next : null;
  };

export const PER_KG = {
  protein: { ...BODY_LIMITS.proteinPerKg, step: 0.1 },
  fat: { ...BODY_LIMITS.fatPerKg, step: 0.05 },
};
