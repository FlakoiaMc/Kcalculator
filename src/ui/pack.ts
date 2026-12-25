import { create } from 'zustand';
import type { Db } from '../db/db.ts';
import { PACK_VERSION } from '../db/pack-version.ts';
import { database } from './database.ts';
import { foodsNote } from './foods.ts';

export interface PackState {
  /** 'waiting' : pas encore de réseau, ou données réduites. */
  state: 'ready' | 'loading' | 'waiting';
  products: number;
}

const usePackState = create<PackState>()(() => ({ state: 'loading', products: 0 }));

/** Pour Réglages. */
export const usePack = (): PackState => usePackState();
export const packNow = (): PackState => usePackState.getState();
/** Joue `job` une fois le pack là, tout de suite s'il l'est déjà : ce qui se télécharge ensuite passe après lui. */
export function whenPackReady(job: () => void): void {
  if (packNow().state === 'ready') return job();
  const stop = usePackState.subscribe(({ state }) => {
    if (state !== 'ready') return;
    stop();
    job();
  });
}

// ------------------------------------------------------------- Rangement

/** Un seul fichier, sous un seul nom : la nouvelle version écrase l'ancienne d'un coup. */
const CACHE = 'kcal-pack';
const FILE = 'produits_fr.sqlite';

/** Absent hors d'une page sûre : l'appli s'ouvre alors sans pack. */
const cache = async () => ('caches' in globalThis ? caches.open(CACHE) : undefined);

let opened: Promise<Db | null> | undefined;

/** Le pack, ouvert en mémoire au premier besoin, en un seul exemplaire ; null tant qu'il n'est pas là. Ne lève jamais d'erreur. */
export function openPack(): Promise<Db | null> {
  return (opened ??= open().then((pack) => {
    if (!pack) opened = undefined;
    return pack;
  }));
}

async function open(): Promise<Db | null> {
  try {
    const file = await (await cache())?.match(FILE);
    if (!file) return null;
    return await database().openBytes(new Uint8Array(await file.arrayBuffer()));
  } catch {
    // Abîmé : jeté, et repris au retour du réseau ou au lancement suivant.
    await (await cache().catch(() => undefined))?.delete(FILE).catch(() => false);
    usePackState.setState({ state: 'waiting', products: 0 });
    return null;
  }
}

// --------------------------------------------------------- Téléchargement

/** Safari ne connaît pas `connection` : il se charge alors sans attendre. */
type Connection = EventTarget & { saveData?: boolean };
const connection = () => (navigator as Navigator & { connection?: Connection }).connection;

let started = false;
let running = false;
let woken = false;

/** Télécharge le pack derrière, après Ciqual, sans bloquer ni annoncer (P11). Appelée une fois par App.tsx. */
export function startPack(): void {
  if (started) return; // en développement, React lance l'appli deux fois
  started = true;
  const wake = () => void update();
  window.addEventListener('online', wake);
  connection()?.addEventListener('change', wake);
  wake();
}

/** Un réveil pendant un passage en vaut un autre, juste après. */
async function update(): Promise<void> {
  if (running) {
    woken = true;
    return;
  }
  running = true;
  try {
    await refresh();
  } catch {
    // Coupé, abîmé ou sans place : rien à dire, le prochain réveil reprendra.
    setMissing('waiting');
  } finally {
    running = false;
  }
  if (woken) {
    woken = false;
    await update();
  }
}

/** L'ancienne version continue de servir pendant que la nouvelle arrive. */
const setMissing = (state: 'loading' | 'waiting') => {
  if (packNow().state !== 'ready') usePackState.setState({ state });
};

async function refresh(): Promise<void> {
  const files = await cache();
  if (!files) return setMissing('waiting');
  const old = await files.match(FILE);
  if (old) usePackState.setState({ state: 'ready', products: Number(old.headers.get('products')) });
  if (old?.headers.get('version') === PACK_VERSION) return;
  if (navigator.onLine === false || connection()?.saveData) return setMissing('waiting');
  setMissing('loading');
  // L'arrivée de Ciqual ne prévient personne ; elle passe d'abord.
  while (foodsNote()) await new Promise((resolve) => setTimeout(resolve, 1000));
  const response = await fetch(`${FILE}?v=${PACK_VERSION}`);
  if (!response.ok) throw new Error(`${FILE} : ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const products = await count(bytes);
  await files.put(FILE, new Response(bytes, { headers: { version: PACK_VERSION, products: String(products) } }));
  usePackState.setState({ state: 'ready', products });
}

/** Le nombre de produits d'un fichier entier et à jour ; sinon, une erreur. */
async function count(bytes: Uint8Array): Promise<number> {
  const pack = await database().openBytes(bytes);
  try {
    const meta = await pack.get<{ value: string }>("SELECT value FROM meta WHERE key = 'version'");
    const check = await pack.get<{ quick_check: string }>('PRAGMA quick_check');
    const { n } = (await pack.get<{ n: number }>('SELECT COUNT(*) AS n FROM product'))!;
    if (meta?.value !== PACK_VERSION || check?.quick_check !== 'ok' || !n) throw new Error(`${FILE} est incomplet.`);
    return n;
  } finally {
    await pack.close();
  }
}
