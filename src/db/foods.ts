import { doubtOf } from '../core/foodForm.ts';
import { quantityToAdd } from '../core/measure.ts';
import { NUTRIENTS, type Basis, type Food, type FoodInput, type FoodItem, type FoodUnit, type Quantity } from '../core/types.ts';
import type { Db } from './db.ts';
import { partQuantity } from './parts.ts';
import { fillPending } from './products.ts';
import { dishesSql } from './recent.ts';

const UNIT = 'label, kind, amount, position, origin';
const INPUT = ['name', 'basis', ...NUTRIENTS, 'family'] as const;

/** Un aliment de la recherche, et de quoi montrer son image (A19). */
export interface FoodCard extends FoodItem, Pick<Food, 'source_code' | 'image_url'> {}

/** Ce que lit la recherche. `quality_note` : ce que la fiche a de douteux aujourd'hui, en clair (P5). */
export async function foodItems(db: Db): Promise<FoodCard[]> {
  const [items, judged] = await Promise.all([
    db.all<FoodCard>(
      `SELECT id, source, source_code, name, brand, basis, kcal, is_favorite, image_url, NULL AS quality_note,
              name || COALESCE(', ' || brand, '') AS label, food_group AS "group", food_subgroup AS subgroup
       FROM food_current`,
    ),
    db.all<Food>("SELECT * FROM food_current WHERE source <> 'ciqual'"), // Ciqual a été contrôlée à l'import (A6)
  ]);
  const doubts = new Map(judged.map((food) => [food.id, doubtOf(food)?.text]));
  return items.map((item) => ({ ...item, quality_note: doubts.get(item.id) ?? null }));
}

/** Tout aliment déjà noté, seul ou dans un plat : la dernière ligne écrite d'abord, quel que soit le jour. */
export async function recentFoodIds(db: Db, limit = 20): Promise<number[]> {
  const rows = await db.all<{ food_id: number }>(
    'SELECT food_id FROM entry_line WHERE food_id IS NOT NULL GROUP BY food_id ORDER BY MAX(id) DESC LIMIT ?',
    [limit],
  );
  return rows.map((row) => row.food_id);
}

/**
 * Ce qu'ajoute le + de chaque aliment (A11) : la dernière quantité notée, celles d'un plat à part (A10). Un plat préparé, lui, propose toujours
 * sa part (P14).
 */
export async function quantitiesToAdd(db: Db, foodIds: readonly number[]): Promise<Map<number, Quantity>> {
  const ids = JSON.stringify(foodIds);
  const [foods, units] = await Promise.all([
    // La dernière quantité ne vaut plus rien si la fiche se compte autrement ; une mesure corrigée prend son nouveau poids.
    db.all<{ id: number; basis: Basis; is_dish: 0 | 1; quantity: number | null } & Omit<Quantity, 'quantity'>>(
      `WITH ${dishesSql('SELECT entry_id FROM entry_line WHERE food_id IN (SELECT value FROM json_each(?1))')}
       SELECT f.id, f.basis, f.is_dish, l.quantity, l.unit_label, COALESCE(u.amount, l.unit_amount) AS unit_amount
       FROM food f
       LEFT JOIN entry_line l ON l.basis = f.basis AND l.id = (
         SELECT MAX(id) FROM entry_line WHERE food_id = f.id AND from_food_id IS NULL AND entry_id NOT IN (SELECT id FROM dish))
       LEFT JOIN food_unit u ON u.food_id = f.id AND u.label = l.unit_label
       WHERE f.id IN (SELECT value FROM json_each(?1))`,
      [ids],
    ),
    db.all<FoodUnit & { food_id: number }>(
      `SELECT food_id, ${UNIT} FROM food_unit WHERE food_id IN (SELECT value FROM json_each(?))`,
      [ids],
    ),
  ]);
  return new Map(
    foods.map(({ id, basis, is_dish, quantity, unit_label, unit_amount }) => {
      const own = units.filter((unit) => unit.food_id === id);
      return [id, is_dish ? partQuantity(own, basis) : quantityToAdd(basis, own, quantity === null ? undefined : { quantity, unit_label, unit_amount })];
    }),
  );
}

export async function foodById(db: Db, id: number): Promise<{ food: Food; units: FoodUnit[] } | null> {
  const [food, units] = await Promise.all([
    db.get<Food>('SELECT * FROM food_current WHERE id = ?', [id]),
    db.all<FoodUnit>(`SELECT ${UNIT} FROM food_unit WHERE food_id = ? ORDER BY position, label`, [id]),
  ]);
  return food ? { food, units } : null;
}

const values = (input: FoodInput) => [input.name.trim(), input.basis, ...NUTRIENTS.map((n) => input[n]), input.family ?? null];

const addUnit = async (tx: Db, foodId: number, unit: FoodInput['unit']) => {
  if (!unit) return;
  await tx.run(
    "INSERT OR REPLACE INTO food_unit (food_id, label, kind, amount, origin) VALUES (?, ?, 'autre', ?, 'user')",
    [foodId, unit.label.trim(), unit.amount],
  );
};

/** `barcode` : le produit était inconnu, la fiche garde son code (P7) et remplit les lignes qui l'attendaient (P8). */
export interface NewFood extends FoodInput {
  barcode?: string | undefined;
}

export const createFood = (db: Db, input: NewFood): Promise<number> =>
  db.tx(async (tx) => {
    const { lastId } = await tx.run(
      `INSERT INTO food (source, source_code, ${INPUT.join(', ')}) VALUES ('personal', ?${', ?'.repeat(INPUT.length)})`,
      [input.barcode ?? null, ...values(input)],
    );
    await addUnit(tx, lastId, input.unit);
    if (input.barcode) await fillPending(tx, lastId);
    return lastId;
  });

/** Un aliment créé seulement : une fiche Ciqual ou un produit se corrige (P6). Les repas notés ne bougent pas. */
export const updateFood = (db: Db, id: number, input: FoodInput): Promise<void> =>
  db.tx(async (tx) => {
    const { changes } = await tx.run(
      `UPDATE food SET ${INPUT.map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND source = 'personal'`,
      [...values(input), id],
    );
    if (!changes) throw new Error('Seul un aliment personnel se modifie.');
    await setUserUnit(tx, id, input.unit);
  });

/** La mesure ajoutée par l'utilisateur, sur n'importe quelle fiche ; celles de la fiche restent. null : la retire. */
export const setUserUnit = (db: Db, id: number, unit: FoodInput['unit']): Promise<void> =>
  db.tx(async (tx) => {
    await tx.run("DELETE FROM food_unit WHERE food_id = ? AND origin = 'user'", [id]);
    await addUnit(tx, id, unit);
  });

/** Les lignes notées gardent leurs valeurs, sans lien vers la fiche. */
export async function deleteFood(db: Db, id: number): Promise<void> {
  await db.run("DELETE FROM food WHERE id = ? AND source = 'personal'", [id]);
}
