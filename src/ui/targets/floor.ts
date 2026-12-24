import { estimate, missing } from '../../core/estimate.ts';
import { fmtKcal } from '../../core/format.ts';
import { lastWeighing, readBody, readWeek } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';

/** Une cible sous le métabolisme de base s'explique, sans juger (C17). */
export function floorText(kcal: number, bmr: number): string | null {
  return kcal < bmr
    ? `${fmtKcal(kcal)}, c'est moins que ce que ton corps dépense au repos : ${fmtKcal(Math.ceil(bmr))}.`
    : null;
}

/** Le métabolisme de base, si le corps est connu. */
export async function bmrOn(db: Db, today: string): Promise<number | null> {
  const body = await readBody(db);
  const kg = (await lastWeighing(db, today))?.kg ?? null;
  if (kg === null || missing(body, kg, today).length) return null;
  const week = await readWeek(db);
  // Le métabolisme ne dépend ni de l'objectif, ni des grammes par kilo.
  return estimate({ body, kg, today, week, goal: 'maintenance', proteinPerKg: 1.8, fatPerKg: 1.1, sportMode: 'included' }).bmr;
}
