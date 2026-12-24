import { atFloor, estimate, missing } from '../core/estimate.ts';
import { lastWeighing, readBody, readWeek } from './body.ts';
import type { Db } from './db.ts';
import { activeSetup, type Proposal } from './setups.ts';

export { budgetsOf, dayFacts } from './budget.ts';

/** Tous les jours avec une entrée, pour la série (S5). */
export async function notedDays(db: Db): Promise<string[]> {
  return (await db.all<{ day: string }>('SELECT DISTINCT day FROM entry')).map(({ day }) => day);
}

/** Toutes les pesées, la plus ancienne d'abord (S2). */
export async function weighings(db: Db): Promise<{ day: string; kg: number }[]> {
  return db.all<{ day: string; kg: number }>('SELECT day, kg FROM weighing ORDER BY day');
}

/** Écart de cible à partir duquel l'accueil propose de recalculer (C22). */
const WORTH_KCAL = 50;

/** La nouvelle proposition du setup actif, s'il est estimé et que la dernière pesée déplace assez sa cible ; sinon null (C22). */
export async function recalculated(db: Db, today: string): Promise<Proposal | null> {
  const setup = await activeSetup(db);
  const last = await lastWeighing(db, today);
  if (!setup?.goal || !setup.estimate || setup.origin !== 'estimated' || !last) return null;
  const { goal, sport_mode, delta, estimate: trace } = setup;
  const body = await readBody(db);
  if (missing(body, last.kg, today).length) return null;
  const week = await readWeek(db);
  const at = (kg: number) => {
    const input = {
      ...{ body, kg, today, week, goal, sportMode: sport_mode },
      ...{ proteinPerKg: trace.protein_per_kg, fatPerKg: trace.fat_per_kg },
    };
    const result = estimate(input);
    const floor = trace.floor && result.belowBmr;
    return { ...(floor ? atFloor(input, result) : result), floor };
  };
  // Deux calculs d'aujourd'hui, au poids près : une semaine ou un âge qui changent ne disent pas « Ton poids a changé ».
  const next = at(last.kg);
  if (Math.abs(next.target.kcal - at(trace.kg).target.kcal) < WORTH_KCAL) return null;
  if (next.tooManyHours || next.excess) return null; // C16 : « Utiliser » serait bloqué
  const { target, bmr, nap, dej, floor } = next;
  return {
    ...{ target, goal, delta, sport_mode, setupId: setup.id },
    trace: { ...trace, day: today, kg: last.kg, bmr, nap, dej, floor },
  };
}
