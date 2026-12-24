import { doubtOf, draftOf, inputOf } from '../../core/foodForm.ts';
import type { Food, FoodUnit } from '../../core/types.ts';
import { updateFood } from '../../db/foods.ts';
import { correctFood, rereadLine } from '../../db/products.ts';
import { writeFoods } from '../foods.ts';

/** « Corriger » d'une ligne en kilojoules (P5) : la fiche d'abord, puis cette ligne et elle seule la relit (P6). */
export const correctKcal = ({ food, units }: { food: Food; units: FoodUnit[] }, lineId: number, kcal: number) =>
  writeFoods(async (tx) => {
    // Déjà corrigée depuis un autre repas : sa valeur, peut-être plus juste, ne se remplace pas.
    if (doubtOf(food)?.kcal !== undefined) {
      if (food.source === 'personal') await updateFood(tx, food.id, { ...inputOf(draftOf(food, units)), kcal });
      else await correctFood(tx, food.id, { kcal });
    }
    await rereadLine(tx, lineId);
  });
