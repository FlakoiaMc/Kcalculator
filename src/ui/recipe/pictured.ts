import { nameKey } from '../../core/match.ts';
import type { Pictured } from '../../core/picture.ts';
import type { Food } from '../../core/types.ts';
import { ingredientOf } from '../../recipes/library.ts';
import type { RecipeTables } from '../../recipes/tables.ts';

/**
 * Un aliment à montrer (A19) : la table des ingrédients dit son nom chez TheMealDB, d'où vient son image (R23). Seulement si l'ingrédient commence
 * le nom de l'aliment, comme dans CUTOUTS : une pizza au jambon n'est pas du jambon.
 */
export function picturedOf(tables: RecipeTables | null, name: string, food: Pick<Food, 'source' | 'source_code' | 'image_url'> | null | undefined): Pictured {
  const code = food?.source === 'ciqual' ? food.source_code : null;
  const found = tables && ingredientOf(tables, { code, name });
  const starts = found && `${nameKey(name)} `.startsWith(`${nameKey(found.name)} `);
  return { name, key: starts ? found.key : null, image_url: food?.image_url ?? null };
}
