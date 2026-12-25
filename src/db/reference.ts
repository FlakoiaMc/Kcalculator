import type { Family } from '../core/family.ts';
import { NUTRIENTS, type FoodUnit, type Values } from '../core/types.ts';
import type { Db } from './db.ts';
import { readState, writeState } from './state.ts';

/** Contenu de public/ciqual.sqlite. */
export interface Reference {
  version: string;
  foods: (Values & { code: string; name: string; food_group: string | null; food_subgroup: string | null; family: Family | null })[];
  units: (Omit<FoodUnit, 'origin'> & { code: string })[];
}

const FOOD = ['name', 'food_group', 'food_subgroup', 'family', ...NUTRIENTS] as const;

export async function readReference(ref: Db): Promise<Reference> {
  const [meta, foods, units] = await Promise.all([
    ref.get<{ value: string }>("SELECT value FROM meta WHERE key = 'version'"),
    ref.all<Reference['foods'][number]>(`SELECT code, ${FOOD.join(', ')} FROM food`),
    ref.all<Reference['units'][number]>('SELECT code, label, kind, amount, position FROM food_unit'),
  ]);
  return { version: meta!.value, foods, units };
}

/** Recopie la table Ciqual sans toucher à ce qui vient de l'utilisateur (A7). Le journal garde ses valeurs figées. */
export async function applyReference(db: Db, { version, foods, units }: Reference): Promise<void> {
  await db.tx(async (tx) => {
    await tx.batch(
      `INSERT INTO food (source, source_code, ${FOOD.join(', ')}) VALUES ('ciqual', ?${', ?'.repeat(FOOD.length)})
       ON CONFLICT (source, source_code) DO UPDATE SET ${FOOD.map((c) => `${c} = excluded.${c}`).join(', ')}`,
      foods.map((food) => [food.code, ...FOOD.map((c) => food[c])]),
    );
    // Un aliment sorti de la table reste tant qu'un repas, une recette, un emballage, le frigo ou un choix de l'utilisateur le cite.
    await tx.run(
      `DELETE FROM food WHERE source = 'ciqual' AND source_code NOT IN (SELECT value FROM json_each(?)) AND NOT is_favorite
         AND id NOT IN (SELECT food_id FROM entry_line WHERE food_id IS NOT NULL
                  UNION SELECT food_id FROM recipe_line WHERE food_id IS NOT NULL
                  UNION SELECT part_id FROM food_part
                  UNION SELECT food_id FROM stock WHERE food_id IS NOT NULL
                  UNION SELECT food_id FROM food_correction
                  UNION SELECT food_id FROM food_match
                  UNION SELECT food_id FROM food_unit WHERE origin = 'user')`,
      [JSON.stringify(foods.map((food) => food.code))],
    );
    await tx.run("DELETE FROM food_unit WHERE origin = 'reference'");
    await tx.batch(
      `INSERT INTO food_unit (food_id, label, kind, amount, position, origin)
       SELECT id, ?2, ?3, ?4, ?5, 'reference' FROM food WHERE source = 'ciqual' AND source_code = ?1
       ON CONFLICT DO NOTHING`,
      units.map((unit) => [unit.code, unit.label, unit.kind, unit.amount, unit.position]),
    );
    await writeState(tx, 'ciqual.version', version);
  });
}

export const referenceVersion = (db: Db) => readState<string>(db, 'ciqual.version');
