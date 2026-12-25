import { ACTIVITIES, DAY_LINES, GOALS, LEISURE_MET, metOf, type Activity, type GoalId } from './activities.ts';
import { monthsOn, NURSING_AGE, nursingKcal, type Nursing } from './nursing.ts';
import { round } from './numbers.ts';
import { carbsFor } from './targets.ts';
import type { Target } from './types.ts';

/** Le corps, un seul pour tous les setups (C10). null : pas encore renseigné. */
export interface Body {
  sex: 'male' | 'female' | null;
  birth: string | null;
  height: number | null;
  body_fat: number | null;
  formula: 'mifflin' | 'katch';
  /** Elle allaite (C25). Ne compte que pour une femme. */
  nursing?: Nursing | null;
}

/** Un sport de la semaine type : son MET se relit dans la table (C12). `pace` : minutes par km, pour la course. */
export interface WeekSport {
  id: string;
  hours: number;
  pace?: number;
}

/** La semaine type (C11). `hours` et `mets` par identifiant de DAY_LINES ; `mets` ne porte que ceux qui ont été changés. */
export interface Week {
  hours: Record<string, number>;
  mets: Record<string, number>;
  sports: WeekSport[];
}

/** La colonne sport_mode de la base. Sans effet : la cible contient toujours le sport de la semaine type. */
export type SportMode = 'included' | 'daily';

export interface EstimateInput {
  body: Body;
  kg: number;
  today: string;
  week: Week;
  goal: GoalId;
  proteinPerKg: number;
  fatPerKg: number;
}

export interface Estimate {
  target: Target;
  bmr: number;
  /** Ce que demande le lait, en kcal par jour ; 0 : elle n'allaite pas (C25). */
  milk: number;
  /** Ce que le corps dépense au repos, lait compris : le plancher (C17). */
  rest: number;
  /** Loisirs, en heures par jour : le reste jusqu'à 24. */
  leisure: number;
  nap: number;
  dej: number;
  /** Heures au-delà de 24 : bloque « Utiliser » (C16). */
  tooManyHours: number;
  /** kcal de protéines et lipides au-dessus de la cible : bloque aussi (C2, C16). */
  excess: number;
  /** Entiers dont la somme fait 100 (C15). */
  percents: { protein: number; carbs: number; fat: number };
  /** Sous le métabolisme de base (C17). */
  belowBmr: boolean;
}

/** Bornes de C10 et C14. */
export const BODY_LIMITS = {
  kg: { min: 30, max: 300 },
  height: { min: 120, max: 230 },
  age: { min: 15, max: 100 },
  body_fat: { min: 3, max: 60 },
  proteinPerKg: { min: 1.4, max: 3.2 },
  fatPerKg: { min: 0.8, max: 1.8 },
};

const sum = <T>(items: readonly T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0);

function bmrOf({ sex, birth, height, body_fat, formula }: Body, kg: number, today: string): number {
  return formula === 'katch'
    ? 370 + 21.6 * (kg * (1 - body_fat! / 100))
    : 10 * kg + 6.25 * height! - 5 * ageOn(birth!, today) + (sex === 'male' ? 5 : -161);
}

/** Pourcentages entiers dont la somme fait toujours 100 : les plus forts restes gagnent l'unité qui manque (C15). */
function percentsOf(kcals: readonly number[]): number[] {
  const total = sum(kcals, (k) => k);
  if (!total) return kcals.map(() => 0);
  const exact = kcals.map((k) => (k / total) * 100);
  const whole = exact.map(Math.floor);
  const rest = (i: number) => exact[i]! - whole[i]!;
  const byRest = kcals.map((_, i) => i).sort((a, b) => rest(b) - rest(a) || a - b);
  for (const i of byRest.slice(0, 100 - sum(whole, (x) => x))) whole[i]! += 1;
  return whole;
}

/** Ce qui découle des calories, une fois protéines et lipides fixés. */
function split(kcal: number, protein: number, fat: number, rest: number) {
  const carbs = carbsFor(kcal, protein, fat);
  // Dans l'ordre du modèle : protéines, lipides, glucides. À restes égaux, le premier gagne.
  const [p, f, c] = percentsOf([4 * protein, 9 * fat, 4 * carbs]) as [number, number, number];
  return {
    target: { kcal, protein, carbs, fat },
    excess: Math.max(0, 4 * protein + 9 * fat - kcal),
    percents: { protein: p, carbs: c, fat: f },
    belowBmr: kcal < rest,
  };
}

/** Celle dont le corps compte pour deux (C25). */
const nursingOf = ({ sex, nursing }: Body): Nursing | null => (sex === 'female' && nursing ? nursing : null);

/** Portage de moteur-corrige.mjs (C13). Suppose le corps complet : `missing` ne rend rien. `activities` : les MET d'origine, pour les essais (S8). */
export function estimate(input: EstimateInput, activities: readonly Activity[] = ACTIVITIES): Estimate {
  const { body, kg, today, week, goal, proteinPerKg, fatPerKg } = input;
  const bmr = bmrOf(body, kg, today);
  const lines = DAY_LINES.map((line) => ({
    hours: week.hours[line.id] ?? line.hours,
    met: week.mets[line.id] ?? line.met,
  }));
  const { sports } = week;
  const busy = sum(lines, (l) => l.hours) + sum(sports, (s) => s.hours) / 7;
  const leisure = Math.max(0, 24 - busy);
  const sportMet = sum(sports, (s) => s.hours * metOf(s.id, s.pace, activities)) / 7;
  const nap = (sum(lines, (l) => l.hours * l.met) + leisure * LEISURE_MET + sportMet) / 24;
  const { delta } = GOALS.find((g) => g.id === goal)!;
  const nursing = nursingOf(body);
  const milk = (nursing && nursingKcal(nursing, today)) ?? 0;
  const rest = bmr + milk;
  return {
    // L'écart de l'objectif ne porte que sur sa dépense à elle : le lait se compte en entier (C25).
    ...split(round(bmr * nap * (1 + delta) + milk), round(kg * proteinPerKg), round(kg * fatPerKg), rest),
    ...{ bmr, milk, rest, leisure, nap, dej: bmr * nap + milk, tooManyHours: Math.max(0, busy - 24) },
  };
}

/** Ce qui manque ou sort des bornes, dans l'ordre de l'écran (C10). Katch-McArdle ne lit que poids et masse grasse. */
export function missing(body: Body, kg: number | null, today: string): string[] {
  const { sex, birth, height, body_fat, formula } = body;
  const fits = (value: number | null, { min, max }: { min: number; max: number }) =>
    value !== null && value >= min && value <= max;
  const katch = formula === 'katch';
  const nursing = nursingOf(body);
  const checks: [string, boolean][] = [
    ['sexe', katch || sex !== null],
    ["naissance de l'enfant", !nursing || (nursing.birth !== null && fits(monthsOn(nursing.birth, today), NURSING_AGE))],
    ['date de naissance', katch || (birth !== null && fits(ageOn(birth, today), BODY_LIMITS.age))],
    ['taille', katch || fits(height, BODY_LIMITS.height)],
    ['poids', fits(kg, BODY_LIMITS.kg)],
    ['masse grasse', !katch || fits(body_fat, BODY_LIMITS.body_fat)],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

/** La même estimation, remontée au métabolisme de base arrondi au-dessus (C17). */
export function atFloor(_input: EstimateInput, estimate: Estimate): Estimate {
  const { rest, target } = estimate;
  // Le milliardième : un métabolisme de 1 780,0000000000002 reste à 1 780.
  return { ...estimate, ...split(Math.ceil(rest - 1e-9), target.protein, target.fat, rest), belowBmr: false };
}

/** Âge révolu ce jour-là. */
export function ageOn(birth: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}
