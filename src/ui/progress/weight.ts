import { removeWeighing, restoreWeighings, saveWeighing, setGoalWeight, type WeighingBefore } from '../../db/body.ts';
import { write } from '../live.ts';
import { toast } from '../toast.ts';
import { fmtKg } from './words.ts';

export const setGoal = (kg: number | null) => write((tx) => setGoalWeight(tx, kg));

const undo = (old: readonly WeighingBefore[]) => () => write((tx) => restoreWeighings(tx, old));

/** Une pesée, à ce jour ; `from` : le jour de celle qu'on corrige. « Annuler » rend ce qu'elle remplace (S1). */
export async function saveKg(day: string, kg: number, from?: string): Promise<void> {
  const old = await write((tx) => saveWeighing(tx, day, kg, from));
  toast(`${fmtKg(kg)} notés.`, undo(old));
}

export async function removeKg(day: string): Promise<void> {
  const old = await write((tx) => removeWeighing(tx, day));
  toast('Pesée supprimée.', undo(old));
}
