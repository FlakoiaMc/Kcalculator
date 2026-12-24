import { addWorkout, removeWorkout } from '../../db/workouts.ts';
import { write } from '../live.ts';
import { toast } from '../toast.ts';

const leaving = new Set<number>();

/** Agit tout de suite ; « Annuler » la remet (S7). Le second toucher d'un double toucher ne trouverait plus rien. */
export async function deleteWorkout(id: number): Promise<void> {
  if (leaving.has(id)) return;
  leaving.add(id);
  try {
    const { id: _, ...before } = await write((db) => removeWorkout(db, id));
    toast('Séance supprimée', async () => void (await write((db) => addWorkout(db, before))));
  } finally {
    leaving.delete(id);
  }
}
