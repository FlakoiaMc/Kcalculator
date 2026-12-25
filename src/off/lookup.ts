import { isStoreCode } from '../core/barcode.ts';
import { plural } from '../core/format.ts';
import { productByCode } from '../db/pack.ts';
import { fillPending, foodByBarcode, learnProduct, pendingCodes, productsToLearn, saveProduct } from '../db/products.ts';
import { showError } from '../ui/errors.ts';
import { writeFoods } from '../ui/foods.ts';
import { currentDb, write } from '../ui/live.ts';
import { openPack } from '../ui/pack.ts';
import { toast, useToast } from '../ui/toast.ts';
import { fetchProduct, OffError, waitForReads } from './client.ts';
import { keepParts, relearn, splitWaiting } from './parts.ts';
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
  if (packed) return found(packed);
  try {
    const product = await fetchProduct(code);
    if (product) return found(product);
    asked.add(code); // remis à plus tard (P7), la file ne le redemandera pas aussitôt
    return { found: 'unknown' };
  } catch (error) {
    if (error instanceof OffError && error.reason !== 'busy') return { found: 'offline' };
    throw error;
  }
}

async function found(product: Product): Promise<Lookup> {
  const foodId = await store(product);
  void unlessOffline(splitWaiting); // une ligne qui attendait ce code était peut-être un plat préparé (P13)
  return { found: 'food', foodId };
}

/** Le produit du pack, sans réseau. Un pack illisible vaut un pack absent : le réseau prend la suite. */
async function inPack(code: string): Promise<Product | null> {
  const pack = await openPack();
  return pack && productByCode(pack, code).catch(() => null);
}

/** Range le produit, ses aliments si sa liste vient d'être lue (P13), et remplit du même coup les lignes qui l'attendaient. */
const store = (product: Product): Promise<number> =>
  writeFoods(async (tx) => {
    const foodId = await saveProduct(tx, product);
    if (product.ingredients) await keepParts(tx, foodId, product.ingredients);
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

/** Sans réseau ou trop de recherches : le prochain réveil reprendra là. */
async function unlessOffline(job: () => Promise<void>): Promise<void> {
  try {
    await job();
  } catch (error) {
    if (!(error instanceof OffError)) showError(error);
  }
}

/** Attend que `spare` lectures restent libres dans la minute. */
async function turn(spare: number): Promise<void> {
  for (let wait; (wait = waitForReads(spare + 1)); ) await new Promise((resolve) => setTimeout(resolve, wait));
}

/**
 * Un passage de la file : les codes en attente un à un, les plats qui attendent leur liste (P13), puis les produits à compléter (P3). Un réveil
 * pendant un passage en vaut un autre, juste après.
 */
export async function completePending(): Promise<void> {
  if (running) {
    woken = true;
    return;
  }
  running = true;
  let done = 0;
  await unlessOffline(async () => {
    for (const code of await pendingCodes(currentDb())) if (await complete(code)) done++;
    await splitWaiting();
  });
  running = false;
  if (done) announce(`${done} ${plural(done, 'produit')} ${plural(done, 'complété')}`);
  if (woken) {
    woken = false;
    return completePending();
  }
  await learnOld();
}

/** Vrai si les lignes de ce code viennent d'être remplies. Lève OffError quand il faut s'arrêter là. */
async function complete(code: string): Promise<boolean> {
  const known = await foodByBarcode(currentDb(), code);
  if (known !== null) return (await write((tx) => fillPending(tx, known))) > 0;
  if (asked.has(code) || isStoreCode(code)) return false;
  const packed = await inPack(code);
  if (packed) return (await store(packed), true);
  await turn(SPARE);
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

let learning = false;

/**
 * Les produits gardés de la V1 (P3) : photo, famille, plat préparé, aliments ; et la liste d'un plat que le pack a donné sans elle. D'abord dans le
 * pack, puis en ligne un à un, sans rien annoncer, en laissant ses lectures au scanner et autant à la file des codes, qui passe avant.
 */
async function learnOld(): Promise<void> {
  if (learning) return;
  learning = true;
  await unlessOffline(async () => {
    const packed: [foodId: number, product: Product][] = [];
    for (const { id, code, image_url } of await productsToLearn(currentDb())) {
      const product = image_url === null ? await inPack(code) : null;
      if (product) packed.push([id, product]);
    }
    if (packed.length)
      await writeFoods(async (tx) => {
        for (const [id, product] of packed) await learnProduct(tx, id, product);
      });
    for (const { id, code } of await productsToLearn(currentDb())) {
      if (asked.has(code)) continue;
      await turn(2 * SPARE);
      try {
        await relearn(id);
      } catch (error) {
        if (!(error instanceof OffError) || error.reason !== 'server') throw error;
        asked.add(code); // en panne pour ce produit : au prochain lancement
      }
    }
  });
  learning = false;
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
