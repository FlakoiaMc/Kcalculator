import { reducePhoto } from '../../ai/image.ts';
import { savePhoto } from '../../ai/photos.ts';
import { runAnalyses } from '../../ai/queue.ts';
import { timeOf } from '../../core/day.ts';
import { knownIn, parsePhrase } from '../../core/phrase.ts';
import { search } from '../../core/search.ts';
import { requestAnalysis } from '../../db/analysis.ts';
import { notePhrase } from '../../db/phrase.ts';
import { showError } from '../errors.ts';
import { foodsNote, foodsNow } from '../foods.ts';
import { write } from '../live.ts';
import { goTab, push, useNav } from '../nav.ts';
import { toast } from '../toast.ts';

/** Au jour affiché, à l'heure du geste. */
const moment = () => ({ day: useNav.getState().day, time: timeOf(new Date()) });
/** La feuille d'où part la demande ; fermée entre-temps, l'écran où l'on est allé ne bouge pas. */
const sheetNow = () => useNav.getState().layers.findLast((layer) => layer.kind === 'sheet' && layer.sheet.name === 'add')?.id;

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

/** « Détailler avec l'IA » (I4). */
export const analyseText = (text: string) => request(async () => ({ ...moment(), name: text, text }));

/** Sans Claude (A16) : chaque aliment vient de la recherche si la correspondance est sûre, et l'entrée s'ouvre pour relire. Rien ne part. */
export async function readPhrase(text: string): Promise<void> {
  if (busy) return;
  const foods = foodsNow() ?? [];
  if (foodsNote()) return toast(foodsNote()); // sans la base, tout serait introuvable
  const said = parsePhrase(text, knownIn(foods));
  if (!said.length) return toast('Aucun aliment dans cette phrase.');
  busy = true;
  const sheet = sheetNow();
  try {
    const lines = said.map((one) => ({ said: one, foodId: search(one.name, foods, 1)[0]?.item.id ?? null }));
    const entryId = await write((tx) => notePhrase(tx, moment(), lines));
    if (sheetNow() !== sheet) return;
    goTab('home');
    push({ name: 'entry', entryId });
  } catch {
    // write() a déjà montré l'erreur ; la phrase reste dans son champ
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
