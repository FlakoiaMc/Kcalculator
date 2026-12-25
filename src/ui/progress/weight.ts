import type { Measure } from '../../core/trends.ts';
import { chooseGoal, removeWeighing, restoreWeighings, saveWeighing, setGoalFat, setGoalWeight, type WeighingBefore } from '../../db/body.ts';
import { write } from '../live.ts';
import { toast } from '../toast.ts';
import { fmtFat } from './body/measure.ts';
import { fmtKg } from './words.ts';

const SET = { kg: setGoalWeight, body_fat: setGoalFat };
export const setGoal = (measure: Measure, value: number | null) => write((tx) => SET[measure](tx, value));
/** L'objectif se dit en kilos ou en masse grasse ; l'autre garde sa valeur (S25). */
export const aimAt = (measure: Measure) => write((tx) => chooseGoal(tx, measure));

const undo = (old: readonly WeighingBefore[]) => () => write((tx) => restoreWeighings(tx, old));

interface Saved {
  /** Le jour de la pesée qu'on corrige. */
  from?: string | undefined;
  /** En % ; null : effacée ; absente : pas touchée (S25). */
  body_fat?: number | null | undefined;
}

/** Une pesée, à ce jour. « Annuler » rend ce qu'elle remplace (S1). */
export async function saveKg(day: string, kg: number, { from, body_fat }: Saved = {}): Promise<void> {
  const old = await write((tx) => saveWeighing(tx, day, kg, { from, body_fat }));
  toast(`${fmtKg(kg)}${body_fat ? ` et ${fmtFat(body_fat)}` : ''} notés.`, undo(old));
}

export async function removeKg(day: string): Promise<void> {
  const old = await write((tx) => removeWeighing(tx, day));
  toast('Pesée supprimée.', undo(old));
}
