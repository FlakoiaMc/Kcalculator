/**
 * Repères d'un adulte, pas des cibles : fibres 30 g et sucres 100 g au plus, hors lactose (Anses, 2016) ; sel, moins de 5 g (OMS).
 * `limit` : à ne pas dépasser, et non à atteindre.
 */
export const GUIDES = {
  fiber: { grams: 30, limit: false },
  sugars: { grams: 100, limit: true },
  salt: { grams: 5, limit: true },
} as const;
