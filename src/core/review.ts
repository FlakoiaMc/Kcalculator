import type { EntryLine } from './types.ts';

/** Ce que l'écran signale d'une entrée remplie par l'IA et pas encore relue. */

/** Les deux lignes les plus caloriques, la première d'abord (I9). Rien à départager à deux lignes ou moins. */
export function checkFirst(lines: readonly { id: number; amounts: { kcal: number | null } }[]): number[] {
  if (lines.length <= 2) return [];
  return lines
    .filter(({ amounts }) => amounts.kcal)
    .toSorted((a, b) => b.amounts.kcal! - a.amounts.kcal!)
    .slice(0, 2)
    .map(({ id }) => id);
}

/** Un poids de l'IA hors de 1 à 2 000 g (I8). */
export function weightToConfirm(line: Pick<EntryLine, 'quantity' | 'unit_amount' | 'basis' | 'origin'>): boolean {
  const weight = line.quantity * line.unit_amount;
  return line.origin !== 'user' && line.basis !== 'piece' && (weight < 1 || weight > 2000);
}

/** Une ligne que la base n'a pas reconnue (I11). Une fiche supprimée, elle, laisse ses valeurs à la ligne. */
export function noFood(line: Pick<EntryLine, 'food_id' | 'barcode' | 'kcal' | 'protein' | 'carbs' | 'fat'>): boolean {
  return [line.food_id, line.barcode, line.kcal, line.protein, line.carbs, line.fat].every((x) => x === null);
}
