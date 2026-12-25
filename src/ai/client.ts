import { readState } from '../db/state.ts';
import { currentDb } from '../ui/live.ts';
import { CHECK } from './check.ts';
import { ANALYSIS, CHOICE, FRIDGE, LABEL, LINK, TRANSLATION } from './contract.ts';
import { readKey } from './key.ts';

/** Tout appel à Claude passe par ici (I2). Les relances du tableau d'erreurs y sont faites, sauf l'attente du réseau. */
export type AiUsage = 'photo' | 'check' | 'text' | 'choice' | 'label' | 'fridge' | 'translation' | 'link';

export type AiReason =
  | 'offline' // pas de réseau, appli passée derrière ou appel annulé : ne compte pas comme un essai
  | 'no_key'
  | 'key_refused'
  | 'blocked' // la clé est bonne, l'organisation interdit les pages web ou demande un espace de travail
  | 'no_credit'
  | 'busy' // relances épuisées : à reprendre plus tard
  | 'refused'
  | 'bad_answer';

const FAILED = "L'analyse n'a pas abouti.";
const PHRASES: Record<AiReason, string> = {
  offline: 'Pas de réseau.',
  no_key: 'Ajoute ta clé Claude dans Réglages.',
  key_refused: 'Clé refusée.',
  blocked: "Cette clé n'a pas le droit d'appeler Claude.",
  no_credit: 'Crédit épuisé ou plafond atteint.',
  busy: 'Claude ne répond pas pour le moment. Réessaie plus tard.',
  refused: FAILED,
  bad_answer: FAILED,
};

/** Son message est une phrase à montrer. Rien n'y vient du serveur ni du navigateur : ils pourraient citer la clé (I1). */
export class AiError extends Error {
  reason: AiReason;
  /** Secondes à attendre avant de reprendre, si le serveur l'a dit. */
  retryIn: number | undefined;
  constructor(reason: AiReason, message: string = PHRASES[reason], retryIn?: number) {
    super(message);
    this.reason = reason;
    this.retryIn = retryIn;
  }
}

/** La phrase à montrer pour cette erreur. */
export const aiMessage = (error: unknown): string => (error instanceof AiError ? error.message : FAILED);

export interface AiAnswer {
  /** Le JSON rendu, pas encore contrôlé : readAnalysis, readChoice, readLabel, readFridge, readSteps ou readLink s'en chargent. */
  json: unknown;
  model: string;
  /** Pourquoi web_fetch n'a pas lu la page (I22) : « url_not_allowed », « url_not_accessible »… */
  unread?: string;
}

// ------------------------------------------------------------------ Modèles

export const MODELS = { 'claude-opus-5-6': 'Opus 5.6', 'claude-sonnet-5-6': 'Sonnet 5.6', 'claude-haiku-5-5': 'Haiku 5.5' } as const;
export type Model = keyof typeof MODELS;
/** Deux réglages pour huit usages (I2) : « Photo, frigo et étiquette », relecture comprise, et « Texte, traduction et lien », avec le choix dans la base. */
export type AiModels = Record<'photo' | 'text', Model>;

/** app_state 'ai.model'. Ce qui manque, ou n'est pas connu, prend le modèle du PRD. */
export function modelsFrom(stored: Partial<Record<keyof AiModels, string>> | undefined): AiModels {
  const known = (model: string | undefined, usual: Model) => (model && Object.hasOwn(MODELS, model) ? (model as Model) : usual);
  return { photo: known(stored?.photo, 'claude-sonnet-5-6'), text: known(stored?.text, 'claude-haiku-5-5') };
}

const CONTRACTS = {
  ...{ photo: ANALYSIS, check: CHECK, text: ANALYSIS, choice: CHOICE, label: LABEL },
  ...{ fridge: FRIDGE, translation: TRANSLATION, link: LINK },
};
/** Seul un lien va chercher une page : une fois, et pas plus qu'une longue recette (I22). */
const WEB_FETCH = { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 1, max_content_tokens: 30_000 };
/** Une photo demande de regarder et de peser : elle a droit à plus de réflexion, donc à plus de place et de temps. */
const EFFORT = {
  ...{ photo: 'medium', check: 'medium', text: 'low', choice: 'low', label: 'low' },
  ...{ fridge: 'medium', translation: 'low', link: 'low' },
} as const;
/** Les attentes avant chaque relance, en secondes. La relecture n'en a qu'une : la première lecture, déjà là, attend derrière elle (I18). */
const USUAL_DELAYS = [5, 20];
const CHECK_DELAYS = [5];
/** Ces deux appels ont un repli : rien à temps, on s'en passe (I7, I18). */
const hasFallback = (usage: AiUsage) => usage === 'check' || usage === 'choice';
const usesPhotoModel = (usage: AiUsage) => ['photo', 'check', 'label', 'fridge'].includes(usage);

// ------------------------------------------------------------------ Dépense

/** Ce qu'un appel a consommé, relances comprises : Anthropic facture aussi une réponse coupée ou refusée. */
export interface Spent {
  purpose: AiUsage | 'key';
  model: string;
  input: number;
  output: number;
}
let onSpent: (spent: Spent) => void = () => {};
/** À appeler une fois au lancement : src/ui/spending.ts en tient le compte. */
export const trackSpending = (listener: (spent: Spent) => void): void => void (onSpent = listener);

function spent(purpose: Spent['purpose'], asked: string, message: any): void {
  const { input_tokens = 0, cache_creation_input_tokens = 0, cache_read_input_tokens = 0, output_tokens = 0 } = message?.usage ?? {};
  const input = Number(input_tokens) + Number(cache_creation_input_tokens) + Number(cache_read_input_tokens);
  if (input || output_tokens) onSpent({ purpose, model: String(message.model ?? asked), input, output: Number(output_tokens) });
}

// ------------------------------------------------------------------ Un appel

const TIMEOUT = 60_000;
const PHOTO_TIMEOUT = 120_000;
/** Un serveur qui demande plus, en secondes, renvoie l'attente à l'appelant. */
const LONGEST_WAIT = 60;
const CHECK_LONGEST_WAIT = 10;

/** `json` : undefined si la réponse n'en est pas. 'timeout' : rien à temps. */
type Received = { status: number; headers: Headers; json: any } | 'timeout';

async function post(key: string, body: object, stop: AbortSignal, timeout = TIMEOUT): Promise<Received> {
  if (stop.aborted) throw new AiError('offline');
  const abort = new AbortController();
  const cut = () => abort.abort();
  let late = false;
  const timer = setTimeout(() => ((late = true), cut()), timeout);
  stop.addEventListener('abort', cut);
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2026-10-21',
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
    const text = await response.text(); // coupée en route, la réponse lève aussi
    return { status: response.status, headers: response.headers, json: parse(text) };
  } catch {
    if (late && !stop.aborted) return 'timeout';
    throw new AiError('offline');
  } finally {
    clearTimeout(timer);
    stop.removeEventListener('abort', cut);
  }
}

function parse(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Le tableau d'erreurs. Rend l'erreur, et si une relance peut la lever. */
function failure(response: Exclude<Received, 'timeout'>): { error: AiError; retry: boolean } {
  const { status, headers, json } = response;
  const message = String(json?.error?.message ?? '');
  const code = json?.error?.details?.error_code;
  const after = headers.get('retry-after');
  const retryIn = after !== null && Number.isFinite(Number(after)) ? Number(after) : undefined;
  const never = (reason: AiReason, phrase?: string) => ({ error: new AiError(reason, phrase), retry: false });

  if (status === 402 || /credit balance is too low/i.test(message)) return never('no_credit');
  if (/^You have reached your specified (workspace )?API usage limits/i.test(message)) return never('no_credit');
  if (status === 401)
    return message.startsWith('CORS requests are not allowed')
      ? never('blocked', 'Ta clé est bonne, mais ton organisation interdit les appels depuis une page web.')
      : never('key_refused');
  if (status === 400 && message.startsWith('This API key is not scoped to a workspace'))
    return never('blocked', "Cette clé n'est liée à aucun espace de travail. Crée une clé pour un espace de travail.");
  if (status === 403) return never('blocked');
  if (status === 429 && code !== 'schema_compilation_rate_limit_exceeded' && (code === 'enforced_spend_limit_reached' || retryIn === undefined))
    return never('no_credit');
  if ([408, 409, 429].includes(status) || status >= 500)
    return { error: new AiError('busy', undefined, retryIn), retry: headers.get('x-should-retry') !== 'false' };
  return never('refused');
}

/** S'arrête dès que l'appli passe derrière (iOS couperait l'appel), perd le réseau, ou que l'appelant annule. */
async function whileOpen<T>(signal: AbortSignal | undefined, job: (stop: AbortSignal) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  const cut = () => stop.abort();
  const hidden = () => document.hidden && cut();
  if (signal?.aborted || document.hidden || navigator.onLine === false) cut();
  signal?.addEventListener('abort', cut);
  window.addEventListener('offline', cut);
  document.addEventListener('visibilitychange', hidden);
  try {
    return await job(stop.signal);
  } finally {
    signal?.removeEventListener('abort', cut);
    window.removeEventListener('offline', cut);
    document.removeEventListener('visibilitychange', hidden);
  }
}

function wait(seconds: number, stop: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cut = () => (clearTimeout(timer), reject(new AiError('offline')));
    const timer = setTimeout(() => (stop.removeEventListener('abort', cut), resolve()), seconds * 1000);
    if (stop.aborted) cut();
    else stop.addEventListener('abort', cut, { once: true });
  });
}

// ------------------------------------------------------------------ Les deux demandes

interface Asked {
  text?: string;
  photo?: Blob;
  /** Plusieurs, numérotées à partir de 1 (I20). */
  photos?: readonly Blob[];
}

/** Lève AiError, et rien d'autre. `signal` annulé : 'offline'. */
export async function ask(usage: AiUsage, { text, photo, photos = photo ? [photo] : [] }: Asked, signal?: AbortSignal): Promise<AiAnswer> {
  const key = readKey();
  if (!key) throw new AiError('no_key');
  const { system, schema } = CONTRACTS[usage];
  const models = modelsFrom(await readState(currentDb(), 'ai.model'));
  const model = models[usesPhotoModel(usage) ? 'photo' : 'text'];
  const images = await Promise.all(photos.map(base64));
  const content = [
    ...images.flatMap((data, i) => [
      ...(images.length > 1 ? [{ type: 'text', text: `Photo ${i + 1} :` }] : []),
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
    ]),
    ...(text?.trim() ? [{ type: 'text', text }] : []),
  ];
  const messages: { role: string; content: unknown }[] = [{ role: 'user', content }];

  return whileOpen(signal, async (stop) => {
    const delays = [...(usage === 'check' ? CHECK_DELAYS : USUAL_DELAYS)];
    const longest = usage === 'check' ? CHECK_LONGEST_WAIT : LONGEST_WAIT;
    const thinks = EFFORT[usage] !== 'low';
    const first = thinks ? 8000 : 4000;
    let max_tokens = first;
    let enforced = false;
    for (;;) {
      const response = await post(key, {
        ...{ model, max_tokens, system },
        output_config: { effort: EFFORT[usage], format: { type: 'json_schema', schema } },
        ...(usage === 'link' && { tools: [WEB_FETCH] }),
        messages,
      }, stop, thinks ? PHOTO_TIMEOUT : TIMEOUT);
      if (response === 'timeout' || response.status !== 200) {
        const { error, retry } = response === 'timeout' ? { error: new AiError('busy'), retry: !hasFallback(usage) } : failure(response);
        const usual = delays.shift();
        const pause = error.retryIn ?? usual;
        if (!retry || usual === undefined || pause! > longest) throw error;
        await wait(pause!, stop);
        continue;
      }
      spent(usage, model, response.json);
      const reason = response.json?.stop_reason;
      if (reason === 'max_tokens' && max_tokens === first) max_tokens = 2 * first;
      else if (reason === 'schema_enforcement_failed' && !enforced) enforced = true;
      // Le serveur a rendu la main au milieu de sa lecture : la même conversation reprend où elle en était, une fois.
      else if (usage === 'link' && reason === 'pause_turn' && messages.length === 1) messages.push({ role: 'assistant', content: response.json.content });
      else return { json: read(response.json), model: response.json.model ?? model, ...unread(response.json) };
    }
  });
}

/** L'erreur de web_fetch, s'il en a rendu une : la réponse arrive quand même, sous « pas_de_recette » (I22). */
function unread(message: any): { unread?: string } {
  const failed = message.content?.find((block: any) => block?.type === 'web_fetch_tool_result' && block.content?.error_code);
  return failed ? { unread: String(failed.content.error_code) } : {};
}

/** Le dernier bloc de texte : un raisonnement ou la lecture d'une page peuvent le précéder. */
function read(message: any): unknown {
  if (message?.stop_reason === 'refusal') throw new AiError('refused');
  if (message?.stop_reason !== 'end_turn') throw new AiError('bad_answer');
  const blocks: { type: string; text?: string }[] = Array.isArray(message.content) ? message.content : [];
  const json = parse(blocks.findLast(({ type }) => type === 'text')?.text ?? '');
  if (json === undefined) throw new AiError('bad_answer');
  return json;
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  // Par morceaux : une photo entière en arguments déborderait la pile.
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** Un vrai message d'un mot, avec cette clé : il contrôle aussi le crédit et le plafond. Sans relance. Lève AiError. */
export async function checkKey(key: string): Promise<void> {
  if (key.startsWith('sk-ant-admin'))
    throw new AiError('key_refused', "Clé refusée. Une clé d'administration ne peut pas appeler Claude.");
  if (!/^sk-ant-[\w-]+$/.test(key)) throw new AiError('key_refused', 'Clé refusée. Une clé commence par sk-ant-.');
  const body = { model: 'claude-haiku-5-5', max_tokens: 1, messages: [{ role: 'user', content: 'Bonjour' }] };
  const response = await whileOpen(undefined, (stop) => post(key, body, stop));
  if (response === 'timeout') throw new AiError('busy');
  if (response.status !== 200) throw failure(response).error;
  spent('key', body.model, response.json);
}
