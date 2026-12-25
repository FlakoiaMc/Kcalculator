import { z } from 'zod';
import { normalizeBarcode } from '../core/barcode.ts';
import { readBrand, readProduct, type Product } from './product.ts';

/** `retryIn` : secondes à attendre, quand la limite d'appels est atteinte ('busy'). */
export class OffError extends Error {
  reason: 'offline' | 'timeout' | 'busy' | 'server';
  retryIn: number | undefined;
  constructor(reason: OffError['reason'], retryIn?: number) {
    super(`Open Food Facts : ${reason}`);
    this.reason = reason;
    this.retryIn = retryIn;
  }
}

/** Un résultat de la recherche en ligne : les valeurs se lisent ensuite, par le code (P9). */
export interface OnlineHit {
  code: string;
  name: string;
  brand: string | null;
  quantity: string | null;
}

const APP = { app_name: 'KCalculator', app_version: '1.0' }; // un navigateur impose son User-Agent
const FIELDS =
  'code,schema_version,product_name,product_name_fr,brands,quantity,product_quantity,product_quantity_unit,' +
  'serving_size,serving_quantity,serving_quantity_unit,nutrition,ingredients,categories_tags,food_groups_tags,image_front_small_url';
const TIMEOUT = 10_000;
const MINUTE = 60_000;

/** Appels de la dernière minute. Au-delà de la limite, rien ne part. */
function limiter(limit: number) {
  let calls: number[] = [];
  const recent = () => (calls = calls.filter((at) => Date.now() - at < MINUTE));
  return {
    left: () => limit - recent().length,
    /** Millisecondes avant d'avoir `wanted` appels libres. */
    waitFor(wanted: number): number {
      const over = recent().length + wanted - limit;
      return over > 0 ? calls[over - 1]! + MINUTE - Date.now() : 0;
    },
    take(): void {
      const wait = this.waitFor(1);
      if (wait) throw new OffError('busy', Math.ceil(wait / 1000));
      calls.push(Date.now());
    },
  };
}
const reads = limiter(15);
const searches = limiter(10);

/** Lectures encore permises dans la minute, et l'attente pour en avoir `wanted` : la file en laisse au scanner (P8). */
export const readsLeft = reads.left;
export const waitForReads = (wanted: number) => reads.waitFor(wanted);

/** null : HTTP 404. Lève OffError, et rien d'autre. */
async function call<T>(limit: ReturnType<typeof limiter>, url: string, query: Record<string, string>, read: (json: unknown) => T) {
  limit.take();
  try {
    const response = await fetch(`${url}?${new URLSearchParams(query)}`, { signal: AbortSignal.timeout(TIMEOUT) });
    if (response.status === 404) return null;
    if (response.status === 429) throw new OffError('busy', Number(response.headers.get('retry-after')) || 60);
    if (!response.ok) throw new OffError('server');
    return read(await response.json());
  } catch (error) {
    if (error instanceof OffError) throw error;
    if ((error as Error).name === 'TimeoutError') throw new OffError('timeout');
    throw new OffError(error instanceof TypeError ? 'offline' : 'server'); // le reste : une réponse illisible
  }
}

/** null : produit inconnu. Lève OffError. */
export async function fetchProduct(code: string): Promise<Product | null> {
  const url = `https://world.openfoodfacts.org/api/v3.6/product/${code}.json`;
  return call(reads, url, { cc: 'fr', lc: 'fr', fields: FIELDS, ...APP }, (json) => readProduct(json, code));
}

const text = z.string().nullish().catch(null);
const answer = z.object({
  hits: z.array(
    z
      .object({ code: z.string(), product_name: text, brands: z.union([z.string(), z.array(z.string())]).nullish().catch(null), quantity: text })
      .nullable()
      .catch(null),
  ),
});

/** Un appel par appui, jamais à la frappe. Lève OffError. */
export async function searchOnline(typed: string): Promise<OnlineHit[]> {
  // Syntaxe Lucene : signes et mots AND, OR, NOT, qui ne comptent qu'en capitales.
  const words = typed.toLowerCase().replace(/[":()[\]{}*?~^\\/+\-!&|<>=]/g, ' ').trim().replace(/\s+/g, ' ');
  if (!words) return [];
  const query = { q: `${words} countries:"en:france"`, langs: 'fr', page_size: '20', fields: 'code,product_name,brands,quantity' };
  const hits = await call(searches, 'https://search.openfoodfacts.org/search', query, (json) => answer.parse(json).hits);
  const found = new Map<string, OnlineHit>();
  for (const hit of hits ?? []) {
    const code = normalizeBarcode(hit?.code ?? '');
    const name = hit?.product_name?.trim();
    if (code && name && !found.has(code))
      found.set(code, { code, name, brand: readBrand(hit?.brands), quantity: hit?.quantity?.trim() || null });
  }
  return [...found.values()];
}
