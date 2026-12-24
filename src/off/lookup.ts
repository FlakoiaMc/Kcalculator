import { isStoreCode } from '../core/barcode.ts';
import { plural } from '../core/format.ts';
import { productByCode } from '../db/pack.ts';
import { fillPending, foodByBarcode, pendingCodes, saveProduct } from '../db/products.ts';
import { showError } from '../ui/errors.ts';
import { writeFoods } from '../ui/foods.ts';
import { currentDb, write } from '../ui/live.ts';
import { openPack } from '../ui/pack.ts';
import { toast, useToast } from '../ui/toast.ts';
import { fetchProduct, OffError, waitForReads } from './client.ts';
import type { Product } from './product.ts';

/** 'offline' : pas de réseau, ou Open Food Facts en panne. 'store' : code propre au magasin. */
export type Lookup = { found: 'food'; foodId: number } | { found: 'store' | 'unknown' | 'offline' };

/**
 * L'ordre de P3, le pack avant le réseau (P11). Un produit lu entre dans `food` avant de revenir. `code` : normalisé.
 * Lève OffError('busy') quand la limite d'appels est atteinte : son `retryIn` se montre.
 */
export async function lookup(code: string): Promise<Lookup> {
  const known = await foodByBarcode(currentDb(), code);
  if (known !== null) return { found: 'food', foodId: known };
  if (isStoreCode(code)) return { found: 'store' };
  const packed = await inPack(code);
  if (packed) return { found: 'food', foodId: await store(packed) };
  try {
    const product = await fetchProduct(code);
    if (product) return { found: 'food', foodId: await store(product) };
    asked.add(code); // remis à plus tard (P7), la file ne le redemandera pas aussitôt
    return { found: 'unknown' };
  } catch (error) {
    if (error instanceof OffError && error.reason !== 'busy') return { found: 'offline' };
    throw error;
  }
}

/** Le produit du pack, sans réseau. Un pack illisible vaut un pack absent : le réseau prend la suite. */
async function inPack(code: string): Promise<Product | null> {
  const pack = await openPack();
  return pack && productByCode(pack, code).catch(() => null);
}

/** Range le produit et remplit du même coup les lignes qui l'attendaient. */
const store = (product: Product): Promise<number> =>
  writeFoods(async (tx) => {
    const foodId = await saveProduct(tx, product);
    await fillPending(tx, foodId);
    return foodId;
  });

// -------------------------------------------------- File des codes (P8)

/** Lectures laissées à l'utilisateur, qui scanne pendant que la file avance. */
const SPARE = 5;
/** Codes auxquels Open Food Facts a déjà répondu, même par une panne : une fois par lancement. */
const asked = new Set<string>();
let running = false;
let woken = false;

/** Un passage de la file, un code à la fois. Un réveil pendant un passage en vaut un autre, juste après. */
export async function completePending(): Promise<void> {
  if (running) {
    woken = true;
    return;
  }
  running = true;
  let done = 0;
  try {
    for (const code of await pendingCodes(currentDb())) if (await complete(code)) done++;
  } catch (error) {
    // Sans réseau ou trop de recherches : le prochain réveil reprendra ici.
    if (!(error instanceof OffError)) showError(error);
  } finally {
    running = false;
  }
  if (done) announce(`${done} ${plural(done, 'produit')} ${plural(done, 'complété')}`);
  if (woken) {
    woken = false;
    await completePending();
  }
}

/** Vrai si les lignes de ce code viennent d'être remplies. Lève OffError quand il faut s'arrêter là. */
async function complete(code: string): Promise<boolean> {
  const known = await foodByBarcode(currentDb(), code);
  if (known !== null) return (await write((tx) => fillPending(tx, known))) > 0;
  if (asked.has(code) || isStoreCode(code)) return false;
  const packed = await inPack(code);
  if (packed) return (await store(packed), true);
  for (let wait; (wait = waitForReads(SPARE + 1)); ) await new Promise((resolve) => setTimeout(resolve, wait));
  let product: Product | null = null;
  try {
    product = await fetchProduct(code);
  } catch (error) {
    if (!(error instanceof OffError) || error.reason !== 'server') throw error;
  }
  asked.add(code);
  if (!product) return false;
  await store(product);
  return true;
}

/** Une annonce avec « Annuler » reste jusqu'au bout : celle-ci passe après. */
function announce(text: string): void {
  if (!useToast.getState().current) return toast(text);
  const stop = useToast.subscribe(({ current }) => {
    if (current) return;
    stop();
    toast(text);
  });
}

let started = false;

/** Au lancement, au retour du réseau et au premier plan, cherche les codes en attente (P8). Appelée par App.tsx. */
export function startQueue(): void {
  if (started) return; // en développement, React lance l'appli deux fois
  started = true;
  const wake = () => void completePending();
  window.addEventListener('online', wake);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());
  wake();
}
