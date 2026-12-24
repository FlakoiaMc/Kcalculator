import { lastWeighing, weigh } from '../../db/body.ts';
import { clearState, writeState } from '../../db/state.ts';
import { write } from '../live.ts';
import { toast } from '../toast.ts';
import { fmtKg } from './words.ts';

/** app_state : le poids visé, en kg (S2). */
export const GOAL = 'weight.goal';

export const setGoal = (kg: number | null) =>
  write((tx) => (kg === null ? clearState(tx, GOAL) : writeState(tx, GOAL, kg)));

/** La pesée du jour. « Annuler » rend l'ancienne, ou aucune s'il n'y en avait pas (S1). */
export async function weighToday(day: string, kg: number): Promise<void> {
  const before = await write(async (tx) => {
    const last = await lastWeighing(tx, day);
    await weigh(tx, day, kg);
    return last?.day === day ? last.kg : null;
  });
  toast(`${fmtKg(kg)} notés.`, () =>
    write(async (tx) => {
      if (before === null) await tx.run('DELETE FROM weighing WHERE day = ?', [day]);
      else await weigh(tx, day, before);
    }),
  );
}
