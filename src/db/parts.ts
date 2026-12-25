/** Un emballage et ses aliments (P13, P14) : l'un remplace les autres dans un repas, sans toucher aux lignes d'à côté. */
import type { Share } from '../core/decompose.ts';
import { gramsOf } from '../core/portion.ts';
import { type Basis, type FoodUnit, NUTRIENTS, type Quantity, type Values } from '../core/types.ts';
import type { Db } from './db.ts';
import { absorbPortions, addFood, addFoods, entryView, replaceLines, undoable, type LineView, type Snapshot } from './journal.ts';
import { clearState, readState, writeState } from './state.ts';

/** Un emballage dans un repas : ses aliments, ou lui en une ligne. */
export interface Packaging {
  foodId: number;
  name: string;
  /** Les lignes qui en viennent, ou la sienne. */
  lineIds: number[];
  /** Ce qu'elles pèsent dans ma part, dans l'unité de l'étiquette : 1 ml vaut 1 g (A13). */
  grams: number;
  unit: 'g' | 'ml';
  /** Ce que dit son étiquette pour ce poids ; null : elle ne dit pas les calories (P14). */
  kcal: number | null;
  /** Aliment par aliment. Sinon il est noté tel quel, et `canSplit` dit s'il peut se décomposer. */
  split: boolean;
  /** true : ses parts sont connues. false : sa liste d'ingrédients n'y suffit pas. null : elle n'a jamais été lue. */
  canSplit: boolean | null;
}

/** Sa liste a été lue, qu'elle ait suffi ou non : `shares` vide, il se note tel quel. Calculé une fois, rejoué sans réseau (P13). */
export const saveParts = (db: Db, foodId: number, shares: readonly Share[]): Promise<void> =>
  db.tx(async (tx) => {
    await tx.run('DELETE FROM food_part WHERE food_id = ?', [foodId]);
    await tx.batch(
      `INSERT INTO food_part (food_id, position, part_id, share)
       SELECT ?1, ?2, id, ?4 FROM food WHERE source = 'ciqual' AND source_code = ?3`,
      shares.map(({ code, share }, position) => [foodId, position, code, share]),
    );
    const { n } = (await tx.get<{ n: number }>('SELECT COUNT(*) AS n FROM food_part WHERE food_id = ?', [foodId]))!;
    // Un aliment sorti de Ciqual, et les parts ne font plus 1 : mieux vaut aucune décomposition qu'une fausse.
    if (n < shares.length) await tx.run('DELETE FROM food_part WHERE food_id = ?', [foodId]);
    await tx.run("UPDATE food SET parts_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?", [foodId]);
  });

/** Ses aliments, du plus lourd au plus léger. Vide : pas décomposé. */
export const partsOf = (db: Db, foodId: number): Promise<{ part_id: number; share: number; name: string }[]> =>
  db.all('SELECT p.part_id, p.share, f.name FROM food_part p JOIN food f ON f.id = p.part_id WHERE p.food_id = ? ORDER BY p.position', [foodId]);

/** Ce qu'a donné la lecture de sa liste : ses aliments, ou qu'elle n'y suffit pas. null : elle n'a jamais été lue. */
export async function listOf(db: Db, foodId: number): Promise<'parts' | 'short' | null> {
  const food = await db.get<{ parts_at: string | null; parts: number }>(
    'SELECT parts_at, (SELECT COUNT(*) FROM food_part WHERE food_id = food.id) AS parts FROM food WHERE id = ?',
    [foodId],
  );
  return food?.parts ? 'parts' : food?.parts_at === null ? null : 'short';
}

/** Les fiches Ciqual de ces codes : ce que le calage compare à l'étiquette. Corrections comprises, comme les lignes qu'il donnera (D3). */
export async function ciqualCards(db: Db, codes: readonly string[]): Promise<Map<string, Values>> {
  const rows = await db.all<Values & { code: string }>(
    `SELECT source_code AS code, ${NUTRIENTS} FROM food_current WHERE source = 'ciqual' AND source_code IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(codes)],
  );
  return new Map(rows.map(({ code, ...values }) => [code, values]));
}

type Printed = readonly Pick<FoodUnit, 'label' | 'amount' | 'origin'>[];

/** La portion de l'emballage, sinon son contenu entier jusqu'à 500 g. */
function printedPart(units: Printed) {
  const printed = units.filter(({ origin }) => origin === 'package');
  return printed.find(({ label }) => label.startsWith('part')) ?? printed.find(({ label, amount }) => label.startsWith('paquet') && amount <= 500);
}

/** Ce que pèse sa part (P14) : la portion de l'emballage, sinon son contenu entier jusqu'à 500 g, sinon 300 g. */
export const partGrams = (units: Printed): number => printedPart(units)?.amount ?? 300;

/** Sa part, telle qu'elle se propose : dans la mesure de l'emballage qui la dit, sinon au poids. */
export function partQuantity(units: Printed, basis: Basis): Quantity {
  const part = printedPart(units);
  return part ? { quantity: 1, unit_label: part.label, unit_amount: part.amount } : { quantity: partGrams(units), unit_label: basis, unit_amount: 1 };
}

/**
 * Ajoute un produit : ses aliments s'ils sont connus (A17), sinon une ligne, tel quel. `q` dans ma part. Rend ses lignes, et si c'est aliment par
 * aliment ; sinon, l'écriture finie, `splitSoon` (off/parts.ts) lit la liste d'un plat préparé (P13).
 */
export const addPackaged = (db: Db, entryId: number, foodId: number, q: Quantity): Promise<{ lineIds: number[]; split: boolean }> =>
  db.tx(async (tx) => {
    const parts = await partsOf(tx, foodId);
    if (!parts.length) return { lineIds: [await addFood(tx, entryId, foodId, q)], split: false };
    const lineIds = await addFoods(tx, entryId, weighed(parts, q.quantity * q.unit_amount), { from: foodId });
    await nameAfter(tx, entryId, foodId);
    return { lineIds, split: true };
  });

const weighed = (parts: readonly { part_id: number; share: number }[], grams: number) =>
  parts.map(({ part_id, share }) => ({ foodId: part_id, q: { quantity: share * grams, unit_label: 'g', unit_amount: 1 } }));

/** Seul dans son repas, il lui donne son nom : ses aliments, eux, ne diraient pas ce que c'était (A17). */
async function nameAfter(tx: Db, entryId: number, foodId: number): Promise<void> {
  await tx.run(
    `UPDATE entry SET name = (SELECT name FROM food WHERE id = ?2) WHERE id = ?1 AND name = ''
       AND NOT EXISTS (SELECT 1 FROM entry_line WHERE entry_id = ?1 AND from_food_id IS NOT ?2)`,
    [entryId, foodId],
  );
}

/** Les emballages d'un repas, décomposés ou non, dans l'ordre des lignes. Un produit qui n'est pas un plat préparé n'y est pas. */
export async function packagingsOf(db: Db, entryId: number): Promise<Packaging[]> {
  const view = await entryView(db, entryId);
  if (!view) return [];
  const cards = await db.all<{ id: number; name: string; unit: 'g' | 'ml'; kcal: number | null; parts_at: string | null; parts: number }>(
    `SELECT f.id, f.name, f.basis AS unit, f.kcal, f.parts_at, (SELECT COUNT(*) FROM food_part WHERE food_id = f.id) AS parts
     FROM food_current f WHERE f.is_dish AND f.id IN (
       SELECT food_id FROM entry_line WHERE entry_id = ?1 UNION SELECT from_food_id FROM entry_line WHERE entry_id = ?1)`,
    [entryId],
  );
  const packagings = cards.flatMap((card): (Packaging & { at: number })[] => {
    const describe = (lines: readonly LineView[], split: boolean) => {
      const grams = lines.reduce((sum, line) => sum + (gramsOf(line) ?? 0), 0);
      if (!grams) return [];
      return [{
        ...{ foodId: card.id, name: card.name, unit: card.unit, lineIds: lines.map(({ id }) => id), grams, split, at: view.lines.indexOf(lines[0]!) },
        kcal: card.kcal === null ? null : (card.kcal * grams) / 100,
        canSplit: card.parts > 0 ? true : card.parts_at === null ? null : false,
      }];
    };
    return [
      ...describe(view.lines.filter((line) => line.from_food_id === card.id), true),
      ...view.lines.filter((line) => line.food_id === card.id).flatMap((line) => describe([line], false)),
    ];
  });
  return packagings.sort((a, b) => a.at - b.at).map(({ at, ...packaging }) => packaging);
}

/** « Revenir à l'étiquette » : le produit en une ligne, au poids que font ses aliments, et eux seuls s'en vont (P14). */
export const toLabel = (db: Db, entryId: number, foodId: number): Promise<Snapshot> =>
  db.tx(async (tx) => {
    const packaging = (await packagingsOf(tx, entryId)).find((one) => one.foodId === foodId && one.split);
    if (!packaging) throw new Error('Cet emballage n’est plus dans ce repas.');
    const { lineIds, grams, unit } = packaging;
    return undoable(tx, entryId, lineIds, async () => {
      const line = await replaceLines(tx, entryId, lineIds, () => addFoods(tx, entryId, [{ foodId, q: { quantity: grams, unit_label: unit, unit_amount: 1 } }]));
      // Il ne reste que lui : son nom se lit sur sa ligne, comme s'il avait été noté tel quel.
      if (await absorbPortions(tx, entryId)) await tx.run("UPDATE entry SET name = '' WHERE id = ?1 AND name = (SELECT name FROM food WHERE id = ?2)", [entryId, foodId]);
      return line;
    });
  });

/** « Décomposer » : l'inverse. null : ses parts ne sont pas connues, rien n'a bougé. */
export const toParts = (db: Db, lineId: number): Promise<Snapshot | null> =>
  db.tx(async (tx) => {
    const line = await tx.get<{ entry_id: number }>('SELECT entry_id FROM entry_line WHERE id = ?', [lineId]);
    const packaging = line && (await packagingsOf(tx, line.entry_id)).find((one) => !one.split && one.lineIds[0] === lineId);
    if (!packaging) throw new Error('Cette ligne n’existe plus.');
    const { foodId, grams } = packaging;
    const parts = await partsOf(tx, foodId);
    if (!parts.length) return null;
    const { entry_id } = line;
    return undoable(tx, entry_id, [lineId], async () => {
      const lines = await replaceLines(tx, entry_id, [lineId], () => addFoods(tx, entry_id, weighed(parts, grams), { from: foodId }));
      await nameAfter(tx, entry_id, foodId);
      return lines;
    });
  });

// --------------------------------------------- Noté tel quel, sa liste à venir (P13)

/** app_state : les lignes qui se décomposeront si leur liste arrive à temps, et l'état où elles étaient à l'ajout. */
export const WAITING = 'parts.waiting';
type Waiting = Record<string, string>;

/**
 * Une ligne aujourd'hui. `state` : ce que « touchée » veut dire, son produit, son poids, les portions et le nom du repas. Le remplissage d'un
 * code en attente (P8) n'y change rien.
 */
const lineNow = (tx: Db, lineId: number) =>
  tx.get<{ day: string; food_id: number | null; is_dish: 0 | 1 | null; state: string }>(
    `SELECT e.day, l.food_id, f.is_dish,
            json_array(COALESCE(l.barcode, f.source_code), l.quantity * l.unit_amount, e.portions, e.name) AS state
     FROM entry_line l JOIN entry e ON e.id = l.entry_id LEFT JOIN food f ON f.id = l.food_id WHERE l.id = ?`,
    [lineId],
  );

/**
 * Cette ligne attend sa liste. `known` : garde l'état déjà retenu, celui de l'ajout. Rend vrai si c'est un plat préparé dont les aliments
 * manquent encore ; un code en attente se retient aussi, sans qu'on sache ce qu'il cache.
 */
export const awaitParts = (db: Db, lineId: number, known = false): Promise<boolean> =>
  db.tx(async (tx) => {
    const line = await lineNow(tx, lineId);
    if (!line || (line.food_id !== null && (!line.is_dish || (await listOf(tx, line.food_id)) === 'short'))) return false;
    const waiting = (await readState<Waiting>(tx, WAITING)) ?? {};
    if (!known || !(lineId in waiting)) await writeState(tx, WAITING, { ...waiting, [lineId]: line.state });
    return line.food_id !== null;
  });

/**
 * Remplace par leurs aliments les plats en attente dont la liste est lue. Partis, touchés, d'un autre jour ou pas décomposables, ils restent
 * tels quels et ne s'attendent plus. Rend les produits dont la liste reste à lire.
 */
export const splitReady = (db: Db, today: string): Promise<number[]> =>
  db.tx(async (tx) => {
    const waiting = await readState<Waiting>(tx, WAITING);
    if (!waiting) return [];
    const left: Waiting = {};
    const unread = new Set<number>();
    for (const [lineId, state] of Object.entries(waiting)) {
      const line = await lineNow(tx, Number(lineId));
      if (line?.day !== today) continue;
      if (line.food_id === null) left[lineId] = state; // son code se cherche encore : touchée ou non, l'état de l'ajout se garde
      else if (line.is_dish && line.state === state) {
        const list = await listOf(tx, line.food_id);
        if (list === 'parts') await toParts(tx, Number(lineId));
        else if (list === null) {
          left[lineId] = state;
          unread.add(line.food_id);
        }
      }
    }
    await (Object.keys(left).length ? writeState(tx, WAITING, left) : clearState(tx, WAITING));
    return [...unread];
  });
