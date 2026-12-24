import type { Quantity, Values } from '../core/types.ts';
import type { Product } from '../off/product.ts';
import type { Db } from './db.ts';

/** Ébauche. L'aliment personnel d'abord, puis le produit déjà lu (P3). */
export async function foodByBarcode(_db: Db, _code: string): Promise<number | null> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Ajoute ou met à jour la fiche et ses mesures (P4). Rend son identifiant. */
export async function saveProduct(_db: Db, _product: Product): Promise<number> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Une ligne à compléter : « Produit 3000000000001 », valeurs « ? », 100 g par défaut (P8). Rend la ligne. */
export async function addPending(_db: Db, _entryId: number, _code: string, _q?: Quantity): Promise<number> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Les codes des lignes à compléter, sans doublon. */
export async function pendingCodes(_db: Db): Promise<string[]> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Remplit toutes les lignes vides du même code, copies comprises. Rend leur nombre. */
export async function fillPending(_db: Db, _foodId: number): Promise<number> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Écrit des corrections (P6). Une valeur égale à l'original efface sa correction. */
export async function correctFood(_db: Db, _foodId: number, _values: Partial<Values>): Promise<void> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. « Revenir aux valeurs d'origine ». */
export async function resetFood(_db: Db, _foodId: number): Promise<void> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. La fiche sans ses corrections, pour les montrer en regard. */
export async function originalValues(_db: Db, _foodId: number): Promise<Values> {
  throw new Error('À écrire : étape 3');
}

/** Ébauche. Cette ligne, et elle seule, relit sa fiche (P6). */
export async function rereadLine(_db: Db, _lineId: number): Promise<void> {
  throw new Error('À écrire : étape 3');
}
