import type { AiAnalysis } from '../core/ai.ts';
import type { Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import {
  answeredJobs,
  claimAnalysis,
  failAnalysis,
  fillEntry,
  keptPhotos,
  nextWake,
  postponeAnalysis,
  receiveAnswer,
  recoverAnalyses,
  type Job,
} from '../db/analysis.ts';
import { entryView } from '../db/journal.ts';
import { showError } from '../ui/errors.ts';
import { foodsNote, foodsNow } from '../ui/foods.ts';
import { currentDb, refresh, write } from '../ui/live.ts';
import { correctionText, findFoods } from './analyse.ts';
import { readAnalysis } from './answers.ts';
import { AiError, aiMessage, ask, type AiAnswer } from './client.ts';
import { loadPhoto, sweepPhotos } from './photos.ts';

/** Ce que la file prend au dehors, remplacé dans ses essais. */
export interface Tools {
  ask: typeof ask;
  loadPhoto: typeof loadPhoto;
  foods: () => Promise<readonly Prepared<FoodItem>[]>;
  now: () => string;
}

const TOOLS: Tools = { ask, loadPhoto, foods: foodsReady, now: () => new Date().toISOString() };

/** Un réseau qui se dit présent ne prévient pas quand il revient. */
const OFFLINE_RETRY = 30_000;
const [BUSY_RETRY, LONGEST_RETRY] = [60, 900]; // secondes

/** Réponses arrivées pour une entrée supprimée entre-temps : « Annuler » la rend, et la même demande n'est pas repayée. */
const paid = new Map<string, AiAnswer>();

/** Le passage en cours. */
let working: Promise<boolean> | undefined;
let woken = false;

/** Un passage de la file, une analyse à la fois (I12). Rend vrai si le réseau l'a arrêtée. */
export async function workQueue(tools: Tools = TOOLS): Promise<boolean> {
  if (working) {
    woken = true;
    return false;
  }
  working = passes(tools);
  return working;
}

async function passes(tools: Tools): Promise<boolean> {
  try {
    let offline: boolean;
    do {
      woken = false;
      offline = await pass(tools);
    } while (woken);
    return offline;
  } finally {
    working = undefined;
  }
}

/** La fin du passage en cours, sans le réveiller. Un échec est dit par celui qui l'a lancé. */
export const queueAtRest = async (): Promise<void> => void (await working?.catch(() => undefined));

async function pass(tools: Tools): Promise<boolean> {
  const db = currentDb();
  const foods = await tools.foods();
  await recoverAnalyses(db, tools.now());
  // Tuée entre la réponse et les lignes, une analyse finit d'abord, sans nouvel appel.
  for (const job of await answeredJobs(db)) await finish(job, foods, tools);
  for (let job; (job = await claimAnalysis(db, tools.now())); ) {
    refresh();
    if (!(await send(job, tools))) return true;
    for (const answered of await answeredJobs(db)) if (answered.id === job.id) await finish(answered, foods, tools);
  }
  return false;
}

/** L'appel, puis sa réponse brute rangée aussitôt (I13). Rend faux sans réseau : la suite attendra aussi. */
async function send(job: Job, tools: Tools): Promise<boolean> {
  try {
    const photo = job.kind === 'photo' ? await tools.loadPhoto(job.photo_file ?? '') : undefined;
    if (job.kind === 'photo' && !photo) {
      await write((tx) => failAnalysis(tx, job.id, "La photo n'est plus sur cet iPhone."));
      return true;
    }
    const text = job.kind === 'correction' ? correctionText((await entryView(currentDb(), job.entry_id))?.lines ?? [], job.input_text) : job.input_text;
    const demand = JSON.stringify([job.photo_file, text]);
    const answer = paid.get(demand) ?? (await tools.ask(photo ? 'photo' : 'text', { ...(text && { text }), ...(photo && { photo }) }));
    if (await write((tx) => receiveAnswer(tx, job.id, answer))) paid.delete(demand);
    else paid.set(demand, answer);
    return true;
  } catch (error) {
    const reason = error instanceof AiError ? error.reason : undefined;
    const message = aiMessage(error);
    if (reason === 'offline') {
      await write((tx) => postponeAnalysis(tx, job.id, { error: message, next: null, counted: false }));
      return false;
    }
    if (reason === 'busy') {
      const seconds = (error as AiError).retryIn ?? Math.min(BUSY_RETRY * 2 ** (job.attempts - 1), LONGEST_RETRY);
      const next = new Date(Date.parse(tools.now()) + seconds * 1000).toISOString();
      await write((tx) => postponeAnalysis(tx, job.id, { error: message, next, counted: true }));
      return true;
    }
    await write((tx) => failAnalysis(tx, job.id, message));
    if (!reason) showError(error); // l'imprévu
    return true;
  }
}

/** De la réponse aux lignes. Une correction s'arrête au contrôle : ses différences attendent l'accord (I14). */
async function finish(job: Job, foods: readonly Prepared<FoodItem>[], tools: Tools): Promise<void> {
  let answer: AiAnalysis;
  try {
    answer = readAnalysis(JSON.parse(job.response ?? 'null'));
  } catch (error) {
    return write((tx) => failAnalysis(tx, job.id, aiMessage(error)));
  }
  if (answer.statut !== 'ok' || !answer.lignes.length)
    return write((tx) => failAnalysis(tx, job.id, answer.message || 'Aucun aliment trouvé.'));
  if (job.kind === 'correction') return;
  const foodIds = await findFoods(currentDb(), answer, foods, tools.ask);
  await write((tx) => fillEntry(tx, job.id, answer, foodIds));
}

/** L'index de recherche, table Ciqual comprise : sans elle, une ligne perdrait son aliment pour toujours. */
async function foodsReady(): Promise<readonly Prepared<FoodItem>[]> {
  for (;;) {
    const foods = foodsNow();
    if (foods && !foodsNote()) return foods;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

// ------------------------------------------------------------- Réveils

let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function wake(): Promise<void> {
  clearTimeout(timer);
  try {
    const offline = await workQueue();
    const next = await nextWake(currentDb());
    const waits = [...(offline ? [OFFLINE_RETRY] : []), ...(next === null ? [] : [Math.max(next - Date.now(), 1000)])];
    clearTimeout(timer);
    if (waits.length) timer = setTimeout(() => void wake(), Math.min(...waits));
  } catch (error) {
    showError(error);
  }
}

/** Reprend les analyses en attente au lancement, au retour du réseau et au premier plan (I12). Appelée une fois par App.tsx. */
export function startAnalyses(): void {
  if (started) return; // en développement, React lance l'appli deux fois
  started = true;
  window.addEventListener('online', runAnalyses);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && runAnalyses());
  runAnalyses();
  // D12. Un ménage raté ne gêne personne : il reprendra au prochain lancement.
  keptPhotos(currentDb()).then(sweepPhotos).catch(() => undefined);
}

/** Une demande vient d'être écrite, qu'elle parte tout de suite. */
export function runAnalyses(): void {
  void wake();
}
