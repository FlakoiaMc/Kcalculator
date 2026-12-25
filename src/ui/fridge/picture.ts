import { nameKey } from '../../core/match.ts';
import type { Pictured } from '../../core/picture.ts';
import type { RecipeTables } from '../../recipes/tables.ts';

/** L'image d'un aliment du frigo (A19) : son emballage, sinon celle de l'ingrédient du même nom, sinon de sa base. */
export function pictured(tables: RecipeTables | null, { key, name, image_url }: { key: string; name: string; image_url: string | null }): Pictured {
  const rows = tables?.ingredients.filter(({ base }) => base === key) ?? [];
  const called = (text: string) => rows.find((row) => nameKey(row.name) === nameKey(text));
  return { name, key: (called(name) ?? called(key) ?? rows[0])?.key ?? null, image_url };
}
