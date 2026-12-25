import { lineAmounts, totals } from '../core/nutrition.ts';
import {
  type Basis,
  type EntryLine,
  type Food,
  NUTRIENTS,
  type Quantity,
  type Totals,
  type Values,
} from '../core/types.ts';
import type { Db, Row, SqlValue } from './db.ts';
import { absorbPortions, addedByHand, addLoss, createEntry, entryView, ITS_FOOD, keptQuantity, nextPosition, put, REREAD } from './journal.ts';

/** Une recette, écrite pour tout le plat (R1). */
export interface Recipe {
  id: number;
  name: string;
  yield_portions: number;
  /** Grammes du plat fini ; null : pas pesé. */
  cooked_weight: number | null;
  /** null : la durée n'est pas connue. */
  minutes: number | null;
  /** Ma photo du plat (D12) ; null : ses aliments la remplacent. */
  photo_file: string | null;
  is_favorite: 0 | 1;
  last_used_at: string | null;
  /** 'mealdb' : une recette de la bibliothèque que j'ai modifiée ; 'link' : lue d'une page. null : écrite par moi (R12, R13). */
  source: 'mealdb' | 'link' | null;
  /** Son numéro chez TheMealDB, ou l'adresse de la page. */
  source_ref: string | null;
}

/** Ce qui s'écrit d'une recette, en plus de ses lignes. */
export type RecipePatch = Partial<Omit<Recipe, 'id' | 'is_favorite' | 'last_used_at'>>;

export interface RecipeLine extends Values, Quantity {
  id: number;
  recipe_id: number;
  position: number;
  food_id: number | null;
  name: string;
  basis: Basis;
  /** Ce qu'apporte la ligne au plat entier. */
  amounts: Values;
}

export interface RecipeView {
  recipe: Recipe;
  lines: RecipeLine[];
  /** Le plat entier, puis une portion. */
  total: Totals;
  portion: Totals;
}

/** Une recette telle qu'en base avant un retrait, pour « Annuler ». */
export interface RecipeSnapshot {
  recipe: Row;
  lines: Row[];
  /** Une ligne seule est partie. */
  lineId?: number;
  /** Les repas notés d'elle : l'image qu'elle leur prêtait leur est restée. */
  meals?: { id: number; photo_file: string | null }[];
}

const VALUES = NUTRIENTS.join(', ');
const KEPT = 'position, food_id, name, quantity, unit_label, unit_amount, basis';
const LINE = `id, recipe_id, ${KEPT}, ${VALUES}`;
const EMPTY = 'Ajoute d’abord un aliment.';

// ------------------------------------------------------------------ Lire

/** Les valeurs sont celles des fiches d'aujourd'hui : l'écran annonce ce qui sera noté (R2). */
export async function recipeView(db: Db, id: number): Promise<RecipeView | null> {
  // Demandées d'un coup, les lectures se suivent dans la file : aucune écriture ne passe entre elles.
  const [recipe, rows] = await Promise.all([
    db.get<Recipe>(
      'SELECT id, name, yield_portions, cooked_weight, minutes, photo_file, is_favorite, last_used_at, source, source_ref FROM recipe WHERE id = ?',
      [id],
    ),
    db.all<Omit<RecipeLine, 'amounts'>>(
      `SELECT l.id, l.recipe_id, l.position, l.food_id, l.name, l.quantity, l.unit_label, l.unit_amount, l.basis, ${REREAD}
       FROM recipe_line l ${ITS_FOOD} WHERE l.recipe_id = ? ORDER BY l.position, l.id`,
      [id],
    ),
  ]);
  if (!recipe) return null;
  return {
    recipe,
    lines: rows.map((line) => ({ ...line, amounts: lineAmounts(line) })),
    total: totals(rows),
    portion: totals(rows, 1 / recipe.yield_portions),
  };
}

// -------------------------------------------------------------- Modifier

/** Vide, ou tirée d'une entrée, ses lignes telles quelles pour une portion (R1, R5). `more` : d'où elle vient, ses minutes… (R12, R13). */
export const createRecipe = (db: Db, { name, entryId, ...more }: { name: string; entryId?: number } & RecipePatch): Promise<number> =>
  db.tx(async (tx) => {
    if (!name.trim()) throw new Error('Une recette a besoin d’un nom.');
    const { lastId } = await tx.run('INSERT INTO recipe (name) VALUES (?)', [name.trim()]);
    await setRecipe(tx, lastId, more);
    if (entryId === undefined) return lastId;
    const { changes } = await tx.run(
      `INSERT INTO recipe_line (recipe_id, ${KEPT}, ${VALUES})
       SELECT ?, ${KEPT}, ${VALUES} FROM entry_line WHERE entry_id = ? ORDER BY position, id`,
      [lastId, entryId],
    );
    if (!changes) throw new Error(EMPTY);
    // Pesé cuit, le plat garde ce poids : le même, noté de cette recette, compte autant (J37).
    const { entry, grams } = (await entryView(tx, entryId))!;
    if (entry.loss_g && grams) await setRecipe(tx, lastId, { cooked_weight: grams / entry.portions });
    return lastId;
  });

const COLUMNS = ['yield_portions', 'cooked_weight', 'minutes', 'photo_file', 'source', 'source_ref'] as const;

/** Un nom vide garde l'ancien ; null efface : plat pas pesé, durée inconnue, photo retirée. */
export async function setRecipe(db: Db, id: number, { name, ...patch }: RecipePatch): Promise<void> {
  const changes: [string, SqlValue][] = COLUMNS.flatMap((column) => (patch[column] === undefined ? [] : [[column, patch[column]]]));
  if (name?.trim()) changes.push(['name', name.trim()]);
  if (!changes.length) return;
  await db.run(`UPDATE recipe SET ${changes.map(([column]) => `${column} = ?`)} WHERE id = ?`, [
    ...changes.map(([, value]) => value),
    id,
  ]);
}

export async function addRecipeFood(db: Db, recipeId: number, foodId: number, q: Quantity): Promise<number> {
  const { changes, lastId } = await db.run(
    `INSERT INTO recipe_line (recipe_id, position, quantity, unit_label, unit_amount, food_id, name, basis, ${VALUES})
     SELECT ?1, (SELECT COALESCE(MAX(position) + 1, 0) FROM recipe_line WHERE recipe_id = ?1), ?2, ?3, ?4, id, name, basis, ${VALUES}
     FROM food_current WHERE id = ?5`,
    [recipeId, q.quantity, q.unit_label, q.unit_amount, foodId],
  );
  if (!changes) throw new Error('Cet aliment n’existe plus.');
  return lastId;
}

export async function setRecipeQuantity(db: Db, lineId: number, q: Quantity): Promise<void> {
  await db.run('UPDATE recipe_line SET quantity = ?, unit_label = ?, unit_amount = ? WHERE id = ?', [
    ...[q.quantity, q.unit_label, q.unit_amount],
    lineId,
  ]);
}

/** Garde le poids, comme J13. */
export const changeRecipeFood = (db: Db, lineId: number, foodId: number): Promise<void> =>
  db.tx(async (tx) => {
    const line = await tx.get<EntryLine>('SELECT * FROM recipe_line WHERE id = ?', [lineId]);
    const food = await tx.get<Food>('SELECT * FROM food_current WHERE id = ?', [foodId]);
    if (!line || !food) throw new Error(`${line ? 'Cet aliment' : 'Cette ligne'} n’existe plus.`);
    const q = await keptQuantity(tx, line, food);
    await tx.run(
      `UPDATE recipe_line SET (food_id, name, basis, ${VALUES}) =
         (SELECT id, name, basis, ${VALUES} FROM food_current WHERE id = ?) WHERE id = ?`,
      [foodId, lineId],
    );
    await setRecipeQuantity(tx, lineId, q);
  });

// ---------------------------------------------------- Supprimer, annuler

async function snapshot(tx: Db, id: number): Promise<RecipeSnapshot | undefined> {
  const recipe = await tx.get('SELECT * FROM recipe WHERE id = ?', [id]);
  const lines = await tx.all(`SELECT ${LINE} FROM recipe_line WHERE recipe_id = ? ORDER BY id`, [id]);
  return recipe && { recipe, lines };
}

/** La recette reste, même sans ligne : on est en train de l'écrire. */
export const removeRecipeLine = (db: Db, lineId: number): Promise<RecipeSnapshot> =>
  db.tx(async (tx) => {
    const line = await tx.get<{ recipe_id: number }>('SELECT recipe_id FROM recipe_line WHERE id = ?', [lineId]);
    if (!line) throw new Error('Cette ligne n’existe plus.');
    const before = (await snapshot(tx, line.recipe_id))!;
    await tx.run('DELETE FROM recipe_line WHERE id = ?', [lineId]);
    return { ...before, lineId };
  });

/**
 * Les repas notés ne changent pas (R5) : ils gardent l'image qu'elle leur prêtait (J27), et ne renvoient plus à son numéro, que SQLite
 * rendra à la prochaine recette.
 */
export const deleteRecipe = (db: Db, id: number): Promise<RecipeSnapshot> =>
  db.tx(async (tx) => {
    const before = await snapshot(tx, id);
    if (!before) throw new Error('Cette recette n’existe plus.');
    const { photo_file, source, source_ref } = before.recipe;
    const meals = await tx.all<{ id: number; photo_file: string | null }>('SELECT id, photo_file FROM entry WHERE from_recipe = ?', [`recipe:${id}`]);
    await tx.run('UPDATE entry SET photo_file = COALESCE(photo_file, ?), from_recipe = ? WHERE from_recipe = ?', [
      ...[photo_file!, source === 'mealdb' ? `mealdb:${source_ref}` : null],
      `recipe:${id}`,
    ]);
    await tx.run('DELETE FROM recipe WHERE id = ?', [id]);
    return { ...before, meals };
  });

/** « Annuler » : la ligne seule si la recette est restée, pour garder ce qui y a changé depuis ; sinon la recette entière. */
export const restoreRecipe = (db: Db, { lineId, meals = [], ...before }: RecipeSnapshot): Promise<void> =>
  db.tx(async (tx) => {
    const found = await snapshot(tx, before.recipe.id as number);
    if (JSON.stringify(found) === JSON.stringify(before)) return; // déjà annulé
    // Supprimée, son identifiant a pu servir à une autre.
    const there = found?.recipe.created_at === before.recipe.created_at;
    if (there && lineId !== undefined) {
      await put(tx, 'recipe_line', before.lines.find((line) => line.id === lineId)!);
      return;
    }
    const recipe_id = await put(tx, 'recipe', before.recipe);
    for (const line of before.lines) await put(tx, 'recipe_line', { ...line, recipe_id });
    for (const { id, photo_file } of meals) await tx.run('UPDATE entry SET photo_file = ?, from_recipe = ? WHERE id = ?', [photo_file, `recipe:${recipe_id}`, id]);
  });

// ----------------------------------------------------------------- Noter

/**
 * Note une recette (R2 à R4). Seule, elle fait une entrée à son nom, `portions` mangées, lignes d'une portion.
 * Avec `entryId`, ses lignes s'ajoutent à l'entrée en cours, multipliées par `portions`. Rend l'entrée.
 */
export const logRecipe = (
  db: Db,
  recipeId: number,
  to: { entryId?: number; day: string; time: string; portions: number },
): Promise<number> =>
  db.tx(async (tx) => {
    const recipe = await tx.get<Recipe>('SELECT * FROM recipe WHERE id = ?', [recipeId]);
    if (!recipe) throw new Error('Cette recette n’existe plus.');
    const { entryId, day, time, portions } = to;
    const alone = entryId === undefined;
    const { cooked_weight, yield_portions } = recipe;
    const id = alone ? await createEntry(tx, { day, time, name: recipe.name, portions, from_recipe: `recipe:${recipeId}` }) : entryId;
    const first = await nextPosition(tx, id);
    const { changes } = await tx.run(
      `INSERT INTO entry_line (entry_id, position, food_id, name, quantity, unit_label, unit_amount, basis, ${VALUES})
       SELECT ?1, ?2 + ROW_NUMBER() OVER (ORDER BY l.position, l.id) - 1, l.food_id, l.name,
              l.quantity * ?3 / ?4 / (SELECT portions FROM entry WHERE id = ?1), l.unit_label, l.unit_amount, l.basis, ${REREAD}
       FROM recipe_line l ${ITS_FOOD} WHERE l.recipe_id = ?5 ORDER BY l.position, l.id`,
      [id, first, portions, yield_portions, recipeId],
    );
    if (!changes) throw new Error(EMPTY);
    if (cooked_weight !== null) {
      // Pesée cuite, elle pèse moins que ses lignes, ou plus (J37). Un aliment à la pièce, sans poids : on ne sait pas de combien.
      const raw = await tx.get<{ grams: number }>(
        "SELECT TOTAL(quantity * unit_amount) AS grams FROM recipe_line WHERE recipe_id = ? HAVING MAX(basis = 'piece') = 0",
        [recipeId],
      );
      if (raw) await addLoss(tx, id, ((raw.grams - cooked_weight) * portions) / yield_portions);
    }
    if (alone) await absorbPortions(tx, id); // une seule ligne n'a pas de portions (J4)
    else await addedByHand(tx, id);
    await tx.run("UPDATE recipe SET last_used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?", [recipeId]);
    return id;
  });

/** Une étoile (R6). */
export async function setFavorite(db: Db, what: { foodId: number } | { recipeId: number }, on: boolean): Promise<void> {
  const [table, id] = 'foodId' in what ? ['food', what.foodId] : ['recipe', what.recipeId];
  await db.run(`UPDATE ${table} SET is_favorite = ? WHERE id = ?`, [Number(on), id]);
}
