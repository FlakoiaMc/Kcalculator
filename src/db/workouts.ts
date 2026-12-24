import type { Db } from './db.ts';

/** Une séance notée, ses calories nettes figées (S6). `activity_id` null : calories tapées à la main. */
export interface Workout {
  id: number;
  day: string;
  time: string;
  activity_id: string | null;
  name: string;
  minutes: number | null;
  met: number | null;
  net_kcal: number;
}

type NewWorkout = Omit<Workout, 'id'>;

const FIELDS = ['day', 'time', 'activity_id', 'name', 'minutes', 'met', 'net_kcal'] as const;
const COLUMNS = `id, ${FIELDS.join(', ')}`;

/** Les séances du jour, dans l'ordre des heures. */
export async function workoutsOn(db: Db, day: string): Promise<Workout[]> {
  return db.all<Workout>(`SELECT ${COLUMNS} FROM workout WHERE day = ? ORDER BY time, id`, [day]);
}

export async function addWorkout(db: Db, workout: NewWorkout): Promise<number> {
  const { lastId } = await db.run(
    `INSERT INTO workout (${FIELDS.join(', ')}) VALUES (${FIELDS.map(() => '?').join(', ')})`,
    FIELDS.map((field) => workout[field]),
  );
  return lastId;
}

export async function setWorkout(db: Db, id: number, patch: Partial<NewWorkout>): Promise<void> {
  const fields = FIELDS.filter((field) => patch[field] !== undefined);
  if (!fields.length) return;
  const { changes } = await db.run(`UPDATE workout SET ${fields.map((field) => `${field} = ?`).join(', ')} WHERE id = ?`, [
    ...fields.map((field) => patch[field]!),
    id,
  ]);
  if (!changes) throw new Error(`Séance introuvable : ${id}`);
}

/** Rend la séance, pour « Annuler » : addWorkout la remet. */
export async function removeWorkout(db: Db, id: number): Promise<Workout> {
  return db.tx(async (tx) => {
    const workout = await tx.get<Workout>(`SELECT ${COLUMNS} FROM workout WHERE id = ?`, [id]);
    if (!workout) throw new Error(`Séance introuvable : ${id}`);
    await tx.run('DELETE FROM workout WHERE id = ?', [id]);
    return workout;
  });
}

/** Activités déjà notées, la dernière d'abord, avec leur dernière durée (S6). */
export async function recentActivities(db: Db): Promise<{ activity_id: string; minutes: number }[]> {
  return db.all<{ activity_id: string; minutes: number }>(
    `SELECT activity_id, minutes FROM workout
     WHERE id IN (SELECT MAX(id) FROM workout WHERE activity_id IS NOT NULL AND minutes IS NOT NULL GROUP BY activity_id)
     ORDER BY id DESC`,
  );
}
