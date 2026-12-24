import { dayOf, timeOf } from '../../core/day.ts';
import { addWater, setWater, waterOn } from '../../db/water.ts';
import { addWorkout, removeWorkout, setWorkout, type Workout } from '../../db/workouts.ts';
import { write } from '../live.ts';
import { closeSheet } from '../nav.ts';
import { toast } from '../toast.ts';

/** Les gestes du sport et de l'eau : chacun écrit, l'annonce, et sait s'annuler. */

/** Au jour affiché, à l'heure du moment (S6). */
export async function noteWorkout(day: string, workout: Omit<Workout, 'id' | 'day' | 'time'>): Promise<void> {
  const id = await write((tx) => addWorkout(tx, { ...workout, day, time: timeOf(new Date()) }));
  closeSheet();
  toast('Séance notée', () => write(async (tx) => void (await removeWorkout(tx, id))));
}

/** Le jour et l'heure restent ceux de la séance. */
export async function changeWorkout(id: number, workout: Omit<Workout, 'id' | 'day' | 'time'>): Promise<void> {
  await write((tx) => setWorkout(tx, id, workout));
  closeSheet();
}

export const GLASSES = [25, 33, 50];

/** D'un toucher (S9). « Annuler » ne retire que ce verre. */
export async function noteWater(day: string, cl: number): Promise<void> {
  const ml = cl * 10;
  await write((tx) => addWater(tx, day, ml));
  const where = day === dayOf(new Date()) ? '' : ' ce jour-là';
  toast(`${cl}\u00a0cl d'eau notés${where}`, () =>
    write(async (tx) => setWater(tx, day, Math.max(0, (await waterOn(tx, day)) - ml))),
  );
}
