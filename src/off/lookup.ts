/** 'pending' : pas de réseau, ou Open Food Facts en panne. 'store' : code propre au magasin. */
export type Lookup = { found: 'food'; foodId: number } | { found: 'store' | 'unknown' | 'offline' };

/** Ébauche : l'ordre de P3. Un produit lu en ligne entre dans `food` avant de revenir. `code` : normalisé. */
export async function lookup(_code: string): Promise<Lookup> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche : au lancement et au retour du réseau, cherche les codes en attente (P8). Appelée une fois par App.tsx. */
export function startQueue(): void {}
