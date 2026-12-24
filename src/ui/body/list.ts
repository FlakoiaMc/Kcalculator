import { daysBetween } from '../../core/day.ts';
import { BODY_PHOTOS, readBodyPhotos, type BodyPhoto } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { writeState } from '../../db/state.ts';

/** Au-delà, une pesée ne dit plus rien du corps qu'on voit. */
const NEAR = 7;

/** Le poids de la pesée la plus proche ; à égale distance, celle d'avant. `list` : la plus ancienne d'abord. */
export function nearestKg(list: readonly { day: string; kg: number }[], day: string): number | null {
  let best: { gap: number; kg: number } | null = null;
  for (const weighing of list) {
    const gap = Math.abs(daysBetween(weighing.day, day));
    if (gap <= NEAR && (!best || gap < best.gap)) best = { gap, kg: weighing.kg };
  }
  return best?.kg ?? null;
}

const save = (tx: Db, photos: readonly BodyPhoto[]) =>
  writeState(tx, BODY_PHOTOS, photos.toSorted((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)));

export const insertPhoto = async (tx: Db, photo: BodyPhoto) => save(tx, [...(await readBodyPhotos(tx)), photo]);

export const movePhoto = async (tx: Db, file: string, day: string) =>
  save(tx, (await readBodyPhotos(tx)).map((photo) => (photo.file === file ? { ...photo, day } : photo)));

/** Son image s'efface au lancement suivant, avec celles que rien ne cite : « Annuler » la retrouve (D12). */
export const removePhoto = async (tx: Db, file: string) =>
  save(tx, (await readBodyPhotos(tx)).filter((photo) => photo.file !== file));

export type Side = 'left' | 'right';
export type Picked = Partial<Record<Side, string>>;

/** Les deux photos face à face : celles choisies, sinon les extrêmes. Une seule photo se met à droite. */
export function pairOf(photos: readonly BodyPhoto[], picked: Picked): Record<Side, BodyPhoto | undefined> {
  const find = (side: Side) => photos.find(({ file }) => file === picked[side]);
  const right = find('right') ?? photos.findLast(({ file }) => file !== find('left')?.file) ?? photos.at(-1);
  const left = [find('left'), ...photos].find((photo) => photo && photo.file !== right?.file);
  return { left, right };
}
