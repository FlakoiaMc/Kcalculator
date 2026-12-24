import { addDays, dayOf, timeOf } from '../core/day.ts';
import { entryName } from '../core/entryName.ts';
import { plural } from '../core/format.ts';
import { copyDay, copyEntries, removeEntries, removeEntry, removeLine, restore, type LineView } from '../db/journal.ts';
import { write } from './live.ts';
import { toast } from './toast.ts';

/** Les gestes du journal communs à l'accueil, à la feuille d'ajout et à l'entrée : chacun écrit, l'annonce, et sait s'annuler. */

const DOUBLE_TAP = 400;
const recent = new Set<string>();

/** Le second toucher d'un double toucher ne compte pas : « Copier d'hier » copierait deux fois. */
async function once<T>(gesture: string, job: () => Promise<T>): Promise<T | undefined> {
  if (recent.has(gesture)) return undefined;
  recent.add(gesture);
  try {
    return await job();
  } finally {
    setTimeout(() => recent.delete(gesture), DOUBLE_TAP);
  }
}

const forget = (ids: readonly number[]) => () => write((db) => removeEntries(db, ids));

/** « Copier d'hier » : la veille du jour affiché (J17), sauf ce qui attend son analyse (I16). */
export const copyYesterday = (day: string) =>
  once(`copy ${day}`, async () => {
    const { created, pending } = await write((db) => copyDay(db, addDays(day, -1), day));
    const { length } = created;
    const left = pending ? `, ${pending} en attente ${plural(pending, 'laissée')}` : '';
    toast(`${length} ${plural(length, 'entrée')} ${plural(length, 'copiée')}${left}`, forget(created));
  });

/** « Noter à nouveau » : à aujourd'hui, à l'heure du moment (J18). */
export const noteAgain = (entryId: number) =>
  once(`again ${entryId}`, async () => {
    const now = new Date();
    const time = timeOf(now);
    const { created } = await write((db) => copyEntries(db, [entryId], { day: dayOf(now), time }));
    toast(`Noté aujourd'hui à ${time}.`, forget(created));
  });

/** Agit tout de suite ; « Annuler » rétablit à l'identique (J15). */
export const deleteEntry = (entryId: number) =>
  once(`entry ${entryId}`, async () => {
    const before = await write((db) => removeEntry(db, entryId));
    toast('Entrée supprimée', () => write((db) => restore(db, before)));
  });

/** Rend vrai si l'entrée est partie avec sa dernière ligne (J1) : son écran n'a plus rien à montrer. */
export const deleteLine = (line: Pick<LineView, 'id' | 'name'>) =>
  once(`line ${line.id}`, async () => {
    const before = await write((db) => removeLine(db, line.id));
    toast(before.gone ? 'Entrée supprimée' : `${entryName('', [line.name])} supprimé`, () => write((db) => restore(db, before)));
    return before.gone;
  });
