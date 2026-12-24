import { reducePhoto } from '../../ai/image.ts';
import { savePhoto } from '../../ai/photos.ts';
import { dayOf } from '../../core/day.ts';
import { readBodyPhotos, type BodyPhoto } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { weighings } from '../../db/progress.ts';
import { readState, writeState } from '../../db/state.ts';
import { showError } from '../errors.ts';
import { write } from '../live.ts';
import { toast } from '../toast.ts';
import { insertPhoto, movePhoto, nearestKg, removePhoto } from './list.ts';

/** app_state : « Masquer le poids », gardé d'une fois sur l'autre. */
const HIDE_KG = 'body.photos.hideKg';

export interface ShownPhoto extends BodyPhoto {
  /** null : aucune pesée proche, ou poids masqué. */
  kg: number | null;
}

export async function readShown(db: Db): Promise<{ hidden: boolean; photos: ShownPhoto[] }> {
  const hidden = (await readState<boolean>(db, HIDE_KG)) ?? false;
  const weights = hidden ? [] : await weighings(db);
  const photos = await readBodyPhotos(db);
  return { hidden, photos: photos.map((photo) => ({ ...photo, kg: nearestKg(weights, photo.day) })) };
}

export const hideKg = (hidden: boolean) => write((tx) => writeState(tx, HIDE_KG, hidden));

/** À la date d'aujourd'hui, qui se change ensuite. Rend son nom ; undefined si elle ne s'ouvre pas. */
export async function addBodyPhoto(picked: File): Promise<string | undefined> {
  let reduced: Blob;
  try {
    reduced = await reducePhoto(picked);
  } catch {
    toast("Cette image ne s'ouvre pas. Choisis-en une autre.");
    return undefined;
  }
  try {
    // L'image d'abord : l'appli tuée entre les deux laisse au pire une image orpheline (D12).
    const file = await savePhoto(reduced);
    await write((tx) => insertPhoto(tx, { day: dayOf(new Date()), file }));
    return file;
  } catch (error) {
    showError(error);
    return undefined;
  }
}

export const datePhoto = (file: string, day: string) => write((tx) => movePhoto(tx, file, day));

export async function deletePhoto({ day, file }: BodyPhoto): Promise<void> {
  await write((tx) => removePhoto(tx, file));
  toast('Photo supprimée.', () => write((tx) => insertPhoto(tx, { day, file })));
}
