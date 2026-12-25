import { NUTRIENTS, type Quantity, type Values } from '../core/types.ts';
import type { Product } from '../off/product.ts';
import type { Db } from './db.ts';
import { addedByHand, nextPosition } from './journal.ts';
import { awaitParts } from './parts.ts';

const VALUES = NUTRIENTS.join(', ');
const PRODUCT = ['name', 'brand', 'basis', ...NUTRIENTS, 'quality_note', 'family', 'image_url', 'is_dish'] as const;

/** L'aliment personnel d'abord, puis le produit déjà lu (P3). */
export async function foodByBarcode(db: Db, code: string): Promise<number | null> {
  const food = await db.get<{ id: number }>(
    "SELECT id FROM food WHERE source IN ('personal', 'off') AND source_code = ? ORDER BY source = 'off', id LIMIT 1",
    [code],
  );
  return food?.id ?? null;
}

/** Ajoute ou met à jour la fiche et ses mesures (P4). Rend son identifiant. */
export const saveProduct = (db: Db, product: Product): Promise<number> =>
  db.tx(async (tx) => {
    // `lastId` ne vaut rien quand la fiche existait déjà.
    const { id } = (await tx.get<{ id: number }>(
      `INSERT INTO food (source, source_code, ${PRODUCT}) VALUES ('off', ?${', ?'.repeat(PRODUCT.length)})
       ON CONFLICT (source, source_code) DO UPDATE SET ${PRODUCT.map((c) => `${c} = excluded.${c}`)} RETURNING id`,
      [product.code, ...PRODUCT.map((c) => product[c])],
    ))!;
    await tx.run("DELETE FROM food_unit WHERE food_id = ? AND origin = 'package'", [id]);
    await tx.batch(
      'INSERT INTO food_unit (food_id, label, kind, amount, position, origin) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      product.units.map((unit, position) => [id, unit.label, unit.kind, unit.amount, position, unit.origin]),
    );
    return id;
  });

/** Ce qu'une nouvelle lecture apprend d'un produit gardé (P3) : photo, famille, plat préparé. Ses valeurs, ses mesures et ses corrections restent. */
export async function learnProduct(db: Db, foodId: number, { image_url, family, is_dish }: Product): Promise<void> {
  await db.run('UPDATE food SET image_url = COALESCE(?, image_url), family = COALESCE(?, family), is_dish = ? WHERE id = ?', [image_url, family, is_dish, foodId]);
}

/** Les produits à compléter derrière (P3) : ceux de la V1, sans photo ni liste lue, et les plats préparés dont la liste manque. Le dernier lu d'abord. */
export const productsToLearn = (db: Db): Promise<{ id: number; code: string; image_url: string | null }[]> =>
  db.all(
    `SELECT id, source_code AS code, image_url FROM food
     WHERE source = 'off' AND parts_at IS NULL AND (image_url IS NULL OR is_dish) ORDER BY id DESC`,
  );

// ------------------------------------------------- Lignes à compléter (P8)

/**
 * Une ligne à compléter : « Produit 3000000000001 », valeurs « ? », 100 g par défaut dans ma part (J3). C'est peut-être un plat préparé : sa liste
 * s'attend aussi (P13). Rend la ligne.
 */
export const addPending = (
  db: Db,
  entryId: number,
  code: string,
  q: Quantity = { quantity: 100, unit_label: 'g', unit_amount: 1 },
): Promise<number> =>
  db.tx(async (tx) => {
    const position = await nextPosition(tx, entryId);
    const { lastId } = await tx.run(
      `INSERT INTO entry_line (entry_id, position, barcode, name, quantity, unit_label, unit_amount)
       VALUES (?1, ?6, ?2, 'Produit ' || ?2, ?3 / (SELECT portions FROM entry WHERE id = ?1), ?4, ?5)`,
      [entryId, code, q.quantity, q.unit_label, q.unit_amount, position],
    );
    await addedByHand(tx, entryId);
    await awaitParts(tx, lastId);
    return lastId;
  });

/** Les codes des lignes à compléter, sans doublon, le plus ancien d'abord. */
export async function pendingCodes(db: Db): Promise<string[]> {
  const rows = await db.all<{ barcode: string }>(
    'SELECT barcode FROM entry_line WHERE barcode IS NOT NULL AND kcal IS NULL GROUP BY barcode ORDER BY MIN(id)',
  );
  return rows.map((row) => row.barcode);
}

/** Remplit toutes les lignes vides du même code, copies comprises. Un plat préparé se remplit tel quel, puis attend sa liste (P13). Rend leur nombre. */
export const fillPending = (db: Db, foodId: number): Promise<number> =>
  db.tx(async (tx) => {
    // Le code s'efface : même sans calories sur la fiche, la ligne a quitté la file et ne bougera plus.
    // La quantité reste, au nom de l'unité près ; 100 g d'une fiche à la pièce en feraient 100 pièces.
    const lines = await tx.all<{ id: number }>(
      `UPDATE entry_line AS l SET barcode = NULL, food_id = f.id, name = f.name, basis = f.basis,
         ${NUTRIENTS.map((n) => `${n} = f.${n}`)},
         quantity = IIF(f.basis = 'piece', 1, l.quantity),
         unit_amount = IIF(f.basis = 'piece', 1, l.unit_amount),
         unit_label = CASE WHEN f.basis = 'piece' THEN 'pièce' WHEN l.unit_label IN ('g', 'ml') THEN f.basis ELSE l.unit_label END
       FROM food_current f WHERE f.id = ? AND l.barcode = f.source_code AND l.kcal IS NULL RETURNING id`,
      [foodId],
    );
    for (const { id } of lines) await awaitParts(tx, id, true);
    return lines.length;
  });

// --------------------------------------------------------- Corriger (P6)

/** Écrit des corrections. Une valeur égale à l'original, ou un champ vidé, efface sa correction. `quality_note` reste celle de la lecture. */
export const correctFood = (db: Db, foodId: number, values: Partial<Values>): Promise<void> =>
  db.tx(async (tx) => {
    const original = await originalValues(tx, foodId);
    for (const field of NUTRIENTS) {
      const value = values[field];
      if (value === undefined) continue;
      if (value === null || value === original[field])
        await tx.run('DELETE FROM food_correction WHERE food_id = ? AND field = ?', [foodId, field]);
      else await tx.run('INSERT OR REPLACE INTO food_correction (food_id, field, value) VALUES (?, ?, ?)', [foodId, field, value]);
    }
  });

/** « Revenir aux valeurs d'origine ». */
export async function resetFood(db: Db, foodId: number): Promise<void> {
  await db.run('DELETE FROM food_correction WHERE food_id = ?', [foodId]);
}

/** La fiche sans ses corrections, pour les montrer en regard. */
export async function originalValues(db: Db, foodId: number): Promise<Values> {
  const values = await db.get<Values>(`SELECT ${VALUES} FROM food WHERE id = ?`, [foodId]);
  if (!values) throw new Error('Cet aliment n’existe plus.');
  return values;
}

/** Cette ligne, et elle seule, relit sa fiche (P6). */
export async function rereadLine(db: Db, lineId: number): Promise<void> {
  await db.run(
    `UPDATE entry_line AS l SET ${NUTRIENTS.map((n) => `${n} = f.${n}`)}
     FROM food_current f WHERE l.id = ? AND f.id = l.food_id AND f.basis = l.basis`,
    [lineId],
  );
}
