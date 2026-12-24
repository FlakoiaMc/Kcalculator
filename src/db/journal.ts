import { entryName } from '../core/entryName.ts';
import { mealAt } from '../core/meal.ts';
import { baseUnit, changeUnit, quantityToAdd } from '../core/measure.ts';
import { lineAmounts } from '../core/nutrition.ts';
import {
  type DayTotal,
  type Entry,
  type EntryLine,
  type EntryTotal,
  type Food,
  type LineOrigin,
  MEALS,
  NUTRIENTS,
  type Quantity,
  type Values,
} from '../core/types.ts';
import type { Db, Row } from './db.ts';
import { quantitiesToAdd } from './foods.ts';
import { readState, writeState } from './state.ts';

/** `amounts` : ce qu'apporte la ligne, pour une portion de l'entrée. */
export interface LineView extends EntryLine {
  amounts: Values;
}

export interface EntryView {
  entry: Entry;
  title: string;
  lines: LineView[];
  total: EntryTotal;
}

export interface DayView {
  day: string;
  total: DayTotal | null;
  entries: EntryView[];
}

export type NewEntry = Pick<Entry, 'day' | 'time'> &
  Partial<Pick<Entry, 'meal' | 'name' | 'portions' | 'needs_review' | 'photo_file'>>;

export type EntryPatch = Partial<Pick<Entry, 'name' | 'day' | 'time' | 'meal' | 'portions'>>;

/** L'entrée telle qu'en base avant une suppression, pour « Annuler » (J15). */
export interface Snapshot extends Kept {
  /** L'entrée a été emportée. */
  gone: boolean;
  /** Une ligne seule est partie : laquelle, et ce qui est resté. */
  line?: { id: number; after: Kept };
}

interface Kept {
  entry: Row;
  lines: Row[];
  analyses: Row[];
  /** Née d'une recette, elle n'a encore reçu aucun ajout (R4). */
  fromRecipe: boolean;
}

const VALUES = NUTRIENTS.join(', ');
/** Valeurs relues dans la fiche `f` ; disparue ou comptée autrement, celles de la ligne `l` restent (J16). */
export const REREAD = NUTRIENTS.map((n) => `IIF(f.id IS NULL, l.${n}, f.${n}) AS ${n}`).join(', ');
export const ITS_FOOD = 'LEFT JOIN food_current f ON f.id = l.food_id AND f.basis = l.basis';
/** Ce qu'une copie reprend de la ligne ; les valeurs, elle les relit. */
const KEPT = ['position', 'food_id', 'barcode', 'name', 'quantity', 'unit_label', 'unit_amount', 'basis', 'origin'];
const LINE = ['id', 'entry_id', ...KEPT, ...NUTRIENTS].map((c) => `l.${c}`).join(', ');

// ------------------------------------------------------------------ Lire

async function read(db: Db, column: 'day' | 'id', value: string | number): Promise<EntryView[]> {
  // Demandées d'un coup, les lectures se suivent dans la file : aucune écriture ne passe entre elles.
  const [entries, lines, totals] = await Promise.all([
    // La place d'un repas dans la liste des repas donne son rang (J9).
    db.all<Entry>(`SELECT * FROM entry WHERE ${column} = ? ORDER BY instr('${MEALS}', meal), time, id`, [value]),
    db.all<EntryLine>(
      `SELECT ${LINE} FROM entry e JOIN entry_line l ON l.entry_id = e.id WHERE e.${column} = ? ORDER BY l.position, l.id`,
      [value],
    ),
    db.all<EntryTotal>(`SELECT * FROM entry_total WHERE ${column === 'id' ? 'entry_id' : 'day'} = ?`, [value]),
  ]);
  return entries.map((entry) => {
    const own = lines.filter((line) => line.entry_id === entry.id);
    return {
      entry,
      title: entryName(entry.name, own.map((line) => line.name)),
      lines: own.map((line) => ({ ...line, amounts: lineAmounts(line) })),
      total: totals.find((total) => total.entry_id === entry.id)!,
    };
  });
}

/** Les entrées d'un jour, par repas puis par heure (J9). */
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

/** Sans repas donné, il se déduit de l'heure (J6). */
export async function createEntry(db: Db, entry: NewEntry): Promise<number> {
  const { day, time, meal = mealAt(time), name = '', portions = 1, needs_review = 0, photo_file = null } = entry;
  const { lastId } = await db.run(
    'INSERT INTO entry (day, time, meal, name, portions, needs_review, photo_file) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [day, time, meal, name, portions, needs_review, photo_file],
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

/** Ajoute une ligne à la fin, aux valeurs actuelles de la fiche : elle ne les relira plus (D3). À la main, elle annule l'attente (I12). */
export const addFood = (db: Db, entryId: number, foodId: number, q: Quantity, origin: LineOrigin = 'user') =>
  db.tx(async (tx) => {
    if (origin === 'user') await absorbRecipe(tx, entryId);
    const { changes, lastId } = await tx.run(
      `INSERT INTO entry_line (entry_id, position, quantity, unit_label, unit_amount, origin, food_id, name, basis, ${VALUES})
       SELECT ?1, ?7, ?2, ?3, ?4, ?5, id, name, basis, ${VALUES}
       FROM food_current WHERE id = ?6`,
      [entryId, q.quantity, q.unit_label, q.unit_amount, origin, foodId, await nextPosition(tx, entryId)],
    );
    if (!changes) throw new Error('Cet aliment n’existe plus.');
    if (origin === 'user') await addedByHand(tx, entryId);
    return lastId;
  });

/** Une ligne saisie à la main lève le « ≈ » (I9) et annule l'attente de l'IA (I12). */
export async function addedByHand(tx: Db, entryId: number): Promise<void> {
  await markReviewed(tx, entryId);
  await tx.run(
    "UPDATE analysis SET state = 'cancelled' WHERE entry_id = ? AND kind <> 'correction' AND state IN ('waiting', 'running', 'answered')",
    [entryId],
  );
}

// -------------------------------------------------------------- Modifier

/** Changer l'heure redéduit le repas ; changer le repas laisse l'heure (J7). Un nom vide revient à celui des lignes (J8). */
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

export const setQuantity = (db: Db, lineId: number, q: Quantity): Promise<void> =>
  db.tx(async (tx) => {
    await tx.run(
      "UPDATE entry_line SET quantity = ?, unit_label = ?, unit_amount = ?, origin = 'user' WHERE id = ?",
      [q.quantity, q.unit_label, q.unit_amount, lineId],
    );
    await tx.run('UPDATE entry SET needs_review = 0 WHERE id = (SELECT entry_id FROM entry_line WHERE id = ?)', [lineId]);
  });

/** Garde le poids ; vers une fiche à la pièce, la quantité devient 1 (J13). */
export const changeFood = (db: Db, lineId: number, foodId: number): Promise<void> =>
  db.tx(async (tx) => {
    const line = await tx.get<EntryLine>('SELECT * FROM entry_line WHERE id = ?', [lineId]);
    const food = await tx.get<Food>('SELECT * FROM food_current WHERE id = ?', [foodId]);
    if (!line || !food) throw new Error(`${line ? 'Cet aliment' : 'Cette ligne'} n’existe plus.`);
    const q = await keptQuantity(tx, line, food); // avant que la ligne ne devienne « la dernière notée »
    // Sans son code, un produit en attente sort de la file des codes à chercher.
    await tx.run(
      `UPDATE entry_line SET barcode = NULL, (food_id, name, basis, ${VALUES}) =
         (SELECT id, name, basis, ${VALUES} FROM food_current WHERE id = ?) WHERE id = ?`,
      [foodId, lineId],
    );
    await setQuantity(tx, lineId, q);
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
  if (changes) await tx.run('UPDATE entry SET portions = 1 WHERE id = ?', [entryId]);
  return changes > 0;
}

/**
 * Les entrées nées d'une recette, avec leur heure de création : la base réemploie les identifiants. Rien d'autre ne les
 * distingue d'une entrée saisie à la main, dont les portions restent (J3).
 */
const FROM_RECIPE = 'entry.from_recipe';

export async function markFromRecipe(tx: Db, entryId: number): Promise<void> {
  const known = (await readState<Record<string, string>>(tx, FROM_RECIPE)) ?? {};
  const there = await tx.all<{ id: number; created_at: string }>(
    'SELECT id, created_at FROM entry WHERE id = ?1 OR id IN (SELECT value FROM json_each(?2))',
    [entryId, JSON.stringify(Object.keys(known).map(Number))],
  );
  const kept = there.filter(({ id, created_at }) => id === entryId || known[id] === created_at);
  await writeState(tx, FROM_RECIPE, Object.fromEntries(kept.map(({ id, created_at }) => [id, created_at])));
}

/** Avant le premier ajout à une entrée née d'une recette, ses lignes absorbent les portions : l'ajout compte entier (R4). */
export async function absorbRecipe(tx: Db, entryId: number): Promise<void> {
  const { [entryId]: born, ...others } = (await readState<Record<string, string>>(tx, FROM_RECIPE)) ?? {};
  if (!born) return;
  await writeState(tx, FROM_RECIPE, others);
  const entry = await tx.get<Entry>('SELECT * FROM entry WHERE id = ? AND created_at = ?', [entryId, born]);
  if (!entry || entry.portions === 1) return;
  await tx.run('UPDATE entry_line SET quantity = quantity * ? WHERE entry_id = ?', [entry.portions, entryId]);
  await tx.run('UPDATE entry SET portions = 1 WHERE id = ?', [entryId]);
}

// ---------------------------------------------------- Supprimer, annuler

async function snapshot(tx: Db, entryId: number): Promise<Kept | undefined> {
  const entry = await tx.get('SELECT * FROM entry WHERE id = ?', [entryId]);
  const lines = await tx.all(`SELECT ${LINE} FROM entry_line l WHERE entry_id = ? ORDER BY id`, [entryId]);
  const analyses = await tx.all('SELECT * FROM analysis WHERE entry_id = ? ORDER BY id', [entryId]);
  const recipes = (await readState<Record<string, string>>(tx, FROM_RECIPE)) ?? {};
  return entry && { entry, lines, analyses, fromRecipe: recipes[entryId] === entry.created_at };
}

export const removeEntry = (db: Db, entryId: number): Promise<Snapshot> =>
  db.tx(async (tx) => {
    const before = await snapshot(tx, entryId);
    if (!before) throw new Error('Cette entrée n’existe plus.');
    await removeEntries(tx, [entryId]);
    return { ...before, gone: true };
  });

/** Retirer la dernière ligne supprime l'entrée (J1) ; l'avant-dernière, celle qui reste absorbe les portions (J4). */
export const removeLine = (db: Db, lineId: number): Promise<Snapshot> =>
  db.tx(async (tx) => {
    const line = await tx.get<EntryLine>('SELECT * FROM entry_line WHERE id = ?', [lineId]);
    if (!line) throw new Error('Cette ligne n’existe plus.');
    const { entry_id } = line;
    const before = (await snapshot(tx, entry_id))!;
    if (before.lines.length === 1) return removeEntry(tx, entry_id);
    await tx.run('DELETE FROM entry_line WHERE id = ?', [lineId]);
    await absorbPortions(tx, entry_id);
    await markReviewed(tx, entry_id);
    return { ...before, gone: false, line: { id: lineId, after: (await snapshot(tx, entry_id))! } };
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
    if (column === 'food_id') return `(SELECT id FROM food WHERE id = ?${i + 1})`; // la fiche a pu disparaître
    return `?${i + 1}`;
  });
  const { lastId } = await tx.run(`INSERT INTO ${table} (${columns}) VALUES (${values})`, Object.values(row));
  return lastId;
}

/**
 * « Annuler ». Une entrée emportée revient entière. Restée, elle ne reçoit que sa ligne si autre chose a changé depuis :
 * un ajout, une correction ou un nouveau jour tiennent.
 */
export const restore = (db: Db, { gone, line, ...before }: Snapshot): Promise<void> =>
  db.tx(async (tx) => {
    const id = before.entry.id as number;
    const found = await snapshot(tx, id);
    if (same(found, before) && JSON.stringify(found!.analyses) === JSON.stringify(before.analyses)) return; // déjà annulé
    const there = !gone && found?.entry.created_at === before.entry.created_at ? found : undefined;
    if (there && line && !same(there, line.after)) return putLine(tx, before, line, there);
    if (there) await removeEntries(tx, [id]);
    const entry_id = await put(tx, 'entry', before.entry);
    for (const row of before.lines) await put(tx, 'entry_line', { ...row, entry_id });
    // L'entrée est restée : ses analyses ont pu avancer depuis, ne pas les ramener en arrière.
    for (const analysis of (there ?? before).analyses) await put(tx, 'analysis', { ...analysis, entry_id });
  });

const same = (a: Kept | undefined, b: Kept) => JSON.stringify([a?.entry, a?.lines]) === JSON.stringify([b.entry, b.lines]);

/** La ligne seule. Si les autres ont absorbé les portions entre-temps (J4, R4), elle les prend aussi : elle compte comme avant. */
async function putLine(tx: Db, before: Kept, { id, after }: NonNullable<Snapshot['line']>, there: Kept): Promise<void> {
  const row = before.lines.find((line) => line.id === id)!;
  const absorbed = after.entry.portions !== before.entry.portions || (after.fromRecipe && !there.fromRecipe);
  const portions = absorbed ? (before.entry.portions as number) : 1;
  await put(tx, 'entry_line', { ...row, quantity: (row.quantity as number) * portions });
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
    for (const { id, pending, name, portions, needs_review, ...source } of sources) {
      if (pending) continue;
      const when = to.time ? { time: to.time } : { time: source.time, meal: source.meal };
      const copy = await createEntry(tx, { day: to.day, ...when, name, portions, needs_review });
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
