import { addDays, dayOf, timeOf } from '../core/day.ts';
import { entryName } from '../core/entryName.ts';
import { plural } from '../core/format.ts';
import { copyDay, copyEntries, copyTo, entryView, removeEntries, removeEntry, removeLine, restore, type LineView, type Snapshot } from '../db/journal.ts';
import { toLabel, toParts } from '../db/parts.ts';
import { createRecipe } from '../db/recipes.ts';
import { learnParts, type Learned } from '../off/parts.ts';
import { writeFoods } from './foods.ts';
import { DOUBLE_TAP, ignoreDoubleTap } from './kit/press.ts';
import { write } from './live.ts';
import { push } from './nav.ts';
import { resumePending } from './resume.ts';
import { toast } from './toast.ts';

/** Les gestes du journal communs à l'accueil, à la feuille d'ajout et à l'entrée : chacun écrit, l'annonce, et sait s'annuler. */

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

/** Trois entrées sur deux jours en créent six : l'annonce dit ce qui a été choisi. */
function announce({ created, pending }: { created: readonly number[]; pending: number }, days: number) {
  const n = created.length / days;
  const where = days > 1 ? ` sur ${days} jours` : '';
  const left = pending ? `, ${pending} en attente ${plural(pending, 'laissée')}` : '';
  toast(`${n} ${plural(n, 'entrée')} ${plural(n, 'copiée')}${where}${left}`, forget(created));
}

/** « Copier d'hier » : la veille du jour affiché (J17), sauf ce qui attend son analyse (I16). */
export const copyYesterday = (day: string) =>
  once(`copy ${day}`, async () => {
    ignoreDoubleTap(); // les repas copiés prennent la place du bouton
    announce(await write((db) => copyDay(db, addDays(day, -1), day)), 1);
  });

/** « Copier vers… » : aux mêmes heures, sur chaque jour choisi (J22). */
export const copyInto = (entryIds: readonly number[], days: readonly string[]) =>
  once(`copy ${entryIds} ${days}`, async () => announce(await write((db) => copyTo(db, entryIds, days)), days.length));

/** Les lignes d'une entrée deviennent une recette, qui s'ouvre (R5). Son nom se lit dans la base : à l'écran, celui qu'on vient de taper n'est pas encore revenu. */
export const saveAsRecipe = (entryId: number) =>
  once(`recipe ${entryId}`, async () => {
    const recipeId = await writeFoods(async (db) => createRecipe(db, { name: (await entryView(db, entryId))?.title ?? '', entryId }));
    push({ name: 'recipe', recipeId });
  });

/** « Noter à nouveau » : à aujourd'hui, à l'heure du moment (J18). */
export const noteAgain = (entryId: number) =>
  once(`again ${entryId}`, async () => {
    const now = new Date();
    const time = timeOf(now);
    const { created } = await write((db) => copyEntries(db, [entryId], { day: dayOf(now), time }));
    toast(`Noté aujourd'hui à ${time}.`, forget(created));
  });

/** « Annuler » une suppression. Une analyse ou un code en attente reprend (I12, P8). */
const undo = (before: Snapshot) => async () => {
  ignoreDoubleTap(); // l'annonce s'en va sous le doigt
  await write((db) => restore(db, before));
  if (before.analyses.length || before.lines.some((line) => line.barcode)) resumePending();
};

/** Agit tout de suite ; « Annuler » rétablit à l'identique (J15). */
export const deleteEntry = (entryId: number) =>
  once(`entry ${entryId}`, async () => {
    const before = await write((db) => removeEntry(db, entryId));
    toast('Entrée supprimée', undo(before));
  });

/** « Revenir à l'étiquette » : ses aliments redeviennent le produit, en une ligne (P14). */
export const backToLabel = (entryId: number, foodId: number) =>
  once(`label ${entryId}`, async () => {
    const before = await write((db) => toLabel(db, entryId, foodId));
    toast("Revenu à l'étiquette", undo(before));
  });

/** « Décomposer » : le produit redevient ses aliments (P14). Sa liste se lit au besoin ; 'parts' : c'est fait, sinon rien n'a bougé. */
export const splitPackage = (lineId: number, foodId: number) =>
  once(`split ${lineId}`, async (): Promise<Learned> => {
    const learned = await learnParts(foodId);
    const before = learned === 'parts' ? await write((db) => toParts(db, lineId)) : null;
    if (before) toast('Décomposé en aliments', undo(before));
    return before ? 'parts' : learned === 'parts' ? 'short' : learned;
  });

/** Rend vrai si l'entrée est partie avec sa dernière ligne (J1) : son écran n'a plus rien à montrer. */
export const deleteLine = (line: Pick<LineView, 'id' | 'name'>) =>
  once(`line ${line.id}`, async () => {
    const before = await write((db) => removeLine(db, line.id));
    toast(before.gone ? 'Entrée supprimée' : `${entryName('', [line.name])} supprimé`, undo(before));
    return before.gone;
  });
