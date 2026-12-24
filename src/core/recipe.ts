/** Portions servies d'après le poids (R3) : poids servi ÷ poids cuit × portions de la recette. */
export function portionsFor(recipe: { yield_portions: number; cooked_weight: number }, grams: number): number {
  return (grams / recipe.cooked_weight) * recipe.yield_portions;
}
