/** Ébauche : codes-barres (P2). */

/** 8 ou 13 chiffres, zéros de tête remis en ordre ; null si ce n'est pas un code. */
export function normalizeBarcode(_raw: string): string | null {
  throw new Error('À écrire : étape 3');
}

/** Code propre au magasin : treize chiffres commençant par 2. Open Food Facts ne le connaît pas. */
export function isStoreCode(_code: string): boolean {
  throw new Error('À écrire : étape 3');
}

/** La clé de contrôle est juste : un code tapé de travers se voit avant l'appel. */
export function hasValidKey(_code: string): boolean {
  throw new Error('À écrire : étape 3');
}
