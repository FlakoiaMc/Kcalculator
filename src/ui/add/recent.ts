import type { Db } from '../../db/db.ts';

/**
 * « Déjà utilisés », recettes comprises, le dernier noté d'abord (A10, R4) : « food 12 », « recipe 3 ».
 * Une ligne n'a pas d'heure : elle est au moins aussi récente que toutes les entrées des lignes écrites avant elle.
 * Notée en même temps que ses aliments, la recette passe devant eux.
 */
export async function recentKeys(db: Db): Promise<string[]> {
  const rows = await db.all<{ key: string }>(
    `WITH line AS (
       SELECT l.id, l.food_id, MAX(e.created_at) OVER (ORDER BY l.id) AS at
       FROM entry_line l JOIN entry e ON e.id = l.entry_id
     )
     SELECT 'food ' || food_id AS key, substr(MAX(at), 1, 19) AS at, 1 AS rank, MAX(id) AS line
     FROM line WHERE food_id IS NOT NULL GROUP BY food_id
     UNION ALL
     SELECT 'recipe ' || id, substr(last_used_at, 1, 19), 0, 0 FROM recipe WHERE last_used_at IS NOT NULL
     ORDER BY at DESC, rank, line DESC`,
  );
  return rows.map(({ key }) => key);
}
