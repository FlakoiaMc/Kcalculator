/** Ce que la base garde des recettes à proposer : les miennes, les étoiles de la bibliothèque, et ce qui se note (R4, R12, D16). */
import type { Family } from '../core/family.ts';
import { type Basis, NUTRIENTS, type Quantity, type Values } from '../core/types.ts';
import type { Db } from './db.ts';
import { absorbPortions, addFoods, createEntry, ITS_FOOD, REREAD } from './journal.ts';
import { addRecipeFood, createRecipe, setFavorite } from './recipes.ts';

/** Une de mes recettes et ses lignes, pour tout le plat, aux valeurs des fiches d'aujourd'hui. */
export interface MyRecipe {
  id: number;
  name: string;
  yield_portions: number;
  cooked_weight: number | null;
  minutes: number | null;
  photo_file: string | null;
  is_favorite: 0 | 1;
  /** 'mealdb' : une recette de la bibliothèque que j'ai modifiée ; 'link' : lue d'une page. null : écrite par moi. */
  source: 'mealdb' | 'link' | null;
  /** Son numéro chez TheMealDB, ou l'adresse de la page. */
  source_ref: string | null;
  lines: (Values & Quantity & { name: string; basis: Basis; code: string | null; image_url: string | null; family: Family | null })[];
}

/** Toutes celles qui ont au moins une ligne, la dernière notée d'abord. */
export async function myRecipes(db: Db): Promise<MyRecipe[]> {
  const [recipes, lines] = await Promise.all([
    db.all<Omit<MyRecipe, 'lines'>>(
      `SELECT id, name, yield_portions, cooked_weight, minutes, photo_file, is_favorite, source, source_ref
       FROM recipe ORDER BY last_used_at DESC, id DESC`,
    ),
    db.all<MyRecipe['lines'][number] & { recipe_id: number }>(
      `SELECT l.recipe_id, l.name, l.quantity, l.unit_label, l.unit_amount, l.basis, f.image_url, f.family,
              IIF(f.source = 'ciqual', f.source_code, NULL) AS code, ${REREAD}
       FROM recipe_line l ${ITS_FOOD} ORDER BY l.position, l.id`,
    ),
  ]);
  return recipes
    .map((recipe) => ({ ...recipe, lines: lines.filter((line) => line.recipe_id === recipe.id) }))
    .filter((recipe) => recipe.lines.length);
}

/** Les étoilées de la bibliothèque, la dernière notée d'abord, puis la dernière étoilée : 'mealdb:53006' (R12). */
export async function starred(db: Db): Promise<string[]> {
  const rows = await db.all<{ ref: string }>(
    `SELECT s.ref FROM recipe_star s
     LEFT JOIN (SELECT from_recipe AS ref, MAX(day || time) AS at FROM entry GROUP BY from_recipe) noted ON noted.ref = s.ref
     ORDER BY noted.at DESC, s.created_at DESC, s.ref`,
  );
  return rows.map(({ ref }) => ref);
}

export async function setStar(db: Db, ref: string, on: boolean): Promise<void> {
  await db.run(on ? 'INSERT INTO recipe_star (ref) VALUES (?) ON CONFLICT DO NOTHING' : 'DELETE FROM recipe_star WHERE ref = ?', [ref]);
}

/** Les fiches Ciqual par code, avec leur famille : de quoi calculer la bibliothèque (R10). */
export async function ciqualFoods(db: Db): Promise<Map<string, Values & { name: string; family: Family | null }>> {
  const rows = await db.all<Values & { code: string; name: string; family: Family | null }>(
    `SELECT source_code AS code, name, family, ${NUTRIENTS} FROM food_current WHERE source = 'ciqual'`,
  );
  return new Map(rows.map(({ code, ...food }) => [code, food]));
}

/** Une ligne à noter, pour une part : une fiche Ciqual par son code, en grammes servis ; ou une fiche de la base, dans sa mesure. */
export type ServedLine = { code: string; grams: number } | { foodId: number; q: Quantity };

/** Une recette telle que sa fiche la montre : une part (R10). Celles de la bibliothèque n'ont que des codes Ciqual. */
export interface Served {
  ref: string;
  title: string;
  lines: readonly ServedLine[];
}

/** Les fiches et leurs quantités, pour tant de parts. Le même code Ciqual à deux endroits de la recette fait une ligne. */
async function foodsOf(tx: Db, lines: readonly ServedLine[], portions: number): Promise<{ foodId: number; q: Quantity }[]> {
  const grams = new Map<string, number>();
  for (const line of lines) if ('code' in line) grams.set(line.code, (grams.get(line.code) ?? 0) + line.grams);
  const known = await tx.all<{ id: number; code: string }>(
    "SELECT id, source_code AS code FROM food WHERE source = 'ciqual' AND source_code IN (SELECT value FROM json_each(?))",
    [JSON.stringify([...grams.keys()])],
  );
  const ids = new Map(known.map(({ id, code }) => [code, id]));
  const foods = lines.flatMap((line) => {
    if ('foodId' in line) return [{ foodId: line.foodId, q: { ...line.q, quantity: line.q.quantity * portions } }];
    const weight = grams.get(line.code);
    if (weight === undefined) return []; // déjà comptée
    grams.delete(line.code);
    const foodId = ids.get(line.code);
    if (foodId === undefined) throw new Error('La base d’aliments se prépare encore.');
    return [{ foodId, q: { quantity: weight * portions, unit_label: 'g', unit_amount: 1 } }];
  });
  if (!foods.length) throw new Error('Cette recette n’a pas d’ingrédient.');
  return foods;
}

/**
 * Note une recette aliment par aliment (A17) : de la bibliothèque, ou dans sa version low FODMAP (R17). Seule, elle nomme l'entrée et lui
 * donne sa photo ; avec `entryId`, elle verse ses lignes dans l'entrée en cours (R4).
 */
export const logDish = (
  db: Db,
  { ref, title, lines }: Served,
  { entryId, day, time, portions }: { entryId?: number; day: string; time: string; portions: number },
): Promise<number> =>
  db.tx(async (tx) => {
    const foods = await foodsOf(tx, lines, portions);
    const alone = entryId === undefined;
    const id = entryId ?? (await createEntry(tx, { day, time, name: title, portions, from_recipe: ref }));
    await addFoods(tx, id, foods);
    if (alone) await absorbPortions(tx, id); // une seule ligne n'a pas de portions (J4)
    await tx.run("UPDATE recipe SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE 'recipe:' || id = ?", [ref]);
    return id;
  });

/** Une recette de la bibliothèque, à modifier. */
export interface Original extends Served {
  portions: number;
  minutes: number | null;
}

/**
 * « Modifier la recette » (R12) : elle entre dans les miennes, pour tout le plat, en grammes servis, et prend l'étoile de l'original.
 * Ni ses étapes ni sa photo n'entrent dans la base (D16). Déjà modifiée, la mienne reste. Rend son numéro.
 */
export const adoptDish = (db: Db, { ref, title, portions, minutes, lines }: Original): Promise<number> =>
  db.tx(async (tx) => {
    const number = ref.replace('mealdb:', '');
    const mine = await tx.get<{ id: number }>("SELECT id FROM recipe WHERE source = 'mealdb' AND source_ref = ?", [number]);
    if (mine) return mine.id;
    const foods = await foodsOf(tx, lines, portions);
    const id = await createRecipe(tx, { name: title, yield_portions: portions, minutes, source: 'mealdb', source_ref: number });
    if ((await starred(tx)).includes(ref)) {
      await setFavorite(tx, { recipeId: id }, true);
      await setStar(tx, ref, false);
    }
    for (const { foodId, q } of foods) await addRecipeFood(tx, id, foodId, q);
    return id;
  });
