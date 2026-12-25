import { ingredientOf } from '../../../recipes/library.ts';
import type { RecipeTables } from '../../../recipes/tables.ts';

/** Le nom d'un fruit ou d'un légume du mois chez TheMealDB, pour son image (A19) ; null : la table ne le connaît pas, son dessin le montre. */
export function pictureKey(name: string, tables: RecipeTables): string | null {
  const fresh = tables.ingredients.filter(({ season }) => season === name);
  const found = fresh.find((one) => one.name === name) ?? fresh[0] ?? ingredientOf(tables, { code: null, name });
  return found?.key ?? null;
}
