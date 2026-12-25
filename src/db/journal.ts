import { entryName } from '../core/entryName.ts';
import { mealAt } from '../core/meal.ts';
import { baseUnit, changeUnit, PORTIONS, quantityToAdd } from '../core/measure.ts';
import { lineAmounts } from '../core/nutrition.ts';
import { gramsOf, rebalance, servedGrams } from '../core/portion.ts';
import {
  type DayTotal,
  type Entry,
  type EntryLine,
  type EntryTotal,
  type Food,
  type LineOrigin,
  NUTRIENTS,
  type Quantity,
  type Values,
} from '../core/types.ts';
import type { Db, Row } from './db.ts';
import { quantitiesToAdd } from './foods.ts';

/** Dans ma part (J3) : `quantity`, et `amounts`, ce que la ligne apporte. */
export interface LineView extends EntryLine {
  amounts: Values;
  /** La photo de son emballage (A19). */
  image_url: string | null;
}

/** De quoi montrer un repas, dans l'ordre de J27. Rien de tout ça : ses deux aliments les plus caloriques. */
export interface Picture {
  /** Le nom d'une photo rangée (D12) : celle du repas, sinon celle de ma recette. */
  photo: string | null;
  /** La recette de la bibliothèque dont il vient : 'mealdb:53006'. */
  dish: string | null;
  /** L'adresse de la photo d'un emballage. */
  pack: string | null;
}

export interface EntryView {
  entry: Entry;
  title: string;
  lines: LineView[];
  total: EntryTotal;
  /** Ce que pèse ma part, en grammes ; null : une ligne se compte à la pièce, sans poids (J3, J37). */
  grams: number | null;
  picture: Picture;
}

export interface DayView {
  day: string;
  total: DayTotal | null;
  entries: EntryView[];
}

export type NewEntry = Pick<Entry, 'day' | 'time'> &
  Partial<Pick<Entry, 'meal' | 'name' | 'portions' | 'needs_review' | 'photo_file' | 'from_recipe' | 'loss_g'>>;

export type EntryPatch = Partial<Pick<Entry, 'name' | 'day' | 'time' | 'meal' | 'portions'>>;

/** L'entrée telle qu'en base avant une suppression, pour « Annuler » (J15). */
export interface Snapshot extends Kept {
  /** L'entrée a été emportée. */
  gone: boolean;
  /** Restée, elle a perdu les lignes `out` et gagné les lignes `born` ; `after` : ce qu'elle était juste après. */
  change?: { out: readonly number[]; born: readonly number[]; after: Kept };
}

export interface Kept {
  entry: Row;
  lines: Row[];
  analyses: Row[];
}

const VALUES = NUTRIENTS.join(', ');
/** Valeurs relues dans la fiche `f` ; disparue ou comptée autrement, celles de la ligne `l` restent (J16). */
export const REREAD = NUTRIENTS.map((n) => `IIF(f.id IS NULL, l.${n}, f.${n}) AS ${n}`).join(', ');
export const ITS_FOOD = 'LEFT JOIN food_current f ON f.id = l.food_id AND f.basis = l.basis';
/** Ce qu'une copie reprend de la ligne ; les valeurs, elle les relit. */
const KEPT = ['position', 'food_id', 'barcode', 'name', 'quantity', 'unit_label', 'unit_amount', 'basis', 'origin', 'from_food_id'];
const LINE = ['id', 'entry_id', ...KEPT, ...NUTRIENTS].map((c) => `l.${c}`).join(', ');

// ------------------------------------------------------------------ Lire

async function read(db: Db, column: 'day' | 'id', value: string | number): Promise<EntryView[]> {
  // Demandées d'un coup, les lectures se suivent dans la file : aucune écriture ne passe entre elles.
  const [entries, lines, totals, recipes] = await Promise.all([
    // Par section, puis par heure (J9). Un ancien goûter est dans Midi (J6).
    db.all<Entry>(`SELECT * FROM entry WHERE ${column} = ? ORDER BY CASE meal WHEN 'breakfast' THEN 0 WHEN 'dinner' THEN 2 ELSE 1 END, time, id`, [value]),
    db.all<EntryLine & { image_url: string | null; pack: string | null }>(
      `SELECT ${LINE}, f.image_url, p.image_url AS pack FROM entry e JOIN entry_line l ON l.entry_id = e.id
       LEFT JOIN food f ON f.id = l.food_id LEFT JOIN food p ON p.id = l.from_food_id
       WHERE e.${column} = ? ORDER BY l.position, l.id`,
      [value],
    ),
    db.all<EntryTotal>(`SELECT * FROM entry_total WHERE ${column === 'id' ? 'entry_id' : 'day'} = ?`, [value]),
    db.all<{ id: number; photo_file: string | null; dish: string | null }>(
      `SELECT e.id, r.photo_file, IIF(r.source = 'mealdb', 'mealdb:' || r.source_ref, NULL) AS dish
       FROM entry e JOIN recipe r ON e.from_recipe = 'recipe:' || r.id WHERE e.${column} = ?`,
      [value],
    ),
  ]);
  return entries.map((entry) => {
    const own = lines
      .filter((line) => line.entry_id === entry.id)
      .map(({ quantity, ...line }) => ({ ...line, quantity: quantity * entry.portions }));
    const recipe = recipes.find(({ id }) => id === entry.id);
    return {
      entry,
      title: entryName(entry.name, own.map((line) => line.name)),
      lines: own.map(({ pack, ...line }) => ({ ...line, amounts: lineAmounts(line) })),
      total: totals.find((total) => total.entry_id === entry.id)!,
      grams: servedGrams(own, entry.loss_g * entry.portions),
      picture: {
        photo: entry.photo_file ?? recipe?.photo_file ?? null,
        dish: recipe ? recipe.dish : entry.from_recipe?.startsWith('mealdb:') ? entry.from_recipe : null,
        pack: own.find(({ pack }) => pack)?.pack ?? (own.length === 1 ? own[0]!.image_url : null),
      },
    };
  });
}

/** Les entrées d'un jour, par section puis par heure (J9). */
export async function dayView(db: Db, day: string): Promise<DayView> {
  const [entries, total] = await Promise.all([
    read(db, 'day', day),
    db.get<DayTotal>('SELECT * FROM day_total WHERE day = ?', [day]),
  ]);
  return { day, total: total ?? null, entries };
}

export async function entryView(db: Db, entryId: number): Promise<EntryView | null> {
  const [entry] = await read(db, 'id', entryId);
  return entry ?? null;
}

// ----------------------------------------------------------------- Noter

/** Sans section donnée, elle se déduit de l'heure (J6). */
export async function createEntry(db: Db, entry: NewEntry): Promise<number> {
  const { day, time, meal = mealAt(time), name = '', portions = 1, needs_review = 0, photo_file = null, from_recipe = null, loss_g = 0 } = entry;
  const { lastId } = await db.run(
    'INSERT INTO entry (day, time, meal, name, portions, needs_review, photo_file, from_recipe, loss_g) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [day, time, meal, name, portions, needs_review, photo_file, from_recipe, loss_g],
  );
  return lastId;
}

/**
 * La place d'une ligne de plus : après les autres, et au-delà des rangs de la réponse de l'IA. Celle d'une ligne retirée
 * lui donnerait ses alternatives (I10).
 */
export async function nextPosition(tx: Db, entryId: number): Promise<number> {
  const row = await tx.get<{ next: number }>(
    `SELECT MAX(COALESCE((SELECT MAX(position) + 1 FROM entry_line WHERE entry_id = ?1), 0),
       COALESCE((SELECT MAX(json_array_length(response, '$.lignes')) FROM analysis
                 WHERE entry_id = ?1 AND kind <> 'correction' AND state = 'done'), 0)) AS next`,
    [entryId],
  );
  return row!.next;
}

/** Ce qu'une ligne ajoutée peut dire d'autre. `from` : l'emballage décomposé d'où elle vient (P14). */
interface Added {
  origin?: LineOrigin;
  from?: number | null;
}

/**
 * Ajoute des lignes à la fin, aux valeurs actuelles des fiches : elles ne les reliront plus (D3). Les quantités sont celles de ma part (J3).
 * À la main, elles annulent l'attente (I12). Rend les lignes.
 */
export const addFoods = (
  db: Db,
  entryId: number,
  foods: readonly { foodId: number; q: Quantity }[],
  { origin = 'user', from = null }: Added = {},
): Promise<number[]> =>
  db.tx(async (tx) => {
    const first = await nextPosition(tx, entryId);
    const ids: number[] = [];
    for (const [i, { foodId, q }] of foods.entries()) {
      const { changes, lastId } = await tx.run(
        `INSERT INTO entry_line (entry_id, position, quantity, unit_label, unit_amount, origin, from_food_id, food_id, name, basis, ${VALUES})
         SELECT ?1, ?2, ?3 / (SELECT portions FROM entry WHERE id = ?1), ?4, ?5, ?6, ?7, id, name, basis, ${VALUES}
         FROM food_current WHERE id = ?8`,
        [entryId, first + i, q.quantity, q.unit_label, q.unit_amount, origin, from, foodId],
      );
      if (!changes) throw new Error('Cet aliment n’existe plus.');
      ids.push(lastId);
    }
    if (origin === 'user') await addedByHand(tx, entryId);
    return ids;
  });

export const addFood = async (db: Db, entryId: number, foodId: number, q: Quantity, origin?: LineOrigin): Promise<number> =>
  (await addFoods(db, entryId, [{ foodId, q }], origin && { origin }))[0]!;

/** Une ligne saisie à la main lève le « ≈ » (I9) et annule l'attente de l'IA (I12). */
export async function addedByHand(tx: Db, entryId: number): Promise<void> {
  await markReviewed(tx, entryId);
  await tx.run(
    "UPDATE analysis SET state = 'cancelled' WHERE entry_id = ? AND kind <> 'correction' AND state IN ('waiting', 'running', 'answered')",
    [entryId],
  );
}

// -------------------------------------------------------------- Modifier

/** Changer l'heure redéduit la section ; changer la section laisse l'heure (J7). Un nom vide revient à celui des lignes (J8). */
export const setEntry = (db: Db, entryId: number, patch: EntryPatch): Promise<void> =>
  db.tx(async (tx) => {
    const { name, day, time, meal = time && mealAt(time), portions } = patch;
    await tx.run(
      `UPDATE entry SET name = COALESCE(?, name), day = COALESCE(?, day), time = COALESCE(?, time),
         meal = COALESCE(?, meal), portions = COALESCE(?, portions) WHERE id = ?`,
      [name ?? null, day ?? null, time ?? null, meal ?? null, portions ?? null, entryId],
    );
    if (portions !== undefined && (await absorbPortions(tx, entryId))) {
      await tx.run("UPDATE entry_line SET origin = 'user' WHERE entry_id = ?", [entryId]);
      await markReviewed(tx, entryId);
    }
  });

const entryOf = async (tx: Db, lineId: number) =>
  (await tx.get<{ entry_id: number }>('SELECT entry_id FROM entry_line WHERE id = ?', [lineId]))?.entry_id;

/** La quantité d'une ligne, dans ma part (J3). */
export const setQuantity = (db: Db, lineId: number, q: Quantity): Promise<void> =>
  db.tx(async (tx) => {
    const entryId = await entryOf(tx, lineId);
    if (entryId === undefined) return;
    await tx.run(
      `UPDATE entry_line SET quantity = ? / (SELECT portions FROM entry WHERE id = entry_id), unit_label = ?, unit_amount = ?, origin = 'user'
       WHERE id = ?`,
      [q.quantity, q.unit_label, q.unit_amount, lineId],
    );
    await markReviewed(tx, entryId);
  });

/** « Pour 100 g » (J36) : cette ligne passe à tant de grammes pour 100 g de la part, qui ne bouge pas ; les autres se partagent le reste. */
export const setPer100 = (db: Db, lineId: number, per100: number): Promise<void> =>
  db.tx(async (tx) => {
    const entryId = await entryOf(tx, lineId);
    const view = entryId === undefined ? null : await entryView(tx, entryId);
    if (!view || view.grams === null) return;
    const grams = rebalance(view.lines, view.grams, lineId, per100);
    for (const line of view.lines) {
      const quantity = (line.quantity * grams.get(line.id)!) / gramsOf(line)! / view.entry.portions;
      await tx.run("UPDATE entry_line SET quantity = ?, origin = 'user' WHERE id = ?", [quantity, line.id]);
    }
    await markReviewed(tx, view.entry.id);
  });

/** Ma part, en grammes (J3) : ce sont les portions qui changent, de 0,05 à 50. */
export const setGrams = (db: Db, entryId: number, grams: number): Promise<void> =>
  db.tx(async (tx) => {
    const view = await entryView(tx, entryId);
    if (!view?.grams) return;
    const portions = (view.entry.portions * grams) / view.grams;
    await setEntry(tx, entryId, { portions: Math.min(Math.max(portions, PORTIONS.min), PORTIONS.max) });
  });

/** Un plat pesé cuit rejoint cette entrée : ce que la cuisson lui a fait perdre s'ajoute, dans ma part (J37). */
export async function addLoss(tx: Db, entryId: number, grams: number): Promise<void> {
  if (grams) await tx.run('UPDATE entry SET loss_g = loss_g + ? / portions WHERE id = ?', [grams, entryId]);
}

/** Un emballage que Claude détaille : les lignes nées de `job` le retiennent, comme celles de sa liste (A20, P14). */
export async function bornFromPack<T>(tx: Db, entryId: number, foodId: number, job: () => Promise<T>): Promise<T> {
  // Par son aliment aussi : celle qui remplace une ligne retirée peut reprendre son numéro et sa place.
  const read = () => tx.all<{ id: number; food_id: number | null; name: string }>('SELECT id, food_id, name FROM entry_line WHERE entry_id = ?', [entryId]);
  const before = new Set((await read()).map((line) => JSON.stringify(line)));
  const result = await job();
  const born = (await read()).filter((line) => !before.has(JSON.stringify(line)));
  await tx.batch('UPDATE entry_line SET from_food_id = ? WHERE id = ?', born.map(({ id }) => [foodId, id]));
  return result;
}

/** Garde le poids ; vers une fiche à la pièce, la quantité devient 1 (J13). */
export const changeFood = (db: Db, lineId: number, foodId: number): Promise<void> =>
  db.tx(async (tx) => {
    const line = await tx.get<EntryLine>('SELECT * FROM entry_line WHERE id = ?', [lineId]);
    const food = await tx.get<Food>('SELECT * FROM food_current WHERE id = ?', [foodId]);
    if (!line || !food) throw new Error(`${line ? 'Cet aliment' : 'Cette ligne'} n’existe plus.`);
    const q = await keptQuantity(tx, line, food); // avant que la ligne ne devienne « la dernière notée »
    // Sans son code, un produit en attente sort de la file des codes à chercher.
    await tx.run(
      `UPDATE entry_line SET barcode = NULL, quantity = ?, unit_label = ?, unit_amount = ?, origin = 'user', (food_id, name, basis, ${VALUES}) =
         (SELECT id, name, basis, ${VALUES} FROM food_current WHERE id = ?) WHERE id = ?`,
      [q.quantity, q.unit_label, q.unit_amount, foodId, lineId],
    );
    await markReviewed(tx, line.entry_id);
  });

/** La quantité d'une ligne qui change d'aliment (J13). */
export async function keptQuantity(tx: Db, line: Quantity & Pick<EntryLine, 'basis'>, food: Food): Promise<Quantity> {
  if (food.basis === 'piece') return quantityToAdd('piece', []);
  if (line.basis === 'piece') return (await quantitiesToAdd(tx, [food.id])).get(food.id)!; // pas de poids à garder
  return changeUnit(line, baseUnit(food.basis));
}

/** La première modification à la main lève le « ≈ » (I9). */
const markReviewed = (tx: Db, entryId: number) => tx.run('UPDATE entry SET needs_review = 0 WHERE id = ?', [entryId]);

/** Une ligne seule prend les portions à son compte (J4). Rend vrai si c'était le cas. */
export async function absorbPortions(tx: Db, entryId: number): Promise<boolean> {
  const { changes } = await tx.run(
    `UPDATE entry_line SET quantity = quantity * (SELECT portions FROM entry WHERE id = entry_id)
     WHERE entry_id = ?1 AND (SELECT COUNT(*) FROM entry_line WHERE entry_id = ?1) = 1`,
    [entryId],
  );
  // Son poids est alors celui de la ligne, même si le plat avait été pesé cuit.
  if (changes) await tx.run('UPDATE entry SET portions = 1, loss_g = 0 WHERE id = ?', [entryId]);
  return changes > 0;
}

// ---------------------------------------------------- Supprimer, annuler

/** L'entrée, ses lignes et ses analyses, telles qu'en base : de quoi tout remettre. */
export async function snapshot(tx: Db, entryId: number): Promise<Kept | undefined> {
  const entry = await tx.get('SELECT * FROM entry WHERE id = ?', [entryId]);
  const lines = await tx.all(`SELECT ${LINE} FROM entry_line l WHERE entry_id = ? ORDER BY id`, [entryId]);
  const analyses = await tx.all('SELECT * FROM analysis WHERE entry_id = ? ORDER BY id', [entryId]);
  return entry && { entry, lines, analyses };
}

export const removeEntry = (db: Db, entryId: number): Promise<Snapshot> =>
  db.tx(async (tx) => {
    const before = await snapshot(tx, entryId);
    if (!before) throw new Error('Cette entrée n’existe plus.');
    await removeEntries(tx, [entryId]);
    return { ...before, gone: true };
  });

/** Fait `job`, qui retire les lignes `out` et rend celles qu'il a mises à la place, et retient de quoi l'annuler (J15). */
export async function undoable(tx: Db, entryId: number, out: readonly number[], job: () => Promise<number[]>): Promise<Snapshot> {
  const before = await snapshot(tx, entryId);
  if (!before) throw new Error('Cette entrée n’existe plus.');
  const born = await job();
  return { ...before, gone: false, change: { out, born, after: (await snapshot(tx, entryId))! } };
}

/** Remplace des lignes par celles que fait `add`, à leur place : ce qui les suit reste après. Rend les nouvelles. */
export async function replaceLines(tx: Db, entryId: number, lineIds: readonly number[], add: () => Promise<number[]>): Promise<number[]> {
  const old = JSON.stringify(lineIds);
  const first = await tx.get<{ position: number }>(
    'SELECT position FROM entry_line WHERE id IN (SELECT value FROM json_each(?)) ORDER BY position, id LIMIT 1',
    [old],
  );
  if (!first) throw new Error('Ces lignes n’existent plus.');
  const added = await add();
  await tx.run('DELETE FROM entry_line WHERE id IN (SELECT value FROM json_each(?))', [old]);
  await tx.run(
    'UPDATE entry_line SET position = position + ?3 WHERE entry_id = ?1 AND position > ?2 AND id NOT IN (SELECT value FROM json_each(?4))',
    [entryId, first.position, added.length, JSON.stringify(added)],
  );
  await tx.batch('UPDATE entry_line SET position = ? WHERE id = ?', added.map((id, i) => [first.position + i, id]));
  return added;
}

/** Retirer la dernière ligne supprime l'entrée (J1) ; l'avant-dernière, celle qui reste absorbe les portions (J4). */
export const removeLine = (db: Db, lineId: number): Promise<Snapshot> =>
  db.tx(async (tx) => {
    const line = await tx.get<{ entry_id: number; alone: 0 | 1 }>(
      'SELECT entry_id, NOT EXISTS (SELECT 1 FROM entry_line WHERE entry_id = l.entry_id AND id <> l.id) AS alone FROM entry_line l WHERE id = ?',
      [lineId],
    );
    if (!line) throw new Error('Cette ligne n’existe plus.');
    if (line.alone) return removeEntry(tx, line.entry_id);
    return undoable(tx, line.entry_id, [lineId], async () => {
      await tx.run('DELETE FROM entry_line WHERE id = ?', [lineId]);
      await absorbPortions(tx, line.entry_id);
      await markReviewed(tx, line.entry_id);
      return [];
    });
  });

/** Remet une ligne de table à l'identique. Son identifiant a pu servir entre-temps : elle en reçoit alors un neuf. */
export async function put(
  tx: Db,
  table: 'entry' | 'entry_line' | 'analysis' | 'recipe' | 'recipe_line',
  row: Row,
): Promise<number> {
  const columns = Object.keys(row);
  const values = columns.map((column, i) => {
    if (column === 'id') return `NULLIF(?${i + 1}, (SELECT id FROM ${table} WHERE id = ?${i + 1}))`;
    if (column === 'food_id' || column === 'from_food_id') return `(SELECT id FROM food WHERE id = ?${i + 1})`; // la fiche a pu disparaître
    return `?${i + 1}`;
  });
  const { lastId } = await tx.run(`INSERT INTO ${table} (${columns}) VALUES (${values})`, Object.values(row));
  return lastId;
}

/**
 * « Annuler ». Une entrée emportée revient entière. Restée, elle ne reprend que ses lignes si autre chose a changé depuis : un ajout, une part,
 * un nouveau jour tiennent.
 */
export const restore = (db: Db, { gone, change, ...before }: Snapshot): Promise<void> =>
  db.tx(async (tx) => {
    const id = before.entry.id as number;
    const found = await snapshot(tx, id);
    if (same(found, before) && JSON.stringify(found!.analyses) === JSON.stringify(before.analyses)) return; // déjà annulé
    const there = !gone && found?.entry.created_at === before.entry.created_at ? found : undefined;
    if (there && change && !same(there, change.after)) return putBack(tx, before, change, there);
    if (there) await removeEntries(tx, [id]);
    const entry_id = await put(tx, 'entry', before.entry);
    for (const row of before.lines) await put(tx, 'entry_line', { ...row, entry_id });
    // L'entrée est restée : ses analyses ont pu avancer depuis, ne pas les ramener en arrière.
    for (const analysis of (there ?? before).analyses) await put(tx, 'analysis', { ...analysis, entry_id });
  });

const same = (a: Kept | undefined, b: Kept) => JSON.stringify([a?.entry, a?.lines]) === JSON.stringify([b.entry, b.lines]);

/** Les lignes parties, seules. Elles reprennent la place de celles qui les avaient remplacées, au poids que celles-ci font maintenant. */
async function putBack(tx: Db, before: Kept, { out, born, after }: NonNullable<Snapshot['change']>, now: Kept): Promise<void> {
  const id = before.entry.id as number;
  const those = ({ lines }: Kept, ids: readonly number[]) => lines.filter((line) => ids.includes(line.id as number));
  const weigh = (kept: Kept) => those(kept, born).reduce((sum, line) => sum + (line.quantity as number) * (line.unit_amount as number), 0);
  const left = those(now, born).map((line) => line.id as number);
  if (born.length && !left.length) return; // retirées depuis, ou déjà annulé
  const { portions, loss_g, name } = before.entry as unknown as Entry;
  // Celle qui restait a pris les portions à son compte (J4) : elles aussi, et leur perte à la cuisson avec.
  const absorbed = after.entry.portions !== portions || after.entry.loss_g !== loss_g;
  const factor = (absorbed ? portions : 1) * (born.length ? weigh(now) / weigh(after) : 1);
  const back = async () => {
    const ids: number[] = [];
    for (const line of those(before, out)) ids.push(await put(tx, 'entry_line', { ...line, quantity: (line.quantity as number) * factor }));
    return ids;
  };
  await (left.length ? replaceLines(tx, id, left, back) : back());
  if (absorbed) await addLoss(tx, id, loss_g * portions);
  if (now.entry.name === after.entry.name) await tx.run('UPDATE entry SET name = ? WHERE id = ?', [name, id]);
  await absorbPortions(tx, id);
}

export async function removeEntries(db: Db, ids: readonly number[]): Promise<void> {
  await db.run('DELETE FROM entry WHERE id IN (SELECT value FROM json_each(?))', [JSON.stringify(ids)]);
}

// ---------------------------------------------------------------- Copier

/**
 * Copie des entrées vers un jour, aux mêmes heures ou à `time`, valeurs relues dans les fiches (J16 à J18).
 * Une entrée en attente ne se copie pas : `pending` les compte. Les photos ne suivent pas.
 */
export const copyEntries = (
  db: Db,
  entryIds: readonly number[],
  to: { day: string; time?: string },
): Promise<{ created: number[]; pending: number }> =>
  db.tx(async (tx) => {
    // Pas la vue entry_total : une liste d'identifiants la ferait calculer en entier.
    // Recopiées dans l'ordre où elles ont été notées, elles laissent « Déjà utilisés » dans le sien (A10).
    const sources = await tx.all<Entry & { pending: 0 | 1 }>(
      `SELECT *, NOT EXISTS (SELECT 1 FROM entry_line WHERE entry_id = e.id) AS pending
       FROM entry e WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id`,
      [JSON.stringify(entryIds)],
    );
    const created: number[] = [];
    for (const { id, pending, name, portions, needs_review, from_recipe, loss_g, ...source } of sources) {
      if (pending) continue;
      const when = to.time ? { time: to.time } : { time: source.time, meal: source.meal };
      const copy = await createEntry(tx, { day: to.day, ...when, name, portions, needs_review, from_recipe, loss_g });
      await tx.run(
        `INSERT INTO entry_line (entry_id, ${KEPT}, ${VALUES})
         SELECT ?, ${KEPT.map((c) => `l.${c}`)}, ${REREAD}
         FROM entry_line l ${ITS_FOOD}
         WHERE l.entry_id = ? ORDER BY l.id`,
        [copy, id],
      );
      created.push(copy);
    }
    return { created, pending: sources.length - created.length };
  });

/** « Copier vers… » (J22) : un ou plusieurs jours, aux mêmes heures, tout ou rien. */
export const copyTo = (
  db: Db,
  entryIds: readonly number[],
  days: readonly string[],
): Promise<{ created: number[]; pending: number }> =>
  db.tx(async (tx) => {
    const created: number[] = [];
    let pending = 0;
    for (const day of new Set(days)) {
      const copy = await copyEntries(tx, entryIds, { day });
      created.push(...copy.created);
      pending = copy.pending; // les mêmes chaque jour
    }
    return { created, pending };
  });

/** Combien d'entrées d'un jour se copient : à zéro, « Copier d'hier » ne se propose pas. */
export async function copyable(db: Db, day: string): Promise<number> {
  const row = await db.get<{ n: number }>(
    'SELECT COUNT(DISTINCT e.id) AS n FROM entry e JOIN entry_line l ON l.entry_id = e.id WHERE e.day = ?',
    [day],
  );
  return row!.n;
}

/** « Copier d'hier » (J17). */
export async function copyDay(db: Db, from: string, to: string): Promise<{ created: number[]; pending: number }> {
  const entries = await db.all<{ id: number }>('SELECT id FROM entry WHERE day = ?', [from]);
  return copyEntries(db, entries.map((entry) => entry.id), { day: to });
}
