/** « Récents » (A10) : ce qui a été noté, le dernier d'abord. Un plat et ses aliments n'y comptent que pour un. */
import { NUTRIENTS } from '../core/types.ts';
import type { Db } from './db.ts';
import { addedByHand, addLoss, copyEntries, entryView, ITS_FOOD, nextPosition, REREAD, type EntryView } from './journal.ts';

/**
 * Pour un WITH. `dish` : les entrées qui comptent pour un seul plat, nées d'une recette, d'un emballage décomposé ou de Claude, et leurs copies,
 * que seul leur nom relie à l'originale. `what` : ce plat, le même d'une fois sur l'autre. `among` : parmi ces seules entrées ; sinon, tout le
 * journal se parcourt.
 */
export const dishesSql = (among?: string): string => `
  claude AS MATERIALIZED (
    SELECT c.id, c.name FROM analysis a JOIN entry c ON c.id = a.entry_id WHERE a.kind <> 'correction' AND a.state = 'done'
  ),
  dish AS MATERIALIZED (
    SELECT id, what FROM (
      SELECT e.id, COALESCE(
        e.from_recipe,
        'food:' || (SELECT l.from_food_id FROM entry_line l WHERE l.entry_id = e.id ORDER BY l.position, l.id LIMIT 1),
        IIF(e.id IN (SELECT id FROM claude) OR (e.name <> '' AND e.name IN (SELECT name FROM claude)), 'meal:' || IIF(e.name = '', e.id, e.name), NULL)
      ) AS what FROM entry e ${among ? `WHERE e.id IN (${among})` : ''}
    ) WHERE what IS NOT NULL
  )`;

export interface Noted {
  /** 'entry' : un repas entier, un seul plat. 'recipe' : une des miennes, versée dans un repas commencé autrement. */
  kind: 'food' | 'recipe' | 'entry';
  id: number;
  /** La recette d'où vient ce plat : « mealdb:53006 », « recipe:3 ». null : aucune. */
  ref: string | null;
  /** Elle a son étoile (R6). */
  starred: 0 | 1;
}

/**
 * Tout ce qui a été noté, chacun une fois. Une ligne n'a pas d'heure : elle est au moins aussi récente que toutes les entrées des lignes écrites
 * avant elle. Notée en même temps que ses aliments, une recette passe devant eux.
 */
export const recents = (db: Db): Promise<Noted[]> =>
  db.all<Noted>(
    `WITH ${dishesSql()},
     line AS (
       SELECT l.id, l.entry_id, COALESCE(l.from_food_id, l.food_id) AS food_id, substr(MAX(e.created_at) OVER (ORDER BY l.id), 1, 19) AS at
       FROM entry_line l JOIN entry e ON e.id = l.entry_id
     ),
     noted AS (
       SELECT 'food' AS kind, food_id AS id, NULL AS ref, at, 1 AS rank, MAX(id) AS line
       FROM line WHERE food_id IS NOT NULL AND entry_id NOT IN (SELECT id FROM dish) GROUP BY food_id
       UNION ALL
       SELECT 'entry', entry_id, IIF(what LIKE 'food:%' OR what LIKE 'meal:%', NULL, what), at, 0, MAX(line.id)
       FROM line JOIN dish ON dish.id = line.entry_id GROUP BY what
       UNION ALL
       SELECT 'recipe', id, 'recipe:' || id, substr(last_used_at, 1, 19), 0, 0
       FROM recipe WHERE last_used_at IS NOT NULL AND 'recipe:' || id NOT IN (SELECT what FROM dish)
     )
     SELECT kind, id, ref, COALESCE(ref IN (SELECT ref FROM recipe_star UNION ALL SELECT 'recipe:' || id FROM recipe WHERE is_favorite), 0) AS starred
     FROM noted ORDER BY at DESC, rank, line DESC`,
  );

/** Ces repas, tels que mangés, dans l'ordre demandé. Une copie n'a pas la photo de l'originale : ici, elle la retrouve. */
export async function recentDishes(db: Db, entryIds: readonly number[]): Promise<EntryView[]> {
  const views = await Promise.all(entryIds.map((id) => entryView(db, id)));
  return Promise.all(
    views.flatMap((view) => (view ? [view] : [])).map(async (view) => {
      const { picture, entry } = view;
      if (picture.photo || picture.dish || picture.pack || !entry.name) return view;
      const same = await db.get<{ photo_file: string }>('SELECT photo_file FROM entry WHERE name = ? AND photo_file IS NOT NULL ORDER BY id DESC LIMIT 1', [entry.name]);
      return same ? { ...view, picture: { ...picture, photo: same.photo_file } } : view;
    }),
  );
}

const VALUES = NUTRIENTS.join(', ');
const KEPT = ['food_id', 'barcode', 'name', 'unit_label', 'unit_amount', 'basis', 'origin', 'from_food_id'];

/**
 * Le + d'un plat de « Récents » (A10). Sans `entryId`, une copie (J16) ; sinon ses aliments rejoignent l'entrée en cours, à la quantité qu'on en
 * avait mangée (J5, R4). Rend l'entrée.
 */
export const noteMeal = (db: Db, source: number, { entryId, day, time }: { entryId?: number; day: string; time: string }): Promise<number> =>
  db.tx(async (tx) => {
    const gone = () => new Error('Ce repas n’existe plus.');
    if (entryId === undefined) {
      const [copy] = (await copyEntries(tx, [source], { day, time })).created;
      if (copy === undefined) throw gone();
      return copy;
    }
    const first = await nextPosition(tx, entryId);
    const { changes } = await tx.run(
      `INSERT INTO entry_line (entry_id, position, quantity, ${KEPT}, ${VALUES})
       SELECT ?1, ?2 + ROW_NUMBER() OVER (ORDER BY l.position, l.id) - 1,
              l.quantity * (SELECT portions FROM entry WHERE id = l.entry_id) / (SELECT portions FROM entry WHERE id = ?1),
              ${KEPT.map((column) => `l.${column}`)}, ${REREAD}
       FROM entry_line l ${ITS_FOOD} WHERE l.entry_id = ?3 ORDER BY l.position, l.id`,
      [entryId, first, source],
    );
    const from = await tx.get<{ loss: number }>('SELECT loss_g * portions AS loss FROM entry WHERE id = ?', [source]);
    if (!changes || !from) throw gone();
    await addLoss(tx, entryId, from.loss);
    await addedByHand(tx, entryId);
    return entryId;
  });
