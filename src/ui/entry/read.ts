import type { Food } from '../../core/types.ts';
import { analysisOf } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { entryView } from '../../db/journal.ts';
import { packagingsOf } from '../../db/parts.ts';

/** Le repas, son analyse, ses emballages et la fiche de chaque ligne, lus ensemble : l'éditeur s'ouvre avec toutes ses mesures. */
export async function readMeal(db: Db, entryId: number) {
  const view = await entryView(db, entryId);
  if (!view) return null;
  const cards = await Promise.all(view.lines.map(({ food_id }) => (food_id === null ? null : foodById(db, food_id))));
  return { ...view, cards, analysis: await analysisOf(db, entryId), packagings: await packagingsOf(db, entryId) };
}

/** Un repas ouvert. Ses lignes et ses grammes sont ceux de ma part (J3). */
export type MealView = NonNullable<Awaited<ReturnType<typeof readMeal>>>;

/** Un plat (A20) : une fiche composée de Ciqual, groupe 01, ou un produit rangé dans les plats préparés (P13). Ni un œuf, ni une pomme. */
export const isDish = (food: Pick<Food, 'source' | 'food_group' | 'is_dish'>): boolean =>
  food.is_dish === 1 || (food.source === 'ciqual' && food.food_group === '01');
