import { estimate, missing } from '../../core/estimate.ts';
import { fmtKcal } from '../../core/format.ts';
import { readBody, readWeek, weighingFor } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';

/** Une cible sous le métabolisme de base s'explique, sans juger (C17). */
export function floorText(kcal: number, bmr: number): string | null {
  return kcal < bmr
    ? `${fmtKcal(kcal)}, c'est moins que ce que ton corps dépense au repos : ${fmtKcal(Math.ceil(bmr))}.`
    : null;
}

/** Le métabolisme de base ce jour-là, si le corps est connu. */
export async function bmrOn(db: Db, day: string): Promise<number | null> {
  const body = await readBody(db);
  const kg = (await weighingFor(db, day))?.kg ?? null;
  if (kg === null || missing(body, kg, day).length) return null;
  const week = await readWeek(db);
  // Le métabolisme ne dépend ni de l'objectif, ni des grammes par kilo.
  return estimate({ body, kg, today: day, week, goal: 'maintenance', proteinPerKg: 1.8, fatPerKg: 1.1, sportMode: 'included' }).bmr;
}
