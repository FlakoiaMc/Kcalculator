import type { Basis, FoodUnit, Values } from '../core/types.ts';

/** Un produit d'Open Food Facts, prêt à ranger dans `food`. */
export interface Product extends Values {
  code: string;
  name: string;
  brand: string | null;
  basis: Exclude<Basis, 'piece'>;
  units: Omit<FoodUnit, 'position'>[];
  quality_note: string | null;
}

/** Ébauche : lit une réponse v3.6 (partie 9, tableau des pièges). null : produit inconnu. */
export function readProduct(_json: unknown, _code: string): Product | null {
  throw new Error('À écrire : étape 3');
}
