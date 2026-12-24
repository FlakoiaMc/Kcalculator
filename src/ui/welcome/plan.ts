import { GOALS, type GoalId } from '../../core/activities.ts';
import {
  ageOn, atFloor, BODY_LIMITS, estimate, missing, type Body, type Estimate, type EstimateInput, type Week,
} from '../../core/estimate.ts';
import { readBody, setGoalWeight, writeBody, writeWeek } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { applyProposal } from '../../db/setups.ts';

/** Les écrans, dans l'ordre. */
export const STEPS = ['hello', 'sex', 'birth', 'size', 'day', 'sport', 'goal', 'weight', 'plan'] as const;
export type Step = (typeof STEPS)[number];

/** Ce qui a été répondu. Absent ou null : pas de réponse. */
export interface Answers {
  sex?: 'male' | 'female' | null;
  birth?: string | null;
  height?: number | null;
  kg?: number | null;
  day?: DayId;
  /** Séances de sport par semaine. */
  sessions?: number;
  goal?: GoalId;
  goalKg?: number | null;
}

export type DayId = 'seated' | 'standing' | 'active';

/**
 * Trois semaines types (C11) : seules changent les heures assises, de marche et de tâches debout. Leur somme reste celle de
 * DAY_LINES, donc les loisirs aussi.
 */
export const DAYS: readonly { id: DayId; label: string; hours: { work: number; 'walk-day': number; domestic: number } }[] = [
  { id: 'seated', label: 'Plutôt assise', hours: { work: 8, 'walk-day': 0.5, domestic: 1 } },
  { id: 'standing', label: 'Plutôt debout', hours: { work: 4, 'walk-day': 1.5, domestic: 4 } },
  { id: 'active', label: 'Très active', hours: { work: 2, 'walk-day': 4, domestic: 3.5 } },
];

/** Ce que vaut une séance, dit à l'écran : l'estimation permet ensuite de choisir le sport et ses heures. */
const SESSION = { id: 'weights-moderate', hours: 1 };

export type Range = { min: number; max: number };
export const fits = (x: number | null | undefined, { min, max }: Range): x is number =>
  typeof x === 'number' && x >= min && x <= max;

/** « Continuer » répond : la question a sa réponse, ou s'en passe. */
export function canGoOn(step: Step, answers: Answers, today: string): boolean {
  const { sex, birth, height, kg, day, goal, goalKg } = answers;
  switch (step) {
    case 'sex':
      return !!sex;
    case 'birth':
      return !!birth && fits(ageOn(birth, today), BODY_LIMITS.age);
    case 'size':
      return fits(height, BODY_LIMITS.height) && fits(kg, BODY_LIMITS.kg);
    case 'day':
      return !!day;
    case 'goal':
      return !!goal;
    case 'weight':
      return typeof goalKg !== 'number' || fits(goalKg, BODY_LIMITS.kg);
    default:
      return true;
  }
}

/** Le corps d'avant, complété par les réponses qui tiennent dans leurs bornes (C10). */
function bodyOf(answers: Answers, before: Body, today: string): Body {
  const { sex, birth, height } = answers;
  return {
    ...before,
    sex: sex ?? before.sex,
    birth: birth && fits(ageOn(birth, today), BODY_LIMITS.age) ? birth : before.birth,
    height: fits(height, BODY_LIMITS.height) ? height : before.height,
  };
}

export function weekOf({ day, sessions }: Answers, before: Week): Week {
  const chosen = DAYS.find(({ id }) => id === day);
  return {
    ...before,
    hours: { ...before.hours, ...chosen?.hours },
    sports: sessions ? [{ id: SESSION.id, hours: sessions * SESSION.hours }] : [],
  };
}

export interface Plan {
  input: EstimateInput;
  result: Estimate;
  /** Remonté au métabolisme de base, quand le résultat est dessous (C17). */
  floor: Estimate | null;
}

/** L'estimation de l'étape 5, avec les grammes conseillés de l'objectif. null : une réponse manque. */
export function planOf(answers: Answers, body: Body, week: Week, today: string): Plan | null {
  const goal = GOALS.find(({ id }) => id === answers.goal);
  const known = bodyOf(answers, body, today);
  const kg = answers.kg ?? null;
  if (!goal || kg === null || missing(known, kg, today).length) return null;
  const { proteinPerKg, fatPerKg } = goal;
  const input: EstimateInput = {
    ...{ body: known, kg, today, week: weekOf(answers, week), goal: goal.id },
    ...{ proteinPerKg, fatPerKg, sportMode: 'included' as const },
  };
  const result = estimate(input);
  return { input, result, floor: result.belowBmr ? atFloor(input, result) : null };
}

/** « Commencer » : tout s'écrit, et le setup au nom de l'objectif devient actif (C10, C18, S2). Dans une transaction. */
export async function finish(db: Db, answers: Answers, plan: Plan, which: 'result' | 'floor', today: string): Promise<void> {
  const { input, result } = plan;
  const { target } = plan[which] ?? result;
  await writeBody(db, input.body);
  await writeWeek(db, input.week);
  if (typeof answers.goalKg === 'number') await setGoalWeight(db, answers.goalKg);
  await applyProposal(
    db,
    {
      target,
      goal: input.goal,
      delta: GOALS.find(({ id }) => id === input.goal)!.delta,
      sport_mode: input.sportMode,
      trace: {
        ...{ day: today, kg: input.kg, bmr: result.bmr, nap: result.nap, dej: result.dej, floor: which === 'floor' },
        ...{ protein_per_kg: input.proteinPerKg, fat_per_kg: input.fatPerKg },
      },
      setupId: null,
    },
    target,
    today,
  );
}

/** « Passer » : l'estimation retrouvera ce qui est déjà répondu. Sans réponse, rien ne s'écrit. */
export async function keepBody(db: Db, answers: Answers, today: string): Promise<void> {
  const { sex, birth, height } = answers;
  if (sex || birth || height) await writeBody(db, bodyOf(answers, await readBody(db), today));
}
