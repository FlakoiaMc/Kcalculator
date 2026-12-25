import { GOALS, type GoalId } from '../../core/activities.ts';
import { fitMacros } from '../../core/fit.ts';
import {
  ageOn, atFloor, BODY_LIMITS, estimate, missing, type Body, type Estimate, type EstimateInput, type Week,
} from '../../core/estimate.ts';
import { nursingKcal, type Nursing } from '../../core/nursing.ts';
import { readBody, readWeek, setGoalWeight, weigh, writeBody, writeWeek } from '../../db/body.ts';
import { fmt } from '../../core/format.ts';
import type { Db } from '../../db/db.ts';
import { applyProposal } from '../../db/setups.ts';

/** Les écrans, dans l'ordre. */
export const STEPS = ['hello', 'sex', 'birth', 'size', 'day', 'sport', 'goal', 'weight', 'plan'] as const;
export type Step = (typeof STEPS)[number];

/** Ce qui a été répondu. Absent ou null : pas de réponse. */
export interface Answers {
  sex?: 'male' | 'female' | null;
  /** Elle allaite (C25), dit sous « Femme ». */
  nursing?: Nursing | null;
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
  const { sex, nursing, birth, height, kg, day, goal, goalKg } = answers;
  switch (step) {
    case 'sex':
      return sex === 'female' && nursing ? nursingKcal(nursing, today) !== null : !!sex;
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
  const { sex, nursing, birth, height } = answers;
  return {
    ...before,
    sex: sex ?? before.sex,
    ...(nursing !== undefined && { nursing }),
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
  /** Les grammes par kilo baissés pour tenir dans les calories, en une phrase (C16). */
  fitted: string | null;
}

/** L'estimation de l'étape 5, avec les grammes conseillés de l'objectif s'ils tiennent (C16). null : une réponse manque. */
export function planOf(answers: Answers, body: Body, week: Week, today: string): Plan | null {
  const goal = GOALS.find(({ id }) => id === answers.goal);
  const known = bodyOf(answers, body, today);
  const kg = answers.kg ?? null;
  if (!goal || kg === null || missing(known, kg, today).length) return null;
  const { proteinPerKg, fatPerKg } = goal;
  const input = fitMacros({
    ...{ body: known, kg, today, week: weekOf(answers, week), goal: goal.id },
    ...{ proteinPerKg, fatPerKg },
  });
  const result = estimate(input);
  const lower = [
    input.proteinPerKg < proteinPerKg && `protéines à ${fmt(input.proteinPerKg, 1)}\u00a0g par kilo au lieu de ${fmt(proteinPerKg, 1)}`,
    input.fatPerKg < fatPerKg && `lipides à ${fmt(input.fatPerKg, 2)} au lieu de ${fmt(fatPerKg, 2)}`,
  ].filter((text) => text !== false);
  return {
    ...{ input, result, floor: result.belowBmr ? atFloor(input, result) : null },
    fitted: lower.length ? `Pour tenir dans ces calories : ${lower.join(', ')}.` : null,
  };
}

/** « Commencer » : tout s'écrit, et le setup au nom de l'objectif devient actif (C10, C18, S2). `given` : ce qui a été tapé. */
export async function finish(db: Db, given: Answers, plan: Plan, which: 'result' | 'floor', today: string): Promise<void> {
  const { input, result } = plan;
  const { target } = plan[which] ?? result;
  await writeBody(db, input.body);
  await writeWeek(db, input.week);
  await keepWeights(db, given, today);
  await applyProposal(
    db,
    {
      target,
      goal: input.goal,
      delta: GOALS.find(({ id }) => id === input.goal)!.delta,
      sport_mode: 'included',
      trace: {
        ...{ day: today, kg: input.kg, bmr: result.bmr, nap: result.nap, dej: result.dej, floor: which === 'floor' },
        ...{ protein_per_kg: input.proteinPerKg, fat_per_kg: input.fatPerKg },
        ...(result.milk && { milk: result.milk }),
      },
      setupId: null,
    },
    target,
    today,
  );
}

/** Le poids tapé devient la pesée du jour, comme l'écran le dit (C10) ; le poids visé, le trait de la courbe (S2). */
async function keepWeights(db: Db, { kg, goalKg }: Answers, today: string): Promise<void> {
  if (fits(kg, BODY_LIMITS.kg)) await weigh(db, today, kg);
  if (fits(goalKg, BODY_LIMITS.kg)) await setGoalWeight(db, goalKg);
}

/** « Passer », ou le geste retour depuis le début : l'estimation et Analyse retrouvent ce qui est déjà répondu. Dans une transaction. */
export async function keepBody(db: Db, given: Answers, today: string): Promise<void> {
  const { sex, birth, height, day, sessions } = given;
  if (sex || given.nursing || birth || height) await writeBody(db, bodyOf(given, await readBody(db), today));
  if (day || sessions) await writeWeek(db, weekOf(given, await readWeek(db)));
  await keepWeights(db, given, today);
}
