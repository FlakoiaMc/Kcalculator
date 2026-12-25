import { DAY_LINES } from '../core/activities.ts';
import type { Body, Week } from '../core/estimate.ts';
import { roundTo } from '../core/numbers.ts';
import type { Measure } from '../core/trends.ts';
import type { Db } from './db.ts';
import { clearState, readState, writeState } from './state.ts';

type FatOn = { day: string; body_fat: number };

/** La dernière masse grasse mesurée (S25) ; `until` : ce jour-là au plus tard. */
const lastFat = (db: Db, until = '9999') =>
  db.get<FatOn>('SELECT day, body_fat FROM weighing WHERE body_fat IS NOT NULL AND day <= ? ORDER BY day DESC LIMIT 1', [until]);

/** `over` : la dernière mesure connue quand la masse grasse du corps a été tapée. */
type KeptBody = Body & { over?: FatOn | undefined };

/**
 * Le corps, la semaine type (app_state 'body' et 'week') et les pesées (C10, C11). Sa masse grasse est la dernière mesurée,
 * sauf si une autre a été tapée depuis dans l'estimation (S25). `until` : sans les pesées d'après ce jour.
 */
export async function readBody(db: Db, until?: string): Promise<Body> {
  const empty: KeptBody = { sex: null, birth: null, height: null, body_fat: null, formula: 'mifflin' };
  const { over, ...body } = (await readState<KeptBody>(db, 'body')) ?? empty;
  const last = await lastFat(db, until);
  const measuredSince = last && (!over || last.day > over.day || (last.day === over.day && last.body_fat !== over.body_fat));
  return measuredSince || body.body_fat === null ? { ...body, body_fat: last?.body_fat ?? null } : body;
}

export async function writeBody(db: Db, body: Body): Promise<void> {
  const over = await lastFat(db);
  // Une mesure relue n'a pas été tapée : recopiée ici, elle survivrait à sa pesée supprimée.
  const kept: KeptBody = body.body_fat === over?.body_fat ? { ...body, body_fat: null } : { ...body, over };
  await writeState(db, 'body', kept);
}

/** Préremplie par DAY_LINES tant que rien n'est écrit. */
export async function readWeek(db: Db): Promise<Week> {
  const usual = { hours: Object.fromEntries(DAY_LINES.map(({ id, hours }) => [id, hours])), mets: {}, sports: [] };
  return (await readState<Week>(db, 'week')) ?? usual;
}

export async function writeWeek(db: Db, week: Week): Promise<void> {
  await writeState(db, 'week', week);
}

const tenth = (x: number | null) => x && roundTo(x, 1);

/** Une pesée par jour, au dixième : la nouvelle remplace celle du jour (S1). `body_fat` : en % ; absente, celle du jour reste (S25). */
export async function weigh(db: Db, day: string, kg: number, body_fat?: number | null): Promise<void> {
  await db.run('INSERT INTO weighing (day, kg) VALUES (?, ?) ON CONFLICT (day) DO UPDATE SET kg = excluded.kg', [day, tenth(kg)]);
  if (body_fat !== undefined) await db.run('UPDATE weighing SET body_fat = ? WHERE day = ?', [tenth(body_fat), day]);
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

/** La masse grasse visée, en % (S25). null : aucune. */
export async function setGoalFat(db: Db, body_fat: number | null): Promise<void> {
  if (body_fat === null) await clearState(db, 'fat.goal');
  else await writeState(db, 'fat.goal', tenth(body_fat));
}

/** Ce qui est visé : `measure` dit lequel des deux se montre. L'autre garde sa valeur (S25). */
export interface BodyGoal {
  measure: Measure;
  kg: number | null;
  body_fat: number | null;
}

export async function bodyGoal(db: Db): Promise<BodyGoal> {
  return {
    measure: (await readState<Measure>(db, 'goal.measure')) ?? 'kg',
    kg: await goalWeight(db),
    body_fat: (await readState<number>(db, 'fat.goal')) ?? null,
  };
}

export async function chooseGoal(db: Db, measure: Measure): Promise<void> {
  await writeState(db, 'goal.measure', measure);
}

/** Ce que valait un jour avant une écriture ; `kg` null : pas de pesée. De quoi tout remettre (S1, S25). */
export type WeighingBefore = { day: string; kg: number | null; body_fat: number | null };

async function before(db: Db, day: string): Promise<WeighingBefore> {
  const row = await db.get<WeighingBefore>('SELECT day, kg, body_fat FROM weighing WHERE day = ?', [day]);
  return row ?? { day, kg: null, body_fat: null };
}

/** La masse grasse de la pesée d'un jour ; null : pas mesurée, ou pas de pesée. */
export const fatOn = async (db: Db, day: string): Promise<number | null> => (await before(db, day)).body_fat;

/** Note une pesée à une date, ou y déplace celle du jour `from`. Sans `body_fat`, elle garde celle qu'elle avait : null l'efface. */
export async function saveWeighing(
  db: Db,
  day: string,
  kg: number,
  { from = day, body_fat }: { from?: string | undefined; body_fat?: number | null | undefined } = {},
): Promise<WeighingBefore[]> {
  const old = [await before(db, day)];
  if (from !== day) old.push(...(await removeWeighing(db, from)));
  await weigh(db, day, kg, body_fat === undefined ? old.at(-1)!.body_fat : body_fat);
  return old;
}

export async function removeWeighing(db: Db, day: string): Promise<WeighingBefore[]> {
  const old = [await before(db, day)];
  await db.run('DELETE FROM weighing WHERE day = ?', [day]);
  return old;
}

export async function restoreWeighings(db: Db, old: readonly WeighingBefore[]): Promise<void> {
  for (const { day, kg, body_fat } of old) {
    if (kg === null) await db.run('DELETE FROM weighing WHERE day = ?', [day]);
    else await weigh(db, day, kg, body_fat);
  }
}
