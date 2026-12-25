import { DAY_LINES } from '../core/activities.ts';
import type { Body, Week } from '../core/estimate.ts';
import { roundTo } from '../core/numbers.ts';
import type { Db } from './db.ts';
import { clearState, readState, writeState } from './state.ts';

/** Le corps, la semaine type (app_state 'body' et 'week') et les pesées (C10, C11). */
export async function readBody(db: Db): Promise<Body> {
  const empty: Body = { sex: null, birth: null, height: null, body_fat: null, formula: 'mifflin' };
  return (await readState<Body>(db, 'body')) ?? empty;
}

export async function writeBody(db: Db, body: Body): Promise<void> {
  await writeState(db, 'body', body);
}

/** Préremplie par DAY_LINES tant que rien n'est écrit. */
export async function readWeek(db: Db): Promise<Week> {
  const usual = { hours: Object.fromEntries(DAY_LINES.map(({ id, hours }) => [id, hours])), mets: {}, sports: [] };
  return (await readState<Week>(db, 'week')) ?? usual;
}

export async function writeWeek(db: Db, week: Week): Promise<void> {
  await writeState(db, 'week', week);
}

/** Une pesée par jour, au dixième : la nouvelle remplace celle du jour (S1). */
export async function weigh(db: Db, day: string, kg: number): Promise<void> {
  await db.run('INSERT INTO weighing (day, kg) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET kg = excluded.kg', [
    day,
    roundTo(kg, 1),
  ]);
  // Un poids essayé dans l'estimation, puis laissé, ne passe pas devant une vraie pesée (C10, C22).
  await db.run("UPDATE app_state SET value = json_remove(value, '$.kg') WHERE key = 'estimator'");
}

/** La dernière pesée jusqu'à ce jour, compris. */
export async function lastWeighing(db: Db, day: string): Promise<{ day: string; kg: number } | null> {
  const row = await db.get<{ day: string; kg: number }>(
    'SELECT day, kg FROM weighing WHERE day <= ? ORDER BY day DESC LIMIT 1',
    [day],
  );
  return row ?? null;
}

/** Celle qui vaut pour ce jour ; avant la toute première, c'est elle : le métabolisme d'hier se calcule quand même (C17). */
export async function weighingFor(db: Db, day: string): Promise<{ day: string; kg: number } | null> {
  const last = await lastWeighing(db, day);
  return last ?? (await db.get<{ day: string; kg: number }>('SELECT day, kg FROM weighing ORDER BY day LIMIT 1')) ?? null;
}

/** Le poids visé, trait de la courbe (S2). null : aucun. */
export async function goalWeight(db: Db): Promise<number | null> {
  return (await readState<number>(db, 'weight.goal')) ?? null;
}

export async function setGoalWeight(db: Db, kg: number | null): Promise<void> {
  if (kg === null) await clearState(db, 'weight.goal');
  else await writeState(db, 'weight.goal', roundTo(kg, 1));
}

/** Ce que valait un jour avant une écriture ; null : pas de pesée. De quoi tout remettre (S1). */
export type WeighingBefore = { day: string; kg: number | null };

async function before(db: Db, day: string): Promise<WeighingBefore> {
  return { day, kg: (await db.get<{ kg: number }>('SELECT kg FROM weighing WHERE day = ?', [day]))?.kg ?? null };
}

/** Note une pesée à une date, ou y déplace celle du jour `from`. */
export async function saveWeighing(db: Db, day: string, kg: number, from: string = day): Promise<WeighingBefore[]> {
  const old = [await before(db, day)];
  if (from !== day) old.push(...(await removeWeighing(db, from)));
  await weigh(db, day, kg);
  return old;
}

export async function removeWeighing(db: Db, day: string): Promise<WeighingBefore[]> {
  const old = [await before(db, day)];
  await db.run('DELETE FROM weighing WHERE day = ?', [day]);
  return old;
}

export async function restoreWeighings(db: Db, old: readonly WeighingBefore[]): Promise<void> {
  for (const { day, kg } of old) {
    if (kg === null) await db.run('DELETE FROM weighing WHERE day = ?', [day]);
    else await weigh(db, day, kg);
  }
}
