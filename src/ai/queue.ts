import type { AiAnalysis } from '../core/ai.ts';
import { keptFrom, tidyLines } from '../core/check.ts';
import type { Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import {
  answeredJobs,
  claimAnalysis,
  failAnalysis,
  fillEntry,
  keptPhotos,
  leaveCheck,
  nextWake,
  postponeAnalysis,
  receiveAnswer,
  recoverAnalyses,
  startCheck,
  type Job,
} from '../db/analysis.ts';
import { foodById } from '../db/foods.ts';
import { entryView } from '../db/journal.ts';
import { readState } from '../db/state.ts';
import { showError } from '../ui/errors.ts';
import { foodsNote, foodsNow } from '../ui/foods.ts';
import { currentDb, refresh, write } from '../ui/live.ts';
import { correctionText, findFoods } from './analyse.ts';
import { AnswerError, readAnalysis } from './answers.ts';
import { checkText } from './check.ts';
import { AiError, aiMessage, ask, type AiAnswer, type AiUsage } from './client.ts';
import { AI_USE, aiUseFrom } from './options.ts';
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
interface Paid {
  demand: string;
  answer: AiAnswer;
}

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
  let offline = false;
  for (const job of await answeredJobs(db)) if (!(await finish(job, foods, tools))) offline = true;
  if (offline) return true;
  for (let job; (job = await claimAnalysis(db, tools.now())); ) {
    refresh();
    if (!(await send(job, tools))) return true;
    for (const answered of await answeredJobs(db)) if (answered.id === job.id && !(await finish(answered, foods, tools))) return true;
  }
  return false;
}

/** La réponse à une demande, déjà payée ou non. */
async function askOnce(job: Job, usage: AiUsage, text: string, photo: Blob | undefined, tools: Tools): Promise<Paid> {
  const demand = JSON.stringify([usage, job.photo_file, text]);
  return { demand, answer: paid.get(demand) ?? (await tools.ask(usage, { ...(text && { text }), ...(photo && { photo }) })) };
}

/** Range une réponse. Rend faux si plus personne ne l'attend : elle se garde au cas où l'entrée reviendrait. */
async function receive(job: Job, { demand, answer }: Paid, checked = false): Promise<boolean> {
  const kept = await write((tx) => receiveAnswer(tx, job.id, answer, checked));
  if (kept) paid.delete(demand);
  else paid.set(demand, answer);
  return kept;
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
    await receive(job, await askOnce(job, photo ? 'photo' : 'text', text, photo, tools));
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

/** Une réponse contrôlée, et l'aliment de chacune de ses lignes. */
interface Reading {
  answer: AiAnalysis;
  foodIds: (number | null)[];
}
type Foods = readonly Prepared<FoodItem>[];

const usable = ({ statut, lignes }: AiAnalysis) => statut === 'ok' && lignes.length > 0;
/** Des lignes toutes sans poids ne remplissent rien. */
const fills = (job: Job, answer: AiAnalysis) => usable(answer) && (job.kind !== 'photo' || tidyLines(answer.lignes, []).length > 0);

/** De la réponse aux lignes. Une correction s'arrête au contrôle : ses différences attendent l'accord (I14). Rend faux sans réseau. */
async function finish(job: Job, foods: Foods, tools: Tools): Promise<boolean> {
  let answer: AiAnalysis;
  try {
    answer = readAnalysis(JSON.parse(job.response ?? 'null'));
  } catch (error) {
    await write((tx) => failAnalysis(tx, job.id, aiMessage(error)));
    return true;
  }
  if (!fills(job, answer)) {
    await write((tx) => failAnalysis(tx, job.id, answer.message || 'Aucun aliment trouvé.'));
    return true;
  }
  if (job.kind === 'correction') return true;
  let reading: Reading = { answer, foodIds: await findFoods(currentDb(), answer, foods, tools.ask) };
  if (job.kind === 'photo' && !job.checked && aiUseFrom(await readState(currentDb(), AI_USE)).check) {
    const second = await check(job, reading, foods, tools);
    if (second === 'offline') return false;
    reading = second ?? reading;
  }
  const { answer: last, foodIds } = reading;
  await write((tx) => fillEntry(tx, job.id, last, foodIds));
  return true;
}

/** La seconde lecture d'une photo (I18). undefined : elle n'a rien donné, la première sert. 'offline' : elle attendra. */
async function check(job: Job, first: Reading, foods: Foods, tools: Tools): Promise<Reading | 'offline' | undefined> {
  const db = currentDb();
  const photo = await tools.loadPhoto(job.photo_file ?? '');
  if (!photo || !(await write((tx) => startCheck(tx, job.id, tools.now())))) return undefined;
  let answer: AiAnalysis;
  try {
    const names = await Promise.all(first.foodIds.map(async (id) => (id === null ? null : ((await foodById(db, id))?.food.name ?? null))));
    const second = await askOnce(job, 'check', checkText(first.answer, names, job.input_text), photo, tools);
    answer = readAnalysis(second.answer.json);
    if (!fills(job, answer)) {
      await write((tx) => leaveCheck(tx, job.id, null));
      return undefined;
    }
    if (!(await receive(job, second, true))) return undefined; // plus personne ne l'attend : rien ne se remplira
  } catch (error) {
    const offline = error instanceof AiError && error.reason === 'offline';
    await write((tx) => leaveCheck(tx, job.id, offline ? aiMessage(error) : null));
    if (!(error instanceof AiError) && !(error instanceof AnswerError)) showError(error); // l'imprévu
    return offline ? 'offline' : undefined;
  }
  return { answer: { ...answer, nom_entree: answer.nom_entree || first.answer.nom_entree }, foodIds: await foodsAgain(first, answer, foods, tools) };
}

/** Une ligne gardée garde son aliment ; les nouvelles et les renommées se cherchent dans la base. */
async function foodsAgain(first: Reading, answer: AiAnalysis, foods: Foods, tools: Tools): Promise<(number | null)[]> {
  const kept = keptFrom(first.answer.lignes, answer.lignes);
  const fresh = answer.lignes.filter((_, i) => kept[i] === null);
  const found = fresh.length ? await findFoods(currentDb(), { ...answer, lignes: fresh }, foods, tools.ask) : [];
  return kept.map((rank) => (rank === null ? found.shift() : first.foodIds[rank]) ?? null);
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
