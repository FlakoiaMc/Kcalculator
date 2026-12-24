import type { Product } from './product.ts';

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

/** Ébauche. null : produit inconnu. Lève OffError. */
export async function fetchProduct(_code: string): Promise<Product | null> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Un appel par appui, jamais à la frappe. Lève OffError. */
export async function searchOnline(_text: string): Promise<OnlineHit[]> {
  throw new Error('À écrire : étape 3');
}
