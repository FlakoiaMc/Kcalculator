import { reducePhoto } from '../../ai/image.ts';
import { savePhoto } from '../../ai/photos.ts';
import { runAnalyses } from '../../ai/queue.ts';
import { requestAnalysis } from '../../db/analysis.ts';
import { notePhrase, readLines } from '../../db/phrase.ts';
import { showError } from '../errors.ts';
import { foodsNote, foodsNow } from '../foods.ts';
import { ignoreDoubleTap } from '../kit/press.ts';
import { libraryNow, readLibrary } from '../library.ts';
import { write } from '../live.ts';
import { addLayer, goTab, moment, push } from '../nav.ts';
import { toast } from '../toast.ts';
import { knownDishes } from './dishes.ts';

/** La feuille d'où part la demande ; fermée entre-temps, l'écran où l'on est allé ne bouge pas. */
const sheetNow = () => addLayer()?.id;

let busy = false;

/** Une demande à la fois : un double toucher n'en fait pas deux. */
async function request(job: () => Promise<Parameters<typeof requestAnalysis>[1] | undefined>): Promise<void> {
  if (busy) return;
  busy = true;
  const sheet = sheetNow();
  try {
    const asked = await job();
    if (!asked) return;
    await write((tx) => requestAnalysis(tx, asked));
    runAnalyses();
    if (sheetNow() === sheet) goTab('home');
  } catch (error) {
    showError(error);
  } finally {
    busy = false;
  }
}

/** « Détailler avec Claude » (I4). */
export const analyseText = (text: string) => request(async () => ({ ...moment(), name: text, text }));

/**
 * Sans Claude (A16) : un plat dont l'appli a la composition entre avec ses aliments ; le reste vient de la recherche, si la correspondance est
 * sûre. L'entrée s'ouvre pour relire. Rien ne part.
 */
export async function readPhrase(text: string): Promise<void> {
  if (busy) return;
  if (foodsNote()) return toast(foodsNote()); // sans la base, tout serait introuvable
  busy = true;
  const sheet = sheetNow();
  const when = moment();
  try {
    await readLibrary(); // déjà lue, le plus souvent, depuis que la feuille est ouverte
    const lines = readLines(text, foodsNow() ?? [], knownDishes(libraryNow()));
    if (!lines.length) return toast('Aucun aliment dans cette phrase.');
    // Un échec, write() l'a déjà montré ; la phrase reste dans son champ.
    const entryId = await write((tx) => notePhrase(tx, when, lines)).catch(() => undefined);
    if (entryId === undefined || sheetNow() !== sheet) return;
    ignoreDoubleTap(); // « C'est bon » vient sous le doigt
    goTab('home');
    push({ name: 'entry', entryId });
  } finally {
    busy = false;
  }
}

/** Une photo (I5) ; `note` : le texte déjà tapé. L'IA nomme l'entrée : une note n'est pas un nom. */
export const analysePhoto = (file: File, note: string) =>
  request(async () => {
    const when = moment();
    let reduced: Blob;
    try {
      reduced = await reducePhoto(file);
    } catch {
      toast("Cette image ne s'ouvre pas. Choisis-en une autre.");
      return undefined;
    }
    // La photo d'abord : l'appli tuée entre les deux laisse au pire une image orpheline (D12).
    return { ...when, name: '', ...(note && { text: note }), photo: await savePhoto(reduced) };
  });
