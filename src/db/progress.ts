import { atFloor, estimate, missing, type Body } from '../core/estimate.ts';
import type { Weighing } from '../core/trends.ts';
import { lastWeighing, readBody, readWeek } from './body.ts';
import type { Db } from './db.ts';
import { activeSetup, type Proposal } from './setups.ts';

export { budgetsOf, dayFacts } from './budget.ts';

/** Toutes les pesées, la plus ancienne d'abord (S2), avec leur masse grasse (S25). */
export async function weighings(db: Db): Promise<Weighing[]> {
  return db.all<Weighing>('SELECT day, kg, body_fat FROM weighing ORDER BY day');
}

/** Écart de cible à partir duquel l'accueil propose de recalculer (C22). */
const WORTH_KCAL = 50;

/** La nouvelle proposition du setup actif, s'il est estimé et que la dernière pesée, ou l'allaitement (C25), déplace assez sa cible ; sinon null (C22). */
export async function recalculated(db: Db, today: string): Promise<Proposal | null> {
  const setup = await activeSetup(db);
  const last = await lastWeighing(db, today);
  if (!setup?.goal || !setup.estimate || setup.origin !== 'estimated' || !last) return null;
  const { goal, delta, estimate: trace } = setup;
  const body = await readBody(db);
  if (missing(body, last.kg, today).length) return null;
  const week = await readWeek(db);
  const at = (kg: number, body: Body) => {
    const input = {
      ...{ body, kg, today, week, goal },
      ...{ proteinPerKg: trace.protein_per_kg, fatPerKg: trace.fat_per_kg },
    };
    const result = estimate(input);
    const floor = trace.floor && result.belowBmr;
    return { ...(floor ? atFloor(input, result) : result), floor };
  };
  // Deux calculs d'aujourd'hui, à la pesée et au lait près : une semaine ou un âge qui changent ne disent pas « Ta dernière pesée change ta cible ».
  const next = at(last.kg, body);
  const then = await readBody(db, trace.day); // sa masse grasse du jour du calcul (S25)
  const before = at(trace.kg, { ...body, body_fat: then.body_fat ?? body.body_fat });
  if (Math.abs(next.target.kcal - (before.target.kcal - before.milk + (trace.milk ?? 0))) < WORTH_KCAL) return null;
  if (next.tooManyHours || next.excess) return null; // C16 : « Utiliser » serait bloqué
  const { target, bmr, milk, nap, dej, floor } = next;
  const { milk: _, ...kept } = trace;
  return {
    ...{ target, goal, delta, sport_mode: 'included', setupId: setup.id },
    trace: { ...kept, day: today, kg: last.kg, bmr, nap, dej, floor, ...(milk && { milk }) },
  };
}
