/** La table Ciqual embarquée, telle que l'appli la lira : pour contrôler les tables de recettes et chercher un code. */
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { RecipeFood } from '../../src/recipes/library.ts';

export interface CiqualFood extends RecipeFood {
  code: string;
  food_group: string | null;
  food_subgroup: string | null;
}

export function readFoods(): ReadonlyMap<string, CiqualFood> {
  const db = new DatabaseSync(join(import.meta.dirname, '../../public/ciqual.sqlite'), { readOnly: true });
  try {
    const rows = db.prepare('SELECT * FROM food').all() as unknown as CiqualFood[];
    // La famille arrive avec l'étape 12 : sans elle, le poids et les valeurs se contrôlent quand même.
    return new Map(rows.map((food) => [food.code, { ...food, family: food.family ?? null }]));
  } finally {
    db.close();
  }
}
