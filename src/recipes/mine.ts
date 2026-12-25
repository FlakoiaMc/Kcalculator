/** Une de mes recettes, vue comme celles de la bibliothèque : une part, ses aliments, ce que la table en sait (R12, R23). */
import type { Dish } from '../core/dish.ts';
import { lineAmounts, totals } from '../core/nutrition.ts';
import { gramsOf } from '../core/portion.ts';
import type { Totals } from '../core/types.ts';
import type { MyRecipe } from '../db/dishes.ts';
import { ingredientOf } from './library.ts';
import type { RecipeTables } from './tables.ts';

export interface MyDish extends Dish {
  totals: Totals;
  /** Poids servi d'une part : pesée cuite, sinon la somme des lignes ; null : une ligne se compte à la pièce. */
  grams: number | null;
}

export function dishOf({ name, minutes, yield_portions, cooked_weight, lines }: MyRecipe, tables: RecipeTables | null): MyDish {
  const portion = lines.map((line) => ({ ...line, quantity: line.quantity / yield_portions }));
  const weights = portion.map(gramsOf);
  const sum = weights.reduce((all, one) => (all === null || one === null ? null : all + one), 0);
  return {
    ...{ title: name, minutes, kind: null },
    lines: portion.map((line, i) => ({
      name: line.name,
      ingredient: tables && ingredientOf(tables, line),
      // Rien ne dit si l'aliment est noté cru ou servi : son poids est le même des deux côtés.
      ...{ raw: weights[i]!, grams: weights[i]!, family: line.family, amounts: lineAmounts(line) },
    })),
    totals: totals(portion),
    grams: cooked_weight === null ? sum : cooked_weight / yield_portions,
  };
}
